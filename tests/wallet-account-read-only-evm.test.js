import http from 'node:http'

import { AbiCoder, Interface, makeError, toQuantity } from 'ethers'

import { describe, expect, jest, test } from '@jest/globals'

import { WalletAccountReadOnlyEvm } from '../index.js'
import { NoSuchElementError, NotImplementedError, ProviderError, ProviderErrorReason, ProviderRequiredError, ValueError } from '@tetherto/wdk-wallet'

const ADDRESS = '0x405005C7c4422390F4B334F64Cf20E0b767131d0'
const TOKEN_ADDRESS = '0x4CC1D60C268B68a7019034E6dE7Fb05d82d827E0'
const TOKEN_ADDRESS_2 = '0xbe08D4d81EbeA77f6AA54B2067EA5F56005F98dE'
const SPENDER_ADDRESS = '0xa460AEbce0d3A4BecAd8ccf9D6D4861296c503Bd'

const DUMMY_BALANCE = 1_000_000_000_000_000_000n
const DUMMY_TOKEN_BALANCE = 1_000_000n
const DUMMY_ALLOWANCE = 500_000n

// Fee constants implied by the mocked rpc responses below:
// maxFeePerGas = 2 * baseFee (1 gwei) + priorityFee (1 gwei) = 3 gwei.
const MOCKED_FEE_RATE = 3_000_000_000n
const MOCKED_GAS = 21_000n
const MOCKED_AUTH_LIST_GAS = 100_000n

const DUMMY_BLOCK = {
  number: '0x1',
  hash: '0x' + '11'.repeat(32),
  parentHash: '0x' + '00'.repeat(32),
  timestamp: '0x64',
  nonce: '0x0000000000000000',
  difficulty: '0x0',
  gasLimit: '0x1c9c380',
  gasUsed: '0x0',
  miner: '0x0000000000000000000000000000000000000000',
  extraData: '0x',
  baseFeePerGas: '0x3b9aca00',
  transactions: []
}

const abi = AbiCoder.defaultAbiCoder()

function createProvider (overrides = {}) {
  const handlers = {
    eth_chainId: () => '0x1',
    net_version: () => '1',
    eth_gasPrice: () => '0x3b9aca00',
    eth_maxPriorityFeePerGas: () => '0x3b9aca00',
    eth_getBlockByNumber: () => DUMMY_BLOCK,
    eth_estimateGas: (params) => params[0].type === '0x04' ? toQuantity(MOCKED_AUTH_LIST_GAS) : toQuantity(MOCKED_GAS),
    eth_getTransactionCount: () => '0x0',
    eth_getBalance: () => toQuantity(DUMMY_BALANCE),
    eth_getTransactionReceipt: () => null,
    eth_getCode: () => '0x',
    eth_call: (params) => params[0].to
      ? abi.encode(['uint256'], [DUMMY_TOKEN_BALANCE])
      : abi.encode(['uint256', 'tuple(bool, bytes)[]'], [1n, [[true, abi.encode(['uint256'], [DUMMY_TOKEN_BALANCE])]]]),
    ...overrides
  }

  return {
    request: jest.fn(async ({ method, params }) => {
      const handler = handlers[method]
      if (!handler) throw new Error(`Unexpected rpc method: ${method}`)
      return handler(params)
    })
  }
}

function createAccount (overrides = {}) {
  return new WalletAccountReadOnlyEvm(ADDRESS, { provider: createProvider(overrides) })
}

describe('WalletAccountReadOnlyEvm', () => {
  const account = createAccount()

  describe('constructor', () => {
    test('should pin an EIP-1193 provider to the configured chain without asking it for the chain id', async () => {
      const provider = createProvider({
        eth_chainId: () => { throw new Error('eth_chainId must not be called') }
      })
      const account = new WalletAccountReadOnlyEvm(ADDRESS, { provider, chainId: 1 })

      const balance = await account.getBalance()

      expect(balance).toBe(DUMMY_BALANCE)
      expect(provider.request).not.toHaveBeenCalledWith(expect.objectContaining({ method: 'eth_chainId' }))
    })
  })

  describe('getAddress', () => {
    test('should return the correct address', async () => {
      expect(await account.getAddress()).toBe(ADDRESS)
    })
  })

  describe('getBalance', () => {
    test('should return the correct balance of the account', async () => {
      const balance = await account.getBalance()

      expect(balance).toBe(DUMMY_BALANCE)
    })

    test('should throw if the account is not connected to a provider', async () => {
      const account = new WalletAccountReadOnlyEvm(ADDRESS)

      const promise = account.getBalance()

      await expect(promise).rejects.toThrow(ProviderRequiredError)
      await expect(promise).rejects.toThrow('The wallet must be connected to a provider to retrieve balances.')
    })
  })

  describe('getTokenBalance', () => {
    test('should return the correct token balance of the account', async () => {
      const balance = await account.getTokenBalance(TOKEN_ADDRESS)

      expect(balance).toBe(DUMMY_TOKEN_BALANCE)
    })

    test('should throw if the account is not connected to a provider', async () => {
      const account = new WalletAccountReadOnlyEvm(ADDRESS)

      const promise = account.getTokenBalance(TOKEN_ADDRESS)

      await expect(promise).rejects.toThrow(ProviderRequiredError)
      await expect(promise).rejects.toThrow('The wallet must be connected to a provider to retrieve token balances.')
    })
  })

  describe('getTokenBalances', () => {
    test('should return an empty object for an empty array', async () => {
      const balances = await account.getTokenBalances([])

      expect(balances).toEqual({})
    })

    test('should return the correct balance for a single token', async () => {
      const balances = await account.getTokenBalances([TOKEN_ADDRESS])

      expect(balances).toEqual({
        [TOKEN_ADDRESS]: DUMMY_TOKEN_BALANCE
      })
    })

    test('should return the correct token balances of the account', async () => {
      const account = createAccount({
        eth_call: () => abi.encode(
          ['uint256', 'tuple(bool, bytes)[]'],
          [1n, [
            [true, abi.encode(['uint256'], [DUMMY_TOKEN_BALANCE])],
            [true, abi.encode(['uint256'], [DUMMY_TOKEN_BALANCE * 2n])]
          ]]
        )
      })

      const balances = await account.getTokenBalances([TOKEN_ADDRESS, TOKEN_ADDRESS_2])

      expect(balances).toEqual({
        [TOKEN_ADDRESS]: DUMMY_TOKEN_BALANCE,
        [TOKEN_ADDRESS_2]: DUMMY_TOKEN_BALANCE * 2n
      })
    })

    test('should return 0n for tokens whose balance call fails', async () => {
      const account = createAccount({
        eth_call: () => abi.encode(
          ['uint256', 'tuple(bool, bytes)[]'],
          [1n, [[false, '0x']]]
        )
      })

      const balances = await account.getTokenBalances([TOKEN_ADDRESS])

      expect(balances).toEqual({
        [TOKEN_ADDRESS]: 0n
      })
    })

    test('should throw if the account is not connected to a provider', async () => {
      const account = new WalletAccountReadOnlyEvm(ADDRESS)

      const promise = account.getTokenBalances([TOKEN_ADDRESS])

      await expect(promise).rejects.toThrow(ProviderRequiredError)
      await expect(promise).rejects.toThrow('The wallet must be connected to a provider to retrieve token balances.')
    })
  })

  describe('quoteSendTransaction', () => {
    test('should quote a transaction as gas estimate times fee rate', async () => {
      const TRANSACTION = {
        to: SPENDER_ADDRESS,
        value: 1_000
      }

      const { fee } = await account.quoteSendTransaction(TRANSACTION)

      expect(fee).toBe(MOCKED_GAS * MOCKED_FEE_RATE)
    })

    test('should quote a transaction with an authorization list', async () => {
      const TRANSACTION_WITH_AUTHORIZATION_LIST = {
        to: ADDRESS,
        value: 0,
        authorizationList: [{
          address: TOKEN_ADDRESS,
          nonce: 0n,
          chainId: 1n,
          signature: '0x8350369e5b5aad1a0feade6d6549fe5494cfc6e4368dcebfbeb2ca7c684dfe33566860606b1c76dbaf823db90ad4d1cd79f97a486140fa9af801cb7f315ad4761c'
        }]
      }

      const { fee } = await account.quoteSendTransaction(TRANSACTION_WITH_AUTHORIZATION_LIST)

      expect(fee).toBe(MOCKED_AUTH_LIST_GAS * MOCKED_FEE_RATE)
    })

    test('should throw if the account is not connected to a provider', async () => {
      const account = new WalletAccountReadOnlyEvm(ADDRESS)

      const promise = account.quoteSendTransaction({})

      await expect(promise).rejects.toThrow(ProviderRequiredError)
      await expect(promise).rejects.toThrow('The wallet must be connected to a provider to quote send transaction operations.')
    })
  })

  describe('quoteTransfer', () => {
    test('should quote a transfer as gas estimate times fee rate', async () => {
      const TRANSFER = {
        token: TOKEN_ADDRESS,
        recipient: SPENDER_ADDRESS,
        amount: 100
      }

      const { fee } = await account.quoteTransfer(TRANSFER)

      expect(fee).toBe(MOCKED_GAS * MOCKED_FEE_RATE)
    })

    test('should quote a transfer from the pinned gas limit and fee cap while still simulating it', async () => {
      const estimateGasMock = jest.fn(() => toQuantity(MOCKED_GAS))
      const account = createAccount({ eth_estimateGas: estimateGasMock })

      const TRANSFER = {
        token: TOKEN_ADDRESS,
        recipient: SPENDER_ADDRESS,
        amount: 100,
        gasLimit: 90_000n,
        maxFeePerGas: 30_000_000_000n,
        maxPriorityFeePerGas: 2_000_000_000n
      }

      const iface = new Interface(['function transfer(address to, uint256 amount) returns (bool)'])
      const data = iface.encodeFunctionData('transfer', [TRANSFER.recipient, TRANSFER.amount])

      const { fee } = await account.quoteTransfer(TRANSFER)

      expect(fee).toBe(TRANSFER.gasLimit * TRANSFER.maxFeePerGas)
      expect(estimateGasMock).toHaveBeenCalledWith([{
        from: ADDRESS.toLowerCase(),
        to: TOKEN_ADDRESS.toLowerCase(),
        data,
        value: '0x0',
        gas: toQuantity(TRANSFER.gasLimit),
        maxFeePerGas: toQuantity(TRANSFER.maxFeePerGas),
        maxPriorityFeePerGas: toQuantity(TRANSFER.maxPriorityFeePerGas)
      }])
    })

    test('should reject a transfer that would revert even when its gas limit is pinned', async () => {
      const account = createAccount({
        eth_estimateGas: () => { throw new Error('execution reverted: ERC20: transfer amount exceeds balance') }
      })

      const promise = account.quoteTransfer({
        token: TOKEN_ADDRESS,
        recipient: SPENDER_ADDRESS,
        amount: 100,
        gasLimit: 90_000n,
        maxFeePerGas: 30_000_000_000n,
        maxPriorityFeePerGas: 2_000_000_000n
      })

      await expect(promise).rejects.toMatchObject({ code: 'CALL_EXCEPTION', action: 'estimateGas' })
    })

    test('should estimate the gas of a transfer whose options set only the fee cap', async () => {
      const estimateGasMock = jest.fn(() => toQuantity(MOCKED_GAS))
      const account = createAccount({ eth_estimateGas: estimateGasMock })

      const TRANSFER = {
        token: TOKEN_ADDRESS,
        recipient: SPENDER_ADDRESS,
        amount: 100,
        maxFeePerGas: 30_000_000_000,
        maxPriorityFeePerGas: 2_000_000_000
      }

      const iface = new Interface(['function transfer(address to, uint256 amount) returns (bool)'])
      const data = iface.encodeFunctionData('transfer', [TRANSFER.recipient, TRANSFER.amount])

      const { fee } = await account.quoteTransfer(TRANSFER)

      expect(fee).toBe(MOCKED_GAS * BigInt(TRANSFER.maxFeePerGas))
      expect(estimateGasMock).toHaveBeenCalledWith([{
        from: ADDRESS.toLowerCase(),
        to: TOKEN_ADDRESS.toLowerCase(),
        data,
        value: '0x0',
        maxFeePerGas: toQuantity(TRANSFER.maxFeePerGas),
        maxPriorityFeePerGas: toQuantity(TRANSFER.maxPriorityFeePerGas)
      }])
    })

    test('should throw if the account is not connected to a provider', async () => {
      const account = new WalletAccountReadOnlyEvm(ADDRESS)

      const promise = account.quoteTransfer({})

      await expect(promise).rejects.toThrow(ProviderRequiredError)
      await expect(promise).rejects.toThrow('The wallet must be connected to a provider to quote transfer operations.')
    })
  })

  describe('getTransactionReceipt', () => {
    test('should return the correct transaction receipt', async () => {
      const HASH = '0xdef456abc123def456abc123def456abc123def456abc123def456abc123def4'

      const account = createAccount({
        eth_getTransactionReceipt: (params) => ({
          transactionHash: params[0],
          transactionIndex: '0x0',
          blockHash: '0x' + '22'.repeat(32),
          blockNumber: '0x1',
          from: ADDRESS,
          to: SPENDER_ADDRESS,
          contractAddress: null,
          gasUsed: '0x5208',
          cumulativeGasUsed: '0x5208',
          effectiveGasPrice: '0x77359400',
          logsBloom: '0x' + '00'.repeat(256),
          logs: [],
          status: '0x1',
          type: '0x2'
        })
      })

      const receipt = await account.getTransactionReceipt(HASH)

      expect(receipt.hash).toBe(HASH)
      expect(receipt.to).toBe(SPENDER_ADDRESS)
      expect(receipt.from).toBe(ADDRESS)
      expect(receipt.status).toBe(1)
      expect(receipt.blockNumber).toBe(1)
      expect(receipt.gasUsed).toBe(21_000n)
      expect(receipt.fee).toBe(21_000n * 2_000_000_000n)
    })

    test('should return null if the transaction has not been included in a block yet', async () => {
      const HASH = '0xe60970cd7685466037bac1ff337e08265ac9f48af70a12529bdca5caf5a2b14b'

      const receipt = await account.getTransactionReceipt(HASH)

      expect(receipt).toBe(null)
    })

    test('should throw if the account is not connected to a provider', async () => {
      const HASH = '0xe60970cd7685466037bac1ff337e08265ac9f48af70a12529bdca5caf5a2b14b'

      const account = new WalletAccountReadOnlyEvm(ADDRESS)

      const promise = account.getTransactionReceipt(HASH)

      await expect(promise).rejects.toThrow(ProviderRequiredError)
      await expect(promise).rejects.toThrow('The wallet must be connected to a provider to fetch transaction receipts.')
    })
  })

  describe('getTransaction', () => {
    const HASH = '0xdef456abc123def456abc123def456abc123def456abc123def456abc123def4'

    function receiptResponse (params, { status = '0x1', blockNumber = '0xa' } = {}) {
      return {
        transactionHash: params[0],
        transactionIndex: '0x0',
        blockHash: '0x' + '22'.repeat(32),
        blockNumber,
        from: ADDRESS,
        to: SPENDER_ADDRESS,
        contractAddress: null,
        gasUsed: '0x5208',
        cumulativeGasUsed: '0x5208',
        effectiveGasPrice: '0x77359400',
        logsBloom: '0x' + '00'.repeat(256),
        logs: [],
        status,
        type: '0x2'
      }
    }

    function txResponse (params) {
      return {
        hash: params[0],
        nonce: '0x0',
        blockHash: null,
        blockNumber: null,
        transactionIndex: null,
        from: ADDRESS,
        to: SPENDER_ADDRESS,
        value: '0x0',
        gasPrice: '0x77359400',
        gas: '0x5208',
        input: '0x',
        type: '0x0',
        chainId: '0x1',
        v: '0x1b',
        r: '0x' + '11'.repeat(32),
        s: '0x' + '22'.repeat(32)
      }
    }

    function finalizedBlock (number) {
      return (params) => params[0] === 'finalized' ? { ...DUMMY_BLOCK, number } : DUMMY_BLOCK
    }

    test('returns confirmed when mined but not yet finalized', async () => {
      const account = createAccount({
        eth_getTransactionByHash: () => null,
        eth_getTransactionReceipt: (params) => receiptResponse(params),
        eth_blockNumber: () => '0xa',
        eth_getBlockByNumber: finalizedBlock('0x5')
      })

      const info = await account.getTransaction(HASH)

      expect(info.hash).toBe(HASH)
      expect(info.finality).toBe('confirmed')
      expect(info.success).toBe(true)
      expect(info.confirmations).toBe(1)
      expect(info.fee).toBe(21_000n * 2_000_000_000n)
      expect(info.receipt).not.toBeNull()
    })

    test('returns final when the block is at or below the finalized block', async () => {
      const account = createAccount({
        eth_getTransactionByHash: () => null,
        eth_getTransactionReceipt: (params) => receiptResponse(params),
        eth_blockNumber: () => '0xa',
        eth_getBlockByNumber: finalizedBlock('0x14')
      })

      const info = await account.getTransaction(HASH)

      expect(info.finality).toBe('final')
      expect(info.success).toBe(true)
    })

    test('returns success false for a reverted transaction', async () => {
      const account = createAccount({
        eth_getTransactionByHash: () => null,
        eth_getTransactionReceipt: (params) => receiptResponse(params, { status: '0x0' }),
        eth_blockNumber: () => '0xa',
        eth_getBlockByNumber: finalizedBlock('0x5')
      })

      const info = await account.getTransaction(HASH)

      expect(info.finality).toBe('confirmed')
      expect(info.success).toBe(false)
    })

    test('returns pending when seen in the mempool but not mined', async () => {
      const account = createAccount({
        eth_getTransactionByHash: (params) => txResponse(params),
        eth_getTransactionReceipt: () => null
      })

      const info = await account.getTransaction(HASH)

      expect(info.finality).toBe('pending')
      expect(info.success).toBeUndefined()
      expect(info.confirmations).toBe(0)
      expect(info.receipt).toBeNull()
    })

    test('returns dropped when the nonce slot has been taken by another tx', async () => {
      const account = createAccount({
        eth_getTransactionByHash: (params) => txResponse(params),
        eth_getTransactionReceipt: () => null,
        eth_getTransactionCount: () => '0x1'
      })

      const info = await account.getTransaction(HASH)

      expect(info.finality).toBe('dropped')
      expect(info.success).toBeUndefined()
      expect(info.confirmations).toBe(0)
      expect(info.receipt).toBeNull()
    })

    test('returns confirmed instead of dropped when mined before the receipt check completes', async () => {
      const order = []
      const account = createAccount({
        eth_getTransactionByHash: (params) => {
          order.push('tx')
          return txResponse(params)
        },
        eth_getTransactionCount: () => {
          order.push('nonce')
          return '0x1'
        },
        eth_getTransactionReceipt: (params) => {
          order.push('receipt')
          // Transaction was mined by the time nonce advanced, so a receipt check after nonce sees it.
          return order.includes('nonce') ? receiptResponse(params) : null
        },
        eth_blockNumber: () => '0x69',
        eth_getBlockByNumber: () => ({ ...DUMMY_BLOCK, number: '0x1' })
      })

      const info = await account.getTransaction(HASH)

      expect(info.finality).toBe('confirmed')
      expect(info.success).toBe(true)
      expect(info.block).toBe(10)
      expect(info.receipt).not.toBeNull()
      expect(order.indexOf('nonce')).toBeLessThan(order.indexOf('receipt'))
    })

    test('returns pending when blockNumber is already set on the tx but receipt is not yet available', async () => {
      const account = createAccount({
        eth_getTransactionByHash: (params) => ({ ...txResponse(params), blockNumber: '0xa', blockHash: '0x' + '22'.repeat(32) }),
        eth_getTransactionReceipt: () => null,
        eth_getTransactionCount: () => '0x1'
      })

      const info = await account.getTransaction(HASH)

      expect(info.finality).toBe('pending')
      expect(info.receipt).toBeNull()
    })

    test('stays pending when an earlier nonce is still unmined (nonce gap)', async () => {
      const account = createAccount({
        eth_getTransactionByHash: (params) => ({ ...txResponse(params), nonce: '0x5' }),
        eth_getTransactionReceipt: () => null,
        eth_getTransactionCount: () => '0x2'
      })

      const info = await account.getTransaction(HASH)

      expect(info.finality).toBe('pending')
    })

    test('throws NoSuchElementError when the transaction is unknown', async () => {
      const account = createAccount({
        eth_getTransactionByHash: () => null,
        eth_getTransactionReceipt: () => null
      })

      await expect(account.getTransaction(HASH)).rejects.toThrow(NoSuchElementError)
    })

    test('throws ValueError for a malformed transaction hash', async () => {
      const account = createAccount({})

      await expect(account.getTransaction('0x1234')).rejects.toThrow(ValueError)
    })

    test('should throw if the account is not connected to a provider', async () => {
      const account = new WalletAccountReadOnlyEvm(ADDRESS)

      const promise = account.getTransaction(HASH)

      await expect(promise).rejects.toThrow(ProviderRequiredError)
      await expect(promise).rejects.toThrow('The wallet must be connected to a provider to fetch transactions.')
    })

    test('translates ethers SERVER_ERROR statuses into ProviderError with preserved cause', async () => {
      const cases = [
        [503, ProviderErrorReason.INTERNAL_SERVER_ERROR],
        [500, ProviderErrorReason.INTERNAL_SERVER_ERROR],
        [401, ProviderErrorReason.UNAUTHORIZED],
        [403, ProviderErrorReason.FORBIDDEN],
        [408, ProviderErrorReason.REQUEST_TIMEOUT],
        [504, ProviderErrorReason.REQUEST_TIMEOUT]
      ]

      for (const [statusCode, expectedReason] of cases) {
        const rawError = makeError(`server response ${statusCode}`, 'SERVER_ERROR', {
          request: 'http://127.0.0.1:8545',
          response: { statusCode }
        })
        const provider = {
          getTransaction: jest.fn().mockRejectedValue(rawError)
        }
        const account = new WalletAccountReadOnlyEvm(ADDRESS, { provider })

        let caught
        try {
          await account.getTransaction(HASH)
        } catch (error) {
          caught = error
        }

        expect(caught).toBeInstanceOf(ProviderError)
        expect(caught.reason).toBe(expectedReason)
        expect(caught.cause).toBe(rawError)
      }
    })

    test('translates ethers NETWORK_ERROR, TIMEOUT, BAD_DATA, invalid JSON, and UNKNOWN_ERROR into ProviderError', async () => {
      const cases = [
        [makeError('network down', 'NETWORK_ERROR', { event: 'noNetwork' }), ProviderErrorReason.NETWORK_ERROR],
        [makeError('request timeout', 'TIMEOUT', { operation: 'request.send', reason: 'timeout' }), ProviderErrorReason.REQUEST_TIMEOUT],
        [makeError('missing response for request', 'BAD_DATA', { value: [] }), ProviderErrorReason.INTERNAL_SERVER_ERROR],
        [makeError('response body is not valid JSON', 'UNSUPPORTED_OPERATION', { operation: 'bodyJson' }), ProviderErrorReason.INTERNAL_SERVER_ERROR],
        [makeError('could not coalesce error', 'UNKNOWN_ERROR', { error: { code: -32603, message: 'Internal error' } }), ProviderErrorReason.INTERNAL_SERVER_ERROR],
        [makeError('could not coalesce error', 'UNKNOWN_ERROR', { error: { code: 4900, message: 'Disconnected' } }), ProviderErrorReason.NETWORK_ERROR],
        [makeError('could not coalesce error', 'UNKNOWN_ERROR', { error: { code: 4100, message: 'Unauthorized' } }), ProviderErrorReason.UNAUTHORIZED]
      ]

      for (const [rawError, expectedReason] of cases) {
        const provider = {
          getTransaction: jest.fn().mockRejectedValue(rawError)
        }
        const account = new WalletAccountReadOnlyEvm(ADDRESS, { provider })

        let caught
        try {
          await account.getTransaction(HASH)
        } catch (error) {
          caught = error
        }

        expect(caught).toBeInstanceOf(ProviderError)
        expect(caught.reason).toBe(expectedReason)
        expect(caught.cause).toBe(rawError)
      }
    })

    test('translates raw transport and fetch failures into ProviderError with preserved cause', async () => {
      const fetchFailed = new TypeError('fetch failed')
      const fetchTimeout = new TypeError('fetch failed', {
        cause: Object.assign(new Error('connect ETIMEDOUT'), { code: 'ETIMEDOUT' })
      })
      const connReset = Object.assign(new Error('socket hang up'), { code: 'ECONNRESET' })
      const connRefused = Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' })
      const bareConnLost = Object.assign(new Error('CONNECTION_LOST: Socket hung up'), { code: 'CONNECTION_LOST' })
      const bareFetchErr = Object.assign(new Error('NETWORK_ERROR: Network error'), { code: 'NETWORK_ERROR' })
      const abortErr = Object.assign(new Error('The operation was aborted'), { name: 'AbortError' })
      const timeoutErr = Object.assign(new Error('The operation timed out'), { name: 'TimeoutError' })
      const aggConnRefused = Object.assign(new Error(''), { code: 'ECONNREFUSED' })

      const cases = [
        [fetchFailed, ProviderErrorReason.NETWORK_ERROR],
        [fetchTimeout, ProviderErrorReason.REQUEST_TIMEOUT],
        [connReset, ProviderErrorReason.NETWORK_ERROR],
        [connRefused, ProviderErrorReason.NETWORK_ERROR],
        [bareConnLost, ProviderErrorReason.NETWORK_ERROR],
        [bareFetchErr, ProviderErrorReason.NETWORK_ERROR],
        [abortErr, ProviderErrorReason.NETWORK_ERROR],
        [timeoutErr, ProviderErrorReason.REQUEST_TIMEOUT],
        [aggConnRefused, ProviderErrorReason.NETWORK_ERROR]
      ]

      for (const [rawError, expectedReason] of cases) {
        const provider = {
          getTransaction: jest.fn().mockRejectedValue(rawError)
        }
        const account = new WalletAccountReadOnlyEvm(ADDRESS, { provider })

        let caught
        try {
          await account.getTransaction(HASH)
        } catch (error) {
          caught = error
        }

        expect(caught).toBeInstanceOf(ProviderError)
        expect(caught.reason).toBe(expectedReason)
        expect(caught.cause).toBe(rawError)
        expect(caught.message.length).toBeGreaterThan(0)
      }
    })

    test('translates provider errors thrown during _isReplaced, getTransactionReceipt, receipt.confirmations, and _isFinalized', async () => {
      const fetchFailed = new TypeError('fetch failed')
      const serverError = makeError('server response 503', 'SERVER_ERROR', {
        request: 'http://127.0.0.1:8545',
        response: { statusCode: 503 }
      })
      const timeoutError = makeError('request timeout', 'TIMEOUT', {
        operation: 'request.send',
        reason: 'timeout'
      })
      const networkError = makeError('network error', 'NETWORK_ERROR', { event: 'noNetwork' })

      // 1. Failure inside _isReplaced (getTransactionCount)
      const replacedProvider = {
        getTransaction: jest.fn().mockResolvedValue({ hash: HASH, from: ADDRESS, nonce: 0, blockNumber: null }),
        getTransactionCount: jest.fn().mockRejectedValue(fetchFailed),
        getTransactionReceipt: jest.fn()
      }
      await expect(new WalletAccountReadOnlyEvm(ADDRESS, { provider: replacedProvider }).getTransaction(HASH))
        .rejects.toMatchObject({ name: 'ProviderError', reason: ProviderErrorReason.NETWORK_ERROR, cause: fetchFailed })

      // 2. Failure inside getTransactionReceipt
      const receiptProvider = {
        getTransaction: jest.fn().mockResolvedValue(null),
        getTransactionReceipt: jest.fn().mockRejectedValue(serverError)
      }
      await expect(new WalletAccountReadOnlyEvm(ADDRESS, { provider: receiptProvider }).getTransaction(HASH))
        .rejects.toMatchObject({ name: 'ProviderError', reason: ProviderErrorReason.INTERNAL_SERVER_ERROR, cause: serverError })

      // 3. Failure inside receipt.confirmations()
      const confirmationsProvider = {
        getTransaction: jest.fn().mockResolvedValue(null),
        getTransactionReceipt: jest.fn().mockResolvedValue({
          status: 1,
          blockNumber: 10,
          fee: 100n,
          confirmations: jest.fn().mockRejectedValue(timeoutError)
        })
      }
      await expect(new WalletAccountReadOnlyEvm(ADDRESS, { provider: confirmationsProvider }).getTransaction(HASH))
        .rejects.toMatchObject({ name: 'ProviderError', reason: ProviderErrorReason.REQUEST_TIMEOUT, cause: timeoutError })

      // 4. Failure inside _isFinalized (getBlock('finalized'))
      const finalizedProvider = {
        getTransaction: jest.fn().mockResolvedValue(null),
        getTransactionReceipt: jest.fn().mockResolvedValue({
          status: 1,
          blockNumber: 10,
          fee: 100n,
          confirmations: jest.fn().mockResolvedValue(1)
        }),
        getBlock: jest.fn().mockRejectedValue(networkError)
      }
      await expect(new WalletAccountReadOnlyEvm(ADDRESS, { provider: finalizedProvider }).getTransaction(HASH))
        .rejects.toMatchObject({ name: 'ProviderError', reason: ProviderErrorReason.NETWORK_ERROR, cause: networkError })
    })

    test('treats an unsupported finalized block tag as confirmed rather than throwing ProviderError', async () => {
      const account = createAccount({
        eth_getTransactionByHash: () => null,
        eth_getTransactionReceipt: (params) => receiptResponse(params),
        eth_blockNumber: () => '0xa',
        eth_getBlockByNumber: () => {
          throw new Error('the method eth_getBlockByNumber does not exist')
        }
      })

      const info = await account.getTransaction(HASH)

      expect(info.finality).toBe('confirmed')
      expect(info.success).toBe(true)
    })

    test('passes pre-existing ProviderError through without double-wrapping', async () => {
      const existingError = new ProviderError('Upstream provider failed.', {
        reason: ProviderErrorReason.FORBIDDEN
      })
      const provider = {
        getTransaction: jest.fn().mockRejectedValue(existingError)
      }
      const account = new WalletAccountReadOnlyEvm(ADDRESS, { provider })

      let caught
      try {
        await account.getTransaction(HASH)
      } catch (error) {
        caught = error
      }

      expect(caught).toBe(existingError)
      expect(caught.cause).toBeUndefined()
    })

    test('rethrows non-provider errors unchanged', async () => {
      const bugErrors = [
        new TypeError("Cannot read properties of undefined (reading 'hash')"),
        new NotImplementedError('getTransaction'),
        makeError('invalid argument', 'INVALID_ARGUMENT', { argument: 'hash', value: HASH }),
        new Error('Unexpected internal bug')
      ]

      for (const bugError of bugErrors) {
        const provider = {
          getTransaction: jest.fn().mockRejectedValue(bugError)
        }
        const account = new WalletAccountReadOnlyEvm(ADDRESS, { provider })

        let caught
        try {
          await account.getTransaction(HASH)
        } catch (error) {
          caught = error
        }

        expect(caught).toBe(bugError)
        expect(caught).not.toBeInstanceOf(ProviderError)
      }
    })
  })

  describe('waitForTransaction', () => {
    const HASH = '0xdef456abc123def456abc123def456abc123def456abc123def456abc123def4'

    function receiptResponse (hash, { status = '0x1', blockNumber = '0xa' } = {}) {
      return {
        transactionHash: hash,
        transactionIndex: '0x0',
        blockHash: '0x' + '22'.repeat(32),
        blockNumber,
        from: ADDRESS,
        to: SPENDER_ADDRESS,
        contractAddress: null,
        gasUsed: '0x5208',
        cumulativeGasUsed: '0x5208',
        effectiveGasPrice: '0x77359400',
        logsBloom: '0x' + '00'.repeat(256),
        logs: [],
        status,
        type: '0x2'
      }
    }

    test('recovers after transient RPC failures and resolves once the provider recovers', async () => {
      let poll = 0
      const receipt = {
        status: 1,
        blockNumber: 10,
        fee: 21_000n * 2_000_000_000n,
        confirmations: jest.fn().mockResolvedValue(1)
      }
      const provider = {
        getTransaction: jest.fn(async () => {
          poll++
          if (poll === 1) throw new TypeError('fetch failed')
          if (poll === 2) {
            throw makeError('server response 503', 'SERVER_ERROR', {
              request: 'http://127.0.0.1:8545',
              response: { statusCode: 503 }
            })
          }
          return null
        }),
        getTransactionReceipt: jest.fn().mockResolvedValue(receipt),
        getBlock: jest.fn().mockResolvedValue({ number: 5 })
      }

      const account = new WalletAccountReadOnlyEvm(ADDRESS, { provider })
      const info = await account.waitForTransaction(HASH, { interval: 5, timeout: 2000 })

      expect(poll).toBe(3)
      expect(info.hash).toBe(HASH)
      expect(info.finality).toBe('confirmed')
      expect(info.success).toBe(true)
      expect(info.confirmations).toBe(1)
      expect(info.receipt).toBe(receipt)
    })

    test('rejects with ProviderError after exhausting maxPollErrors consecutive provider failures', async () => {
      const rawError = makeError('server response 503', 'SERVER_ERROR', {
        request: 'http://127.0.0.1:8545',
        response: { statusCode: 503 }
      })
      const getTransaction = jest.fn().mockRejectedValue(rawError)
      const account = new WalletAccountReadOnlyEvm(ADDRESS, { provider: { getTransaction } })

      let caught
      try {
        await account.waitForTransaction(HASH, { interval: 5, timeout: 2000, maxPollErrors: 3 })
      } catch (error) {
        caught = error
      }

      expect(getTransaction).toHaveBeenCalledTimes(4)
      expect(caught).toBeInstanceOf(ProviderError)
      expect(caught.reason).toBe(ProviderErrorReason.INTERNAL_SERVER_ERROR)
      expect(caught.cause).toBe(rawError)
    })

    test('rethrows non-provider errors immediately on the first poll', async () => {
      const bugError = new TypeError("Cannot read properties of undefined (reading 'from')")
      const getTransaction = jest.fn().mockRejectedValue(bugError)
      const account = new WalletAccountReadOnlyEvm(ADDRESS, { provider: { getTransaction } })

      let caught
      try {
        await account.waitForTransaction(HASH, { interval: 5, timeout: 2000, maxPollErrors: 3 })
      } catch (error) {
        caught = error
      }

      expect(getTransaction).toHaveBeenCalledTimes(1)
      expect(caught).toBe(bugError)
    })

    test('tolerates HTTP 503 and dropped connections over real JSON-RPC and recovers when the server comes back', async () => {
      let failedRequests = 0
      const server = http.createServer((req, res) => {
        let body = ''
        req.on('data', chunk => { body += chunk })
        req.on('end', () => {
          if (failedRequests === 0) {
            failedRequests++
            res.statusCode = 503
            res.end()
            return
          }

          if (failedRequests === 1) {
            failedRequests++
            req.socket.destroy()
            return
          }

          const payload = JSON.parse(body)
          const respond = (item) => {
            switch (item.method) {
              case 'eth_getTransactionByHash':
                return { jsonrpc: '2.0', id: item.id, result: null }
              case 'eth_getTransactionReceipt':
                return { jsonrpc: '2.0', id: item.id, result: receiptResponse(item.params[0]) }
              case 'eth_blockNumber':
                return { jsonrpc: '2.0', id: item.id, result: '0xa' }
              case 'eth_getBlockByNumber':
                return { jsonrpc: '2.0', id: item.id, result: { ...DUMMY_BLOCK, number: '0x5' } }
              default:
                return { jsonrpc: '2.0', id: item.id, error: { code: -32601, message: 'Method not found' } }
            }
          }

          const responsePayload = Array.isArray(payload) ? payload.map(respond) : respond(payload)
          res.statusCode = 200
          res.setHeader('content-type', 'application/json')
          res.end(JSON.stringify(responsePayload))
        })
      })

      await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
      const { port } = server.address()
      const account = new WalletAccountReadOnlyEvm(ADDRESS, {
        provider: `http://127.0.0.1:${port}`,
        chainId: 1
      })

      try {
        // Use an interval above ethers's default 250ms provider read cache so each poll hits the server.
        const info = await account.waitForTransaction(HASH, { interval: 300, timeout: 5000 })

        expect(failedRequests).toBe(2)
        expect(info.hash).toBe(HASH)
        expect(info.finality).toBe('confirmed')
        expect(info.success).toBe(true)
        expect(info.confirmations).toBe(1)
      } finally {
        account._provider.destroy()
        server.closeAllConnections?.()
        await new Promise(resolve => server.close(resolve))
      }
    })

    test('gives up after 4 polls with ProviderError against a real HTTP 503 JSON-RPC server', async () => {
      let requests = 0
      const server = http.createServer((req, res) => {
        requests++
        res.statusCode = 503
        res.end()
      })

      await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
      const { port } = server.address()
      const account = new WalletAccountReadOnlyEvm(ADDRESS, {
        provider: `http://127.0.0.1:${port}`,
        chainId: 1
      })

      try {
        let caught
        try {
          // Use an interval above ethers's default 250ms provider read cache so each poll hits the server.
          await account.waitForTransaction(HASH, { interval: 300, timeout: 5000 })
        } catch (error) {
          caught = error
        }

        expect(requests).toBe(4)
        expect(caught).toBeInstanceOf(ProviderError)
        expect(caught.reason).toBe(ProviderErrorReason.INTERNAL_SERVER_ERROR)
        expect(caught.cause?.code).toBe('SERVER_ERROR')
      } finally {
        account._provider.destroy()
        server.closeAllConnections?.()
        await new Promise(resolve => server.close(resolve))
      }
    })

    test('translates the error to ProviderError when all failover providers fail', async () => {
      const err1 = new TypeError('fetch failed')
      const err2 = makeError('server response 503', 'SERVER_ERROR', {
        request: 'http://127.0.0.1:8546',
        response: { statusCode: 503 }
      })
      const p1 = { getTransaction: jest.fn().mockRejectedValue(err1) }
      const p2 = { getTransaction: jest.fn().mockRejectedValue(err2) }

      const account = new WalletAccountReadOnlyEvm(ADDRESS, {
        provider: [p1, p2],
        retries: 1
      })

      let caught
      try {
        await account.waitForTransaction(HASH, { interval: 5, timeout: 2000, maxPollErrors: 1 })
      } catch (error) {
        caught = error
      }

      expect(p1.getTransaction).toHaveBeenCalledTimes(2)
      expect(p2.getTransaction).toHaveBeenCalledTimes(2)
      expect(caught).toBeInstanceOf(ProviderError)
      expect(caught.reason).toBe(ProviderErrorReason.NETWORK_ERROR)
      expect(caught.cause).toBe(err1)
    })
  })

  describe('getAllowance', () => {
    test('should return the current allowance', async () => {
      const account = createAccount({
        eth_call: () => abi.encode(['uint256'], [DUMMY_ALLOWANCE])
      })

      const allowance = await account.getAllowance(TOKEN_ADDRESS, SPENDER_ADDRESS)

      expect(allowance).toBe(DUMMY_ALLOWANCE)
    })

    test('should throw if the account is not connected to a provider', async () => {
      const account = new WalletAccountReadOnlyEvm(ADDRESS)

      const promise = account.getAllowance(TOKEN_ADDRESS, SPENDER_ADDRESS)

      await expect(promise).rejects.toThrow(ProviderRequiredError)
      await expect(promise).rejects.toThrow('The wallet must be connected to a provider to retrieve allowances.')
    })
  })

  describe('verify', () => {
    const MESSAGE = 'Dummy message to sign.'

    const SIGNATURE = '0xd130f94c52bf393206267278ac0b6009e14f11712578e5c1f7afe4a12685c5b96a77a0832692d96fc51f4bd403839572c55042ecbcc92d215879c5c8bb5778c51c'

    test('should return true for a valid signature', async () => {
      const result = await account.verify(MESSAGE, SIGNATURE)

      expect(result).toBe(true)
    })

    test('should return false for an invalid signature', async () => {
      const result = await account.verify('Another message.', SIGNATURE)

      expect(result).toBe(false)
    })

    test('should throw on a malformed signature', async () => {
      await expect(account.verify(MESSAGE, 'A bad signature'))
        .rejects.toThrow('invalid BytesLike value')
    })
  })

  describe('verifyTypedData', () => {
    const DOMAIN = {
      name: 'TestApp',
      version: '1',
      chainId: 1,
      verifyingContract: '0xCcCCccccCCCCcCCCCCCcCcCccCcCCCcCcccccccC'
    }

    const TYPES = {
      Person: [
        { name: 'name', type: 'string' },
        { name: 'wallet', type: 'address' }
      ],
      Mail: [
        { name: 'from', type: 'Person' },
        { name: 'to', type: 'Person' },
        { name: 'contents', type: 'string' }
      ]
    }

    const MESSAGE = {
      from: {
        name: 'Alice',
        wallet: '0xCD2a3d9F938E13CD947Ec05AbC7FE734Df8DD826'
      },
      to: {
        name: 'Bob',
        wallet: '0xbBbBBBBbbBBBbbbBbbBbbbbBBbBbbbbBbBbbBBbB'
      },
      contents: 'Hello, Bob!'
    }

    const SIGNATURE = '0xd5d54d9a7fe501ab5dc1532a443a4f70bc8b6ad1c3f09caac9b891efa8701cac5ad1d4830c7bc7ed2688965ed6b04d25e8f55906a843689fdf79100aee3a5dc71c'

    test('should return true for a valid signature', async () => {
      const result = await account.verifyTypedData({
        domain: DOMAIN,
        types: TYPES,
        primaryType: 'Mail',
        message: MESSAGE
      }, SIGNATURE)

      expect(result).toBe(true)
    })

    test('should return false for an invalid signature', async () => {
      const result = await account.verifyTypedData({
        domain: DOMAIN,
        types: TYPES,
        primaryType: 'Mail',
        message: { ...MESSAGE, contents: 'Hello, Alice!' }
      }, SIGNATURE)

      expect(result).toBe(false)
    })

    test('should throw on a malformed signature', async () => {
      await expect(account.verifyTypedData({
        domain: DOMAIN,
        types: TYPES,
        primaryType: 'Mail',
        message: MESSAGE
      }, 'A bad signature'))
        .rejects.toThrow('invalid BytesLike value')
    })
  })

  describe('getDelegation', () => {
    test('should return false for a regular EOA', async () => {
      const delegation = await account.getDelegation()

      expect(delegation).toEqual({
        isDelegated: false,
        delegateAddress: null
      })
    })

    test('should return true for a delegated EOA', async () => {
      const DELEGATE_ADDRESS = '0x1234567890abcdef1234567890abcdef12345678'

      const account = createAccount({
        eth_getCode: () => '0xef0100' + DELEGATE_ADDRESS.slice(2)
      })

      const delegation = await account.getDelegation()

      expect(delegation).toEqual({
        isDelegated: true,
        delegateAddress: DELEGATE_ADDRESS
      })
    })

    test('should throw if the account is not connected to a provider', async () => {
      const account = new WalletAccountReadOnlyEvm(ADDRESS)

      const promise = account.getDelegation()

      await expect(promise).rejects.toThrow(ProviderRequiredError)
      await expect(promise).rejects.toThrow('The wallet must be connected to a provider to check delegation.')
    })
  })
})
