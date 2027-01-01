import { BrowserProvider, Interface, Transaction, Wallet, ZeroAddress, toQuantity } from 'ethers'

import { beforeEach, describe, expect, jest, test } from '@jest/globals'

import * as bip39 from 'bip39'

import { AssertionError, DisposalError, MaximumFeeExceededError, ProviderRequiredError, ValueError } from '@tetherto/wdk-wallet'

import { WalletAccountEvm, WalletAccountReadOnlyEvm } from '../index.js'
import SeedSignerEvm from '../src/signers/seed-signer-evm.js'

const USDT_MAINNET_ADDRESS = '0xdAC17F958D2ee523a2206206994597C13D831ec7'
const DELEGATE_CONTRACT_ADDRESS = '0xbe08D4d81EbeA77f6AA54B2067EA5F56005F98dE'
const TOKEN_ADDRESS = '0x4CC1D60C268B68a7019034E6dE7Fb05d82d827E0'
const SPENDER_ADDRESS = '0xa460AEbce0d3A4BecAd8ccf9D6D4861296c503Bd'

const SEED_PHRASE = 'cook voyage document eight skate token alien guide drink uncle term abuse'

const INVALID_SEED_PHRASE = 'invalid seed phrase'

const SEED = bip39.mnemonicToSeedSync(SEED_PHRASE)

const ACCOUNT = {
  path: "m/44'/60'/0'/0/0",
  address: '0x405005C7c4422390F4B334F64Cf20E0b767131d0',
  keyPair: {
    privateKey: '260905feebf1ec684f36f1599128b85f3a26c2b817f2065a2fc278398449c41f',
    publicKey: '036c082582225926b9356d95b91a4acffa3511b7cc2a14ef5338c090ea2cc3d0aa'
  }
}

const DUMMY_TX_HASH = '0xdef456abc123def456abc123def456abc123def456abc123def456abc123def4'
const SIGNED_TRANSACTION = '0x02f86e827a6980843b9aca00847735940082520894a460aebce0d3a4becad8ccf9d6d4861296c503bd8203e880c080a0189acf1d3170de712fd346182a77b08ccaa1317cdd13daf386f1405d52148171a04a83f7c7df7f258344e1726ac5b94f53fb415f0e41a58399b5031940b293b9ec'
const SIGNED_BLOB_TRANSACTION = '0x03f8930180843b9aca0084b2d05e0082520894a460aebce0d3a4becad8ccf9d6d4861296c503bd8203e880c0843b9aca00e1a0010101010101010101010101010101010101010101010101010101010101010180a090fd2e675dde6b1dfe101dc6527a0a4c6dae3b60fa5c5519f7c8d35855856d41a0260ac9f8a659d4a04dd4f7d38a4a8dea7b91faa1725f7f028de2d66c2422a109'
const SIGNED_TRANSACTION_FEE = 21_000n * 2_000_000_000n

// Fee constants implied by the mocked rpc responses below:
// maxFeePerGas = 2 * baseFee (1 gwei) + priorityFee (1 gwei) = 3 gwei.
const MOCKED_FEE_RATE = 3_000_000_000n
const MOCKED_GAS = 21_000n
const MOCKED_AUTH_LIST_GAS = 100_000n
const MOCKED_FEE = MOCKED_GAS * MOCKED_FEE_RATE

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

function createProvider (overrides = {}) {
  const sentRawTransactions = []

  const handlers = {
    eth_chainId: () => '0x1',
    net_version: () => '1',
    eth_gasPrice: () => '0x3b9aca00',
    eth_maxPriorityFeePerGas: () => '0x3b9aca00',
    eth_getBlockByNumber: () => DUMMY_BLOCK,
    eth_estimateGas: (params) => params[0].type === '0x04' ? toQuantity(MOCKED_AUTH_LIST_GAS) : toQuantity(MOCKED_GAS),
    eth_getTransactionCount: () => '0x0',
    eth_sendRawTransaction: (params) => {
      sentRawTransactions.push(params[0])
      return DUMMY_TX_HASH
    },
    ...overrides
  }

  const provider = {
    sentRawTransactions,
    request: jest.fn(async ({ method, params }) => {
      const handler = handlers[method]
      if (!handler) throw new Error(`Unexpected rpc method: ${method}`)
      return handler(params)
    })
  }

  return provider
}

describe('WalletAccountEvm', () => {
  let provider,
    account

  beforeEach(async () => {
    provider = createProvider()

    const root = new SeedSignerEvm(SEED_PHRASE, "m/44'/60'")
    const signer = await root.derive("0'/0/0")
    account = new WalletAccountEvm(signer, { provider })
  })

  describe('constructor (seed overload)', () => {
    test('should successfully initialize an account for the given seed phrase and path', async () => {
      const account = new WalletAccountEvm(SEED_PHRASE, "0'/0/0")

      expect(account.path).toBe(ACCOUNT.path)

      expect(account.keyPair).toEqual({
        privateKey: new Uint8Array(Buffer.from(ACCOUNT.keyPair.privateKey, 'hex')),
        publicKey: new Uint8Array(Buffer.from(ACCOUNT.keyPair.publicKey, 'hex'))
      })
    })

    test('should successfully initialize an account for the given seed and path', async () => {
      const account = new WalletAccountEvm(SEED, "0'/0/0")

      expect(account.path).toBe(ACCOUNT.path)

      expect(account.keyPair).toEqual({
        privateKey: new Uint8Array(Buffer.from(ACCOUNT.keyPair.privateKey, 'hex')),
        publicKey: new Uint8Array(Buffer.from(ACCOUNT.keyPair.publicKey, 'hex'))
      })
    })

    test('should default to the "0\'/0/0" account path when no path is given', async () => {
      const account = new WalletAccountEvm(SEED_PHRASE)

      expect(account.path).toBe(ACCOUNT.path)
      expect(await account.getAddress()).toBe(ACCOUNT.address)
    })

    test('should treat a config object in the path position as the configuration', async () => {
      const account = new WalletAccountEvm(SEED_PHRASE, { transactionMaxFee: 1n })

      expect(account.path).toBe(ACCOUNT.path)
      expect(await account.getAddress()).toBe(ACCOUNT.address)
    })

    test('should throw if the seed phrase is invalid', () => {
      // eslint-disable-next-line no-new
      expect(() => { new WalletAccountEvm(INVALID_SEED_PHRASE, "0'/0/0") })
        .toThrow(ValueError)
      // eslint-disable-next-line no-new
      expect(() => { new WalletAccountEvm(INVALID_SEED_PHRASE, "0'/0/0") })
        .toThrow('The seed phrase is invalid.')
    })

    test('should throw if the path is invalid', () => {
      // eslint-disable-next-line no-new
      expect(() => { new WalletAccountEvm(SEED_PHRASE, "a'/b/c") })
        .toThrow('invalid path component')
    })

    test('should derive the same account as a manually derived signer', async () => {
      const seededAccount = new WalletAccountEvm(SEED_PHRASE, "0'/0/0")
      const signerAccount = new WalletAccountEvm(await new SeedSignerEvm(SEED_PHRASE, "m/44'/60'").derive("0'/0/0"))

      expect(await seededAccount.getAddress()).toBe(await signerAccount.getAddress())
    })

    test('should successfully initialize an account with a signer (signer overload)', async () => {
      const mockSigner = {
        address: ACCOUNT.address,
        path: ACCOUNT.path,
        keyPair: {
          privateKey: new Uint8Array(Buffer.from(ACCOUNT.keyPair.privateKey, 'hex')),
          publicKey: new Uint8Array(Buffer.from(ACCOUNT.keyPair.publicKey, 'hex'))
        },
        isDerivable: false,
        getAddress: async () => ACCOUNT.address,
        sign: async () => '0xmocksignature',
        dispose: () => {}
      }

      const account = new WalletAccountEvm(mockSigner)

      expect(await account.getAddress()).toBe(ACCOUNT.address)
      expect(account.path).toBe(ACCOUNT.path)
      expect(account.keyPair).toEqual(mockSigner.keyPair)
      expect(await account.sign('any message')).toBe('0xmocksignature')
    })
  })

  describe('fromPrivateKey', () => {
    test('should create the account from a raw private key', async () => {
      const account = WalletAccountEvm.fromPrivateKey(ACCOUNT.keyPair.privateKey, { provider })

      expect(account).toBeInstanceOf(WalletAccountEvm)
      expect(await account.getAddress()).toBe(ACCOUNT.address)

      account.dispose()
    })

    test('should wipe the internally created signer on disposal', () => {
      const account = WalletAccountEvm.fromPrivateKey(ACCOUNT.keyPair.privateKey)

      expect(account.keyPair.privateKey).not.toBeNull()

      account.dispose()

      expect(account.keyPair.privateKey).toBeNull()
    })
  })

  describe('sign', () => {
    const MESSAGE = 'Dummy message to sign.'

    const EXPECTED_SIGNATURE = '0xd130f94c52bf393206267278ac0b6009e14f11712578e5c1f7afe4a12685c5b96a77a0832692d96fc51f4bd403839572c55042ecbcc92d215879c5c8bb5778c51c'

    test('should return the correct signature', async () => {
      const signature = await account.sign(MESSAGE)

      expect(signature).toBe(EXPECTED_SIGNATURE)
    })
  })

  describe('signTypedData', () => {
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

    const EXPECTED_SIGNATURE = '0xd5d54d9a7fe501ab5dc1532a443a4f70bc8b6ad1c3f09caac9b891efa8701cac5ad1d4830c7bc7ed2688965ed6b04d25e8f55906a843689fdf79100aee3a5dc71c'

    test('should return the correct signature', async () => {
      const signature = await account.signTypedData({
        domain: DOMAIN,
        types: TYPES,
        primaryType: 'Mail',
        message: MESSAGE
      })

      expect(signature).toBe(EXPECTED_SIGNATURE)
    })
  })

  describe('signTransaction', () => {
    const TRANSACTION = {
      to: SPENDER_ADDRESS,
      value: 1_000n,
      gasLimit: 21_000n,
      maxFeePerGas: 2_000_000_000n,
      maxPriorityFeePerGas: 1_000_000_000n,
      nonce: 0,
      chainId: 31_337n
    }

    test('should sign a transaction and return a valid hex string', async () => {
      const accountWithoutProvider = new WalletAccountEvm(SEED_PHRASE, "0'/0/0")

      const signedTx = await accountWithoutProvider.signTransaction(TRANSACTION)

      expect(signedTx).toBe(SIGNED_TRANSACTION)
    })

    test('should throw if transaction fee exceeds the transaction max fee configuration', async () => {
      const account = new WalletAccountEvm(await new SeedSignerEvm(SEED_PHRASE, "m/44'/60'").derive("0'/0/0"), {
        provider,
        transactionMaxFee: 0
      })

      const promise = account.signTransaction(TRANSACTION)

      await expect(promise).rejects.toThrow(MaximumFeeExceededError)
      await expect(promise).rejects.toThrow('Exceeded maximum fee cost for transaction operation.')
    })

    test('should not enforce transaction max fee without a provider', async () => {
      const account = new WalletAccountEvm(SEED_PHRASE, "0'/0/0", {
        transactionMaxFee: 0
      })

      const signedTx = await account.signTransaction(TRANSACTION)

      expect(signedTx).toBe(SIGNED_TRANSACTION)
    })

    test('should allow a fee exactly equal to transactionMaxFee', async () => {
      const accountAtLimit = new WalletAccountEvm(await new SeedSignerEvm(SEED_PHRASE, "m/44'/60'").derive("0'/0/0"), {
        provider,
        transactionMaxFee: TRANSACTION.gasLimit * TRANSACTION.maxFeePerGas
      })

      const signedTx = await accountAtLimit.signTransaction(TRANSACTION)

      expect(signedTx).toBeTruthy()
    })

    test.each([
      ['the wallet configuration', { chainId: 10 }, 10n],
      ['the provider', { provider: true }, 1n],
      ['the provider if the configured chain id is 0', { chainId: 0, provider: true }, 1n],
      ['the wallet configuration over the provider', { chainId: 10, provider: true }, 10n]
    ])('should take a missing chain id from %s', async (_, config, expectedChainId) => {
      const configured = new WalletAccountEvm(SEED_PHRASE, "0'/0/0", {
        ...config,
        ...(config.provider && { provider })
      })
      const { chainId, ...transaction } = TRANSACTION

      const signedTx = await configured.signTransaction(transaction)

      expect(Transaction.from(signedTx).chainId).toBe(expectedChainId)
    })

    test('should take the chain id from the transaction over the wallet configuration', async () => {
      const configured = new WalletAccountEvm(SEED_PHRASE, "0'/0/0", { chainId: 10 })

      const signedTx = await configured.signTransaction(TRANSACTION)

      expect(Transaction.from(signedTx).chainId).toBe(31_337n)
    })

    test('should sign a legacy transaction for the configured chain', async () => {
      const configured = new WalletAccountEvm(SEED_PHRASE, "0'/0/0", { chainId: 10 })
      const { chainId, maxFeePerGas, maxPriorityFeePerGas, ...transaction } = TRANSACTION

      const signedTx = await configured.signTransaction({ ...transaction, type: 0, gasPrice: 2_000_000_000n })

      expect(Transaction.from(signedTx).chainId).toBe(10n)
    })

    test.each([
      ['no chain id can be resolved', {}, {}],
      ['a legacy transaction has no chain id', {}, { type: 0, gasPrice: 2_000_000_000n }],
      ["the transaction's chain id is 0, even with a configured one", { chainId: 10 }, { chainId: 0 }],
      ['the provider reports chain id 0', { provider: createProvider({ eth_chainId: () => '0x0', net_version: () => '0' }) }, {}]
    ])('should throw if %s', async (_, config, overrides) => {
      const configured = new WalletAccountEvm(SEED_PHRASE, "0'/0/0", config)
      const { chainId, maxFeePerGas, maxPriorityFeePerGas, ...transaction } = TRANSACTION

      const promise = configured.signTransaction({ ...transaction, ...overrides })

      await expect(promise).rejects.toThrow(ValueError)
      await expect(promise).rejects.toThrow('A chain id is required to sign a transaction.')
    })

    test('should throw if a transaction is explicitly typed as a blob transaction', async () => {
      const promise = account.signTransaction({
        to: SPENDER_ADDRESS,
        value: 1_000,
        type: 3
      })

      await expect(promise).rejects.toThrow(ValueError)
      await expect(promise).rejects.toThrow('eip-4844 blob transactions are not supported')
    })

    test('should throw if a transaction carries blob fields', async () => {
      const promise = account.signTransaction({
        to: SPENDER_ADDRESS,
        value: 1_000,
        maxFeePerBlobGas: 1_000_000_000,
        blobVersionedHashes: ['0x' + '01'.repeat(32)]
      })

      await expect(promise).rejects.toThrow(ValueError)
      await expect(promise).rejects.toThrow('eip-4844 blob transactions are not supported')
    })

    test('should allow a fee below transactionMaxFee', async () => {
      const accountBelowLimit = new WalletAccountEvm(await new SeedSignerEvm(SEED_PHRASE, "m/44'/60'").derive("0'/0/0"), {
        provider,
        transactionMaxFee: MOCKED_FEE + 1n
      })

      const signedTx = await accountBelowLimit.signTransaction(TRANSACTION)

      expect(signedTx).toBeTruthy()
    })
  })

  describe('sendTransaction', () => {
    test('should estimate the gas once and sign the transaction with that estimate', async () => {
      const { hash } = await account.sendTransaction({ to: SPENDER_ADDRESS, value: 1_000 })

      expect(hash).toBe(DUMMY_TX_HASH)

      const estimateGasCalls = provider.request.mock.calls.filter(([{ method }]) => method === 'eth_estimateGas')

      expect(estimateGasCalls).toHaveLength(1)

      const transaction = Transaction.from(provider.sentRawTransactions[0])

      expect(transaction.gasLimit).toBe(MOCKED_GAS)
    })

    test('should throw if the estimated gas makes the fee exceed the transaction max fee', async () => {
      const provider = createProvider({
        eth_estimateGas: () => toQuantity(30_000_000n)
      })
      const account = new WalletAccountEvm(SEED_PHRASE, "0'/0/0", {
        provider,
        transactionMaxFee: MOCKED_GAS * 10_000_000_000n
      })

      const promise = account.sendTransaction({ to: SPENDER_ADDRESS, value: 1_000 })

      await expect(promise).rejects.toThrow(MaximumFeeExceededError)
      await expect(promise).rejects.toThrow('Exceeded maximum fee cost for transaction operation.')
      expect(provider.sentRawTransactions).toEqual([])
    })

    test('should broadcast a signed transaction unchanged', async () => {
      const { hash, fee } = await account.sendTransaction(SIGNED_TRANSACTION)

      expect(hash).toBe(DUMMY_TX_HASH)
      expect(fee).toBe(SIGNED_TRANSACTION_FEE)
      expect(provider.sentRawTransactions).toEqual([SIGNED_TRANSACTION])
    })

    test('should sign and broadcast a transaction', async () => {
      const TRANSACTION = {
        to: SPENDER_ADDRESS,
        value: 1_000
      }

      const { hash, fee } = await account.sendTransaction(TRANSACTION)

      expect(hash).toBe(DUMMY_TX_HASH)
      expect(fee).toBe(MOCKED_FEE)

      const transaction = Transaction.from(provider.sentRawTransactions[0])

      expect(transaction.to).toBe(TRANSACTION.to)
      expect(transaction.value).toBe(BigInt(TRANSACTION.value))
      expect(transaction.chainId).toBe(1n)
      expect(transaction.from).toBe(ACCOUNT.address)
    })

    test('should use the next nonce for consecutive transactions', async () => {
      // The pending nonce moves up as soon as a transaction is broadcast, so the second transaction must not reuse a
      // nonce that the provider's read cache still holds from the first one.
      let pendingNonce = 0

      const provider = createProvider({
        eth_getTransactionCount: () => toQuantity(pendingNonce),
        eth_sendRawTransaction: () => {
          pendingNonce++
          return DUMMY_TX_HASH
        }
      })
      const account = new WalletAccountEvm(SEED_PHRASE, "0'/0/0", { provider })

      await account.sendTransaction({ to: SPENDER_ADDRESS, value: 1_000 })
      await account.sendTransaction({ to: SPENDER_ADDRESS, value: 1_000 })

      const nonces = provider.request.mock.calls
        .filter(([{ method }]) => method === 'eth_sendRawTransaction')
        .map(([{ params }]) => Transaction.from(params[0]).nonce)

      expect(nonces).toEqual([0, 1])
    })

    test('should keep a nonce set on the transaction', async () => {
      await account.sendTransaction({ to: SPENDER_ADDRESS, value: 1_000, nonce: 9 })

      const transaction = Transaction.from(provider.sentRawTransactions[0])

      expect(transaction.nonce).toBe(9)
    })

    test('should throw if transaction fee exceeds the transaction max fee configuration', async () => {
      const account = new WalletAccountEvm(await new SeedSignerEvm(SEED_PHRASE, "m/44'/60'").derive("0'/0/0"), {
        provider,
        transactionMaxFee: 0
      })

      const promise = account.sendTransaction({ to: SPENDER_ADDRESS, value: 1_000 })

      await expect(promise).rejects.toThrow(MaximumFeeExceededError)
      await expect(promise).rejects.toThrow('Exceeded maximum fee cost for transaction operation.')
    })

    test('should not broadcast a signed transaction that exceeds the transaction max fee configuration', async () => {
      const account = new WalletAccountEvm(await new SeedSignerEvm(SEED_PHRASE).derive("0'/0/0"), {
        provider,
        transactionMaxFee: 0
      })

      await expect(account.sendTransaction(SIGNED_TRANSACTION))
        .rejects.toThrow('Exceeded maximum fee cost for transaction operation.')

      expect(provider.sentRawTransactions).toEqual([])
    })

    test('should allow a fee exactly equal to transactionMaxFee', async () => {
      const TRANSACTION = {
        to: SPENDER_ADDRESS,
        value: 1_000
      }

      const accountAtLimit = new WalletAccountEvm(await new SeedSignerEvm(SEED_PHRASE, "m/44'/60'").derive("0'/0/0"), {
        provider,
        transactionMaxFee: MOCKED_FEE
      })

      const result = await accountAtLimit.sendTransaction(TRANSACTION)

      expect(result).toHaveProperty('hash')
    })

    test('should allow a fee below transactionMaxFee', async () => {
      const TRANSACTION = {
        to: SPENDER_ADDRESS,
        value: 1_000
      }

      const accountBelowLimit = new WalletAccountEvm(await new SeedSignerEvm(SEED_PHRASE, "m/44'/60'").derive("0'/0/0"), {
        provider,
        transactionMaxFee: MOCKED_FEE + 1n
      })

      const result = await accountBelowLimit.sendTransaction(TRANSACTION)

      expect(result).toHaveProperty('hash')
    })

    test('should throw if the account is not connected to a provider', async () => {
      const account = new WalletAccountEvm(SEED_PHRASE, "0'/0/0")

      const promise = account.sendTransaction({ })

      await expect(promise).rejects.toThrow(ProviderRequiredError)
      await expect(promise).rejects.toThrow('The wallet must be connected to a provider to send transactions.')
    })

    test('should throw if an eip-1559 transaction also sets a gas price', async () => {
      const promise = account.sendTransaction({
        to: SPENDER_ADDRESS,
        value: 1_000,
        gasPrice: 1_000_000_000,
        maxFeePerGas: 2_000_000_000
      })

      await expect(promise).rejects.toThrow(ValueError)
      await expect(promise).rejects.toThrow('eip-1559 transaction does not support gasPrice')
    })

    test('should throw if a legacy transaction sets eip-1559 fee fields', async () => {
      const promise = account.sendTransaction({
        to: SPENDER_ADDRESS,
        value: 1_000,
        type: 0,
        maxFeePerGas: 2_000_000_000
      })

      await expect(promise).rejects.toThrow(ValueError)
      await expect(promise).rejects.toThrow('pre-eip-1559 transaction does not support maxFeePerGas/maxPriorityFeePerGas')
    })

    test('should throw if a transaction is explicitly typed as a blob transaction', async () => {
      const promise = account.sendTransaction({
        to: SPENDER_ADDRESS,
        value: 1_000,
        type: 3
      })

      await expect(promise).rejects.toThrow(ValueError)
      await expect(promise).rejects.toThrow('eip-4844 blob transactions are not supported')
    })

    test('should throw if an eip-7702 transaction also sets a gas price', async () => {
      const promise = account.sendTransaction({
        to: SPENDER_ADDRESS,
        value: 1_000,
        type: 4,
        gasPrice: 1_000_000_000
      })

      await expect(promise).rejects.toThrow(ValueError)
      await expect(promise).rejects.toThrow('eip-7702 transaction does not support gasPrice')
    })

    test('should throw if a transaction with an authorization list also sets a gas price', async () => {
      const authorization = await account.signAuthorization({ address: DELEGATE_CONTRACT_ADDRESS })

      const promise = account.sendTransaction({
        to: SPENDER_ADDRESS,
        value: 1_000,
        gasPrice: 1_000_000_000,
        authorizationList: [authorization]
      })

      await expect(promise).rejects.toThrow(ValueError)
      await expect(promise).rejects.toThrow('eip-7702 transaction does not support gasPrice')
    })

    test('should populate an eip-7702 transaction with eip-1559 fee fields', async () => {
      const authorization = await account.signAuthorization({ address: DELEGATE_CONTRACT_ADDRESS })

      await account.sendTransaction({
        to: SPENDER_ADDRESS,
        value: 1_000,
        authorizationList: [authorization]
      })

      const transaction = Transaction.from(provider.sentRawTransactions[0])

      expect(transaction.type).toBe(4)
      expect(transaction.maxFeePerGas).toBe(MOCKED_FEE_RATE)
      expect(transaction.maxPriorityFeePerGas).toBe(1_000_000_000n)
      expect(transaction.gasPrice).toBe(null)
    })

    test('should throw if a transaction carries blob fields', async () => {
      const promise = account.sendTransaction({
        to: SPENDER_ADDRESS,
        value: 1_000,
        maxFeePerBlobGas: 1_000_000_000,
        blobVersionedHashes: ['0x' + '01'.repeat(32)]
      })

      await expect(promise).rejects.toThrow(ValueError)
      await expect(promise).rejects.toThrow('eip-4844 blob transactions are not supported')
    })

    test('should throw if a raw transaction is a blob transaction', async () => {
      const promise = account.sendTransaction(SIGNED_BLOB_TRANSACTION)

      await expect(promise).rejects.toThrow(ValueError)
      await expect(promise).rejects.toThrow('eip-4844 blob transactions are not supported')

      expect(provider.sentRawTransactions).toEqual([])
    })
  })

  describe('quoteSendTransaction', () => {
    test('should quote a signed transaction from its own gas limit and fee cap after simulating it', async () => {
      const estimateGasMock = jest.fn(() => toQuantity(MOCKED_GAS))
      const account = new WalletAccountEvm(await new SeedSignerEvm(SEED_PHRASE).derive("0'/0/0"), {
        provider: createProvider({ eth_estimateGas: estimateGasMock })
      })

      const { fee } = await account.quoteSendTransaction(SIGNED_TRANSACTION)

      expect(fee).toBe(SIGNED_TRANSACTION_FEE)
      expect(estimateGasMock).toHaveBeenCalledWith([{
        from: ACCOUNT.address.toLowerCase(),
        to: SPENDER_ADDRESS.toLowerCase(),
        data: '0x',
        value: '0x3e8',
        gas: '0x5208',
        maxFeePerGas: '0x77359400',
        maxPriorityFeePerGas: '0x3b9aca00',
        type: '0x2',
        nonce: '0x0',
        chainId: '0x7a69'
      }])
    })

    test('should quote a legacy signed transaction from its own gas limit and gas price', async () => {
      const estimateGasMock = jest.fn(() => toQuantity(MOCKED_GAS))
      const account = new WalletAccountEvm(await new SeedSignerEvm(SEED_PHRASE).derive("0'/0/0"), {
        provider: createProvider({ eth_estimateGas: estimateGasMock })
      })

      const LEGACY_TRANSACTION = {
        type: 0,
        chainId: 1,
        nonce: 0,
        to: SPENDER_ADDRESS,
        value: 1_000n,
        gasLimit: 21_000n,
        gasPrice: 5_000_000_000n
      }
      const signedTransaction = await new Wallet('0x' + ACCOUNT.keyPair.privateKey).signTransaction(LEGACY_TRANSACTION)

      const { fee } = await account.quoteSendTransaction(signedTransaction)

      expect(fee).toBe(LEGACY_TRANSACTION.gasLimit * LEGACY_TRANSACTION.gasPrice)
      expect(estimateGasMock).toHaveBeenCalledWith([{
        from: ACCOUNT.address.toLowerCase(),
        to: SPENDER_ADDRESS.toLowerCase(),
        data: '0x',
        value: '0x3e8',
        gas: '0x5208',
        gasPrice: toQuantity(LEGACY_TRANSACTION.gasPrice),
        type: '0x0',
        nonce: '0x0',
        chainId: '0x1'
      }])
    })

    test('should not broadcast a transfer that would revert even when its gas limit is pinned', async () => {
      const provider = createProvider({
        eth_estimateGas: () => { throw new Error('execution reverted: ERC20: transfer amount exceeds balance') }
      })
      const account = new WalletAccountEvm(await new SeedSignerEvm(SEED_PHRASE).derive("0'/0/0"), { provider })

      const promise = account.transfer({
        token: TOKEN_ADDRESS,
        recipient: SPENDER_ADDRESS,
        amount: 100,
        gasLimit: 90_000n,
        maxFeePerGas: 30_000_000_000n,
        maxPriorityFeePerGas: 2_000_000_000n
      })

      await expect(promise).rejects.toMatchObject({ code: 'CALL_EXCEPTION', action: 'estimateGas' })
      expect(provider.sentRawTransactions).toEqual([])
    })

    test('should throw if quoting a raw transaction without a provider', async () => {
      const account = new WalletAccountEvm(await new SeedSignerEvm(SEED_PHRASE).derive("0'/0/0"))

      const promise = account.quoteSendTransaction('0xdeadbeef')

      await expect(promise).rejects.toThrow(ProviderRequiredError)
      await expect(promise).rejects.toThrow('The wallet must be connected to a provider to quote send transaction operations.')
    })

    test('should throw if quoting a raw blob transaction', async () => {
      const promise = account.quoteSendTransaction(SIGNED_BLOB_TRANSACTION)

      await expect(promise).rejects.toThrow(ValueError)
      await expect(promise).rejects.toThrow('eip-4844 blob transactions are not supported')
    })

    test('should throw if quoting a blob transaction', async () => {
      const promise = account.quoteSendTransaction({
        to: SPENDER_ADDRESS,
        value: 1_000,
        type: 3
      })

      await expect(promise).rejects.toThrow(ValueError)
      await expect(promise).rejects.toThrow('eip-4844 blob transactions are not supported')
    })
  })

  describe('transfer', () => {
    test('should not apply the transaction max fee to a transfer', async () => {
      const provider = createProvider()
      const account = new WalletAccountEvm(SEED_PHRASE, "0'/0/0", {
        provider,
        transactionMaxFee: 0,
        transferMaxFee: MOCKED_FEE
      })

      const { hash, fee } = await account.transfer({ token: TOKEN_ADDRESS, recipient: SPENDER_ADDRESS, amount: 100 })

      expect(hash).toBe(DUMMY_TX_HASH)
      expect(fee).toBe(MOCKED_FEE)

      const transaction = Transaction.from(provider.sentRawTransactions[0])

      expect(transaction.gasLimit).toBe(MOCKED_GAS)
      expect(transaction.maxFeePerGas).toBe(MOCKED_FEE_RATE)
    })

    test('should estimate the gas once and sign the transfer with that estimate', async () => {
      const { hash } = await account.transfer({ token: TOKEN_ADDRESS, recipient: SPENDER_ADDRESS, amount: 100 })

      expect(hash).toBe(DUMMY_TX_HASH)

      const estimateGasCalls = provider.request.mock.calls.filter(([{ method }]) => method === 'eth_estimateGas')

      expect(estimateGasCalls).toHaveLength(1)

      const transaction = Transaction.from(provider.sentRawTransactions[0])

      expect(transaction.gasLimit).toBe(MOCKED_GAS)
    })

    test('should throw if the estimated gas makes the fee exceed the transfer max fee', async () => {
      const provider = createProvider({
        eth_estimateGas: () => toQuantity(30_000_000n)
      })
      const account = new WalletAccountEvm(SEED_PHRASE, "0'/0/0", {
        provider,
        transferMaxFee: MOCKED_GAS * 10_000_000_000n
      })

      const promise = account.transfer({ token: TOKEN_ADDRESS, recipient: SPENDER_ADDRESS, amount: 100 })

      await expect(promise).rejects.toThrow(MaximumFeeExceededError)
      await expect(promise).rejects.toThrow('Exceeded maximum fee cost for transfer operation.')
      expect(provider.sentRawTransactions).toEqual([])
    })

    test('should sign and broadcast a token transfer', async () => {
      const TRANSFER = {
        token: TOKEN_ADDRESS,
        recipient: SPENDER_ADDRESS,
        amount: 100
      }

      const { hash, fee } = await account.transfer(TRANSFER)

      expect(hash).toBe(DUMMY_TX_HASH)
      expect(fee).toBe(MOCKED_FEE)

      const iface = new Interface(['function transfer(address to, uint256 amount) returns (bool)'])
      const data = iface.encodeFunctionData('transfer', [TRANSFER.recipient, TRANSFER.amount])

      const transaction = Transaction.from(provider.sentRawTransactions[0])

      expect(transaction.to).toBe(TRANSFER.token)
      expect(transaction.value).toBe(0n)
      expect(transaction.data).toBe(data)
    })

    test('should carry the gas overrides set on the options onto the broadcast transaction', async () => {
      const TRANSFER = {
        token: TOKEN_ADDRESS,
        recipient: SPENDER_ADDRESS,
        amount: 100,
        gasLimit: 90_000n,
        maxFeePerGas: 30_000_000_000n,
        maxPriorityFeePerGas: 2_000_000_000n
      }

      const { hash, fee } = await account.transfer(TRANSFER)

      expect(hash).toBe(DUMMY_TX_HASH)
      expect(fee).toBe(TRANSFER.gasLimit * TRANSFER.maxFeePerGas)

      const transaction = Transaction.from(provider.sentRawTransactions[0])

      expect(transaction.type).toBe(2)
      expect(transaction.gasLimit).toBe(TRANSFER.gasLimit)
      expect(transaction.maxFeePerGas).toBe(TRANSFER.maxFeePerGas)
      expect(transaction.maxPriorityFeePerGas).toBe(TRANSFER.maxPriorityFeePerGas)
    })

    test('should throw if transfer fee exceeds the transfer max fee configuration', async () => {
      const account = new WalletAccountEvm(
        await new SeedSignerEvm(SEED_PHRASE, "m/44'/60'").derive("0'/0/0"),
        { provider, transferMaxFee: 0 }
      )

      const promise = account.transfer({ token: TOKEN_ADDRESS, recipient: SPENDER_ADDRESS, amount: 100 })

      await expect(promise).rejects.toThrow(MaximumFeeExceededError)
      await expect(promise).rejects.toThrow('Exceeded maximum fee cost for transfer operation.')
    })

    test('should throw if the account is not connected to a provider', async () => {
      const account = new WalletAccountEvm(SEED_PHRASE, "0'/0/0")

      const promise = account.transfer({ })

      await expect(promise).rejects.toThrow(ProviderRequiredError)
      await expect(promise).rejects.toThrow('The wallet must be connected to a provider to transfer tokens.')
    })
  })

  describe('approve', () => {
    const AMOUNT = 100n

    test('should sign and broadcast an approve transaction', async () => {
      const APPROVE_OPTIONS = {
        token: TOKEN_ADDRESS,
        spender: SPENDER_ADDRESS,
        amount: AMOUNT
      }

      const { hash, fee } = await account.approve(APPROVE_OPTIONS)

      expect(hash).toBe(DUMMY_TX_HASH)
      expect(typeof fee).toBe('bigint')
      expect(fee).toBeGreaterThan(0n)

      const iface = new Interface(['function approve(address spender, uint256 amount) returns (bool)'])
      const data = iface.encodeFunctionData('approve', [SPENDER_ADDRESS, AMOUNT])

      const transaction = Transaction.from(provider.sentRawTransactions[0])

      expect(transaction.to).toBe(APPROVE_OPTIONS.token)
      expect(transaction.data).toBe(data)
    })

    test('should carry the gas overrides set on the options onto the broadcast transaction', async () => {
      const APPROVE_OPTIONS = {
        token: TOKEN_ADDRESS,
        spender: SPENDER_ADDRESS,
        amount: AMOUNT,
        gasLimit: 60_000n,
        gasPrice: 5_000_000_000n
      }

      const { hash, fee } = await account.approve(APPROVE_OPTIONS)

      expect(hash).toBe(DUMMY_TX_HASH)
      expect(fee).toBe(APPROVE_OPTIONS.gasLimit * APPROVE_OPTIONS.gasPrice)

      const transaction = Transaction.from(provider.sentRawTransactions[0])

      expect(transaction.type).toBe(2)
      expect(transaction.gasLimit).toBe(APPROVE_OPTIONS.gasLimit)
      expect(transaction.maxFeePerGas).toBe(APPROVE_OPTIONS.gasPrice)
      expect(transaction.maxPriorityFeePerGas).toBe(APPROVE_OPTIONS.gasPrice)
    })

    test('should throw if approving non-zero USDT on mainnet when allowance is non-zero', async () => {
      jest.spyOn(account, 'getAllowance').mockResolvedValue(1n)

      const approveOptions = {
        token: USDT_MAINNET_ADDRESS,
        spender: SPENDER_ADDRESS,
        amount: AMOUNT
      }

      const promise = account.approve(approveOptions)

      await expect(promise).rejects.toThrow(ValueError)
      await expect(promise).rejects.toThrow('USDT requires the current allowance to be reset to 0 before setting a new non-zero value.')
    })

    test('should successfully approve a non-zero amount for USDT on mainnet when allowance is zero', async () => {
      jest.spyOn(account, 'getAllowance').mockResolvedValue(0n)
      const sendTxSpy = jest.spyOn(account, 'sendTransaction').mockResolvedValue({ hash: '0xhash', fee: 0n })

      const approveOptions = {
        token: USDT_MAINNET_ADDRESS,
        spender: SPENDER_ADDRESS,
        amount: AMOUNT
      }

      const iface = new Interface(['function approve(address spender, uint256 amount) returns (bool)'])
      const expectedData = iface.encodeFunctionData('approve', [SPENDER_ADDRESS, AMOUNT])

      const { hash, fee } = await account.approve(approveOptions)

      expect(hash).toBe('0xhash')
      expect(fee).toBe(0n)
      expect(sendTxSpy).toHaveBeenCalledWith({
        to: USDT_MAINNET_ADDRESS,
        value: 0,
        data: expectedData
      })
    })

    test('should successfully approve a zero amount for USDT on mainnet when allowance is non-zero', async () => {
      jest.spyOn(account, 'getAllowance').mockResolvedValue(1n)
      const sendTxSpy = jest.spyOn(account, 'sendTransaction').mockResolvedValue({ hash: '0xhash', fee: 0n })

      const approveOptions = {
        token: USDT_MAINNET_ADDRESS,
        spender: SPENDER_ADDRESS,
        amount: 0
      }

      const iface = new Interface(['function approve(address spender, uint256 amount) returns (bool)'])
      const expectedData = iface.encodeFunctionData('approve', [SPENDER_ADDRESS, 0])

      const { hash, fee } = await account.approve(approveOptions)

      expect(hash).toBe('0xhash')
      expect(fee).toBe(0n)
      expect(sendTxSpy).toHaveBeenCalledWith({
        to: USDT_MAINNET_ADDRESS,
        value: 0,
        data: expectedData
      })
    })

    test('should throw if the account is not connected to a provider', async () => {
      const accountWithoutProvider = new WalletAccountEvm(SEED_PHRASE, "0'/0/0")
      const approveOptions = {
        token: TOKEN_ADDRESS,
        spender: SPENDER_ADDRESS,
        amount: AMOUNT
      }

      const promise = accountWithoutProvider.approve(approveOptions)

      await expect(promise).rejects.toThrow(ProviderRequiredError)
      await expect(promise).rejects.toThrow('The wallet must be connected to a provider to approve funds.')
    })
  })

  describe('toReadOnlyAccount', () => {
    test('should return a read-only copy of the account', async () => {
      const readOnlyAccount = await account.toReadOnlyAccount()

      expect(readOnlyAccount).toBeInstanceOf(WalletAccountReadOnlyEvm)

      expect(await readOnlyAccount.getAddress()).toBe(ACCOUNT.address)
    })
  })

  describe('signAuthorization', () => {
    test('should take the chain id from the wallet config over what a pre-built provider reports', async () => {
      const provider = new BrowserProvider(createProvider({ eth_chainId: () => '0x89' }))
      const account = new WalletAccountEvm(SEED_PHRASE, "0'/0/0", { provider, chainId: 1 })

      const auth = await account.signAuthorization({ address: DELEGATE_CONTRACT_ADDRESS, nonce: 8 })

      expect(auth.chainId).toBe(1n)
      expect(auth.nonce).toBe(8n)
    })

    test('should sign offline when the chain id is configured and the nonce is given', async () => {
      const account = new WalletAccountEvm(SEED_PHRASE, "0'/0/0", { chainId: 1 })

      const auth = await account.signAuthorization({ address: DELEGATE_CONTRACT_ADDRESS, nonce: 8 })

      expect(auth.chainId).toBe(1n)
      expect(auth.nonce).toBe(8n)
    })

    test('should take the nonce from the pending block', async () => {
      const provider = createProvider({ eth_getTransactionCount: ([, blockTag]) => blockTag === 'pending' ? '0x6' : '0x5' })
      const account = new WalletAccountEvm(SEED_PHRASE, "0'/0/0", { provider })

      const auth = await account.signAuthorization({ address: DELEGATE_CONTRACT_ADDRESS, chainId: 1 })

      expect(auth.nonce).toBe(6n)
    })

    test('should throw when chainId and nonce are missing and the account has no provider', async () => {
      const account = new WalletAccountEvm(SEED_PHRASE, "0'/0/0")

      await expect(account.signAuthorization({ address: DELEGATE_CONTRACT_ADDRESS }))
        .rejects.toThrow('The wallet must be connected to a provider to populate the authorization chainId and nonce.')
    })

    test('should sign an authorization without a provider when chainId and nonce are explicit', async () => {
      const account = new WalletAccountEvm(SEED_PHRASE, "0'/0/0")

      const auth = await account.signAuthorization({
        address: DELEGATE_CONTRACT_ADDRESS,
        chainId: 1n,
        nonce: 0
      })

      expect(auth.address.toLowerCase()).toBe(DELEGATE_CONTRACT_ADDRESS.toLowerCase())
      expect(auth.chainId).toBe(1n)
      expect(auth.nonce).toBe(0n)
    })

    test('should sign the authorization for the configured chain, not the one the eip-1193 provider reports', async () => {
      const provider = createProvider({ eth_chainId: () => '0x89' })
      const account = new WalletAccountEvm(SEED_PHRASE, "0'/0/0", { provider, chainId: 1 })

      const auth = await account.signAuthorization({ address: DELEGATE_CONTRACT_ADDRESS })

      expect(auth.chainId).toBe(1n)
      expect(auth.nonce).toBe(0n)
    })

    test('should resolve chain id and nonce from the provider and sign', async () => {
      const auth = await account.signAuthorization({
        address: DELEGATE_CONTRACT_ADDRESS
      })

      expect(auth).toEqual({
        address: DELEGATE_CONTRACT_ADDRESS,
        nonce: 0n,
        chainId: 1n,
        signature: expect.objectContaining({
          r: expect.stringMatching(/^0x[0-9a-f]{64}$/),
          s: expect.stringMatching(/^0x[0-9a-f]{64}$/)
        })
      })
    })

    test('should throw when the chain id is not provided and the provider reports a chain id of 0', async () => {
      const provider = createProvider({ eth_chainId: () => '0x0' })
      const account = new WalletAccountEvm(SEED_PHRASE, "0'/0/0", { provider })

      const promise = account.signAuthorization({ address: DELEGATE_CONTRACT_ADDRESS })

      await expect(promise).rejects.toThrow(AssertionError)
      await expect(promise).rejects.toThrow('The provider reported chain id 0, which would make the authorization valid on every chain.')
    })

    test('should sign an explicit chain id of 0', async () => {
      const account = new WalletAccountEvm(SEED_PHRASE, "0'/0/0")

      const auth = await account.signAuthorization({
        address: DELEGATE_CONTRACT_ADDRESS,
        chainId: 0n,
        nonce: 0
      })

      expect(auth.address).toBe(DELEGATE_CONTRACT_ADDRESS)
      expect(auth.chainId).toBe(0n)
      expect(auth.nonce).toBe(0n)
      expect(auth.signature.serialized).toBe('0xa2860e2f38c91ba2665f2cd7a19209998a4f80dc7ae15300c1c478beac87363c2a1b9313f98684ea63b4654bd6e543714e338870d3031a6371d20539bbe8172d1b')
    })
  })

  describe('delegate', () => {
    test('should send a type 4 transaction delegating to the contract', async () => {
      const { hash, fee } = await account.delegate(DELEGATE_CONTRACT_ADDRESS)

      expect(hash).toBe(DUMMY_TX_HASH)
      expect(fee).toBe(MOCKED_AUTH_LIST_GAS * MOCKED_FEE_RATE)

      const transaction = Transaction.from(provider.sentRawTransactions[0])

      expect(transaction.type).toBe(4)
      expect(transaction.to).toBe(ACCOUNT.address)
      expect(transaction.value).toBe(0n)

      expect(transaction.authorizationList).toHaveLength(1)
      expect(transaction.authorizationList[0].address.toLowerCase()).toBe(DELEGATE_CONTRACT_ADDRESS.toLowerCase())
      // The authorization nonce is the account nonce plus one, since the
      // delegation transaction itself increments the account nonce first.
      expect(transaction.authorizationList[0].nonce).toBe(1n)
    })

    test('should throw if the account is not connected to a provider', async () => {
      const account = new WalletAccountEvm(SEED_PHRASE, "0'/0/0")

      const promise = account.delegate(DELEGATE_CONTRACT_ADDRESS)

      await expect(promise).rejects.toThrow(ProviderRequiredError)
      await expect(promise).rejects.toThrow('The wallet must be connected to a provider to delegate.')
    })

    test('should take the nonce from the pending block so a pending transaction is not replaced', async () => {
      const provider = createProvider({ eth_getTransactionCount: ([, blockTag]) => blockTag === 'pending' ? '0x6' : '0x5' })
      const account = new WalletAccountEvm(SEED_PHRASE, "0'/0/0", { provider })

      await account.delegate(DELEGATE_CONTRACT_ADDRESS)

      const transaction = Transaction.from(provider.sentRawTransactions[0])
      expect(transaction.nonce).toBe(6)
      expect(transaction.authorizationList[0].nonce).toBe(7n)
    })

    test('should delegate on the configured chain when a pre-built provider agrees with it', async () => {
      const eip1193 = createProvider()
      const account = new WalletAccountEvm(SEED_PHRASE, "0'/0/0", { provider: new BrowserProvider(eip1193), chainId: 1 })

      const { hash, fee } = await account.delegate(DELEGATE_CONTRACT_ADDRESS)

      expect(hash).toBe(DUMMY_TX_HASH)
      expect(fee).toBe(MOCKED_AUTH_LIST_GAS * MOCKED_FEE_RATE)

      const transaction = Transaction.from(eip1193.sentRawTransactions[0])
      expect(transaction.chainId).toBe(1n)
      expect(transaction.authorizationList[0].chainId).toBe(1n)
    })

    test('should delegate on the configured chain even if the node reports another one', async () => {
      const provider = createProvider({ eth_chainId: () => '0x89' })
      const account = new WalletAccountEvm(SEED_PHRASE, "0'/0/0", { provider, chainId: 1 })

      await account.delegate(DELEGATE_CONTRACT_ADDRESS)

      const transaction = Transaction.from(provider.sentRawTransactions[0])
      expect(transaction.chainId).toBe(1n)
      expect(transaction.authorizationList[0].chainId).toBe(1n)
    })

    test('should throw before signing anything if a pre-built provider disagrees with the configured chain id', async () => {
      const eip1193 = createProvider({ eth_chainId: () => '0x89' })
      const account = new WalletAccountEvm(SEED_PHRASE, "0'/0/0", { provider: new BrowserProvider(eip1193), chainId: 1 })

      const promise = account.delegate(DELEGATE_CONTRACT_ADDRESS)

      await expect(promise).rejects.toThrow(AssertionError)
      await expect(promise).rejects.toThrow('The provider is on chain 137, not on chain 1.')

      expect(eip1193.sentRawTransactions).toEqual([])
    })

    test('should treat a configured chain id of 0 as not configured', async () => {
      const provider = createProvider()
      const account = new WalletAccountEvm(SEED_PHRASE, "0'/0/0", { provider, chainId: 0 })

      await account.delegate(DELEGATE_CONTRACT_ADDRESS)

      const transaction = Transaction.from(provider.sentRawTransactions[0])
      expect(transaction.chainId).toBe(1n)
      expect(transaction.authorizationList[0].chainId).toBe(1n)
    })

    test('should throw without sending a transaction if the provider reports a chain id of 0', async () => {
      const provider = createProvider({ eth_chainId: () => '0x0' })
      const account = new WalletAccountEvm(SEED_PHRASE, "0'/0/0", { provider })

      const promise = account.delegate(DELEGATE_CONTRACT_ADDRESS)

      await expect(promise).rejects.toThrow(AssertionError)
      await expect(promise).rejects.toThrow('The provider reported chain id 0, which would make the authorization valid on every chain.')

      expect(provider.sentRawTransactions).toEqual([])
    })

    test('should throw before signing anything if the fee exceeds the transaction max fee configuration', async () => {
      const signer = await new SeedSignerEvm(SEED_PHRASE, "m/44'/60'").derive("0'/0/0")
      const signAuthorization = jest.spyOn(signer, 'signAuthorization')
      const account = new WalletAccountEvm(signer, { provider, transactionMaxFee: MOCKED_AUTH_LIST_GAS * MOCKED_FEE_RATE - 1n })

      const promise = account.delegate(DELEGATE_CONTRACT_ADDRESS)

      await expect(promise).rejects.toThrow(MaximumFeeExceededError)
      await expect(promise).rejects.toThrow('Exceeded maximum fee cost for transaction operation.')

      expect(signAuthorization).not.toHaveBeenCalled()
      expect(provider.sentRawTransactions).toEqual([])
    })

    test('should send with the gas price checked before signing even if it rises afterwards', async () => {
      let baseFeePerGas = DUMMY_BLOCK.baseFeePerGas

      const eip1193 = createProvider({
        eth_getBlockByNumber: () => ({ ...DUMMY_BLOCK, baseFeePerGas }),
        eth_getTransactionCount: () => {
          baseFeePerGas = toQuantity(BigInt(DUMMY_BLOCK.baseFeePerGas) * 2n)
          return '0x0'
        }
      })
      const account = new WalletAccountEvm(SEED_PHRASE, "0'/0/0", {
        provider: new BrowserProvider(eip1193, undefined, { cacheTimeout: -1 }),
        transactionMaxFee: MOCKED_AUTH_LIST_GAS * MOCKED_FEE_RATE
      })

      const { hash, fee } = await account.delegate(DELEGATE_CONTRACT_ADDRESS)

      expect(hash).toBe(DUMMY_TX_HASH)
      expect(fee).toBe(MOCKED_AUTH_LIST_GAS * MOCKED_FEE_RATE)

      const transaction = Transaction.from(eip1193.sentRawTransactions[0])
      expect(transaction.maxFeePerGas).toBe(MOCKED_FEE_RATE)
      expect(transaction.maxPriorityFeePerGas).toBe(1_000_000_000n)
    })

    test('should use the gas price for both fees on a chain with a base fee of 0', async () => {
      const provider = createProvider({ eth_getBlockByNumber: () => ({ ...DUMMY_BLOCK, baseFeePerGas: '0x0' }) })
      const account = new WalletAccountEvm(SEED_PHRASE, "0'/0/0", { provider })

      const { hash, fee } = await account.delegate(DELEGATE_CONTRACT_ADDRESS)

      expect(hash).toBe(DUMMY_TX_HASH)
      expect(fee).toBe(MOCKED_AUTH_LIST_GAS * 1_000_000_000n)

      const transaction = Transaction.from(provider.sentRawTransactions[0])
      expect(transaction.maxFeePerGas).toBe(1_000_000_000n)
      expect(transaction.maxPriorityFeePerGas).toBe(1_000_000_000n)
    })

    test('should send the delegation without simulating it', async () => {
      const provider = createProvider({ eth_estimateGas: () => { throw new Error('execution reverted') } })
      const account = new WalletAccountEvm(SEED_PHRASE, "0'/0/0", { provider })

      const { hash, fee } = await account.delegate(DELEGATE_CONTRACT_ADDRESS)

      expect(hash).toBe(DUMMY_TX_HASH)
      expect(fee).toBe(MOCKED_AUTH_LIST_GAS * MOCKED_FEE_RATE)

      const transaction = Transaction.from(provider.sentRawTransactions[0])
      expect(transaction.gasLimit).toBe(MOCKED_AUTH_LIST_GAS)
      expect(transaction.authorizationList[0].address).toBe(DELEGATE_CONTRACT_ADDRESS)
    })
  })

  describe('revokeDelegation', () => {
    test('should send a type 4 transaction delegating to the zero address', async () => {
      const { hash } = await account.revokeDelegation()

      expect(hash).toBe(DUMMY_TX_HASH)

      const transaction = Transaction.from(provider.sentRawTransactions[0])

      expect(transaction.type).toBe(4)
      expect(transaction.authorizationList[0].address).toBe(ZeroAddress)
    })

    test('should throw if the account is not connected to a provider', async () => {
      const account = new WalletAccountEvm(SEED_PHRASE, "0'/0/0")

      const promise = account.revokeDelegation()

      await expect(promise).rejects.toThrow(ProviderRequiredError)
      await expect(promise).rejects.toThrow('The wallet must be connected to a provider to delegate.')
    })

    test('should throw without sending a transaction if the provider reports a chain id of 0', async () => {
      const provider = createProvider({ eth_chainId: () => '0x0' })
      const account = new WalletAccountEvm(SEED_PHRASE, "0'/0/0", { provider })

      const promise = account.revokeDelegation()

      await expect(promise).rejects.toThrow(AssertionError)
      await expect(promise).rejects.toThrow('The provider reported chain id 0, which would make the authorization valid on every chain.')

      expect(provider.sentRawTransactions).toEqual([])
    })

    test('should throw before signing anything if the fee exceeds the transaction max fee configuration', async () => {
      const signer = await new SeedSignerEvm(SEED_PHRASE, "m/44'/60'").derive("0'/0/0")
      const signAuthorization = jest.spyOn(signer, 'signAuthorization')
      const account = new WalletAccountEvm(signer, { provider, transactionMaxFee: MOCKED_AUTH_LIST_GAS * MOCKED_FEE_RATE - 1n })

      const promise = account.revokeDelegation()

      await expect(promise).rejects.toThrow(MaximumFeeExceededError)
      await expect(promise).rejects.toThrow('Exceeded maximum fee cost for transaction operation.')

      expect(signAuthorization).not.toHaveBeenCalled()
      expect(provider.sentRawTransactions).toEqual([])
    })
  })

  describe('dispose', () => {
    test('should erase the private key from memory', async () => {
      const account = new WalletAccountEvm(SEED_PHRASE, "0'/0/0")

      account.dispose()

      expect(account.keyPair.privateKey).toBe(null)
    })

    test('should not dispose a caller-supplied signer', () => {
      const signer = new SeedSignerEvm(SEED_PHRASE)
      const account = new WalletAccountEvm(signer)

      account.dispose()

      // The caller still owns the signer, so it must keep its key.
      expect(signer.keyPair.privateKey).not.toBe(null)

      signer.dispose()
    })

    test('should dispose a caller-supplied signer when shouldWipeSignerOnDisposal is set', () => {
      const signer = new SeedSignerEvm(SEED_PHRASE)
      const account = new WalletAccountEvm(signer, { shouldWipeSignerOnDisposal: true })

      account.dispose()

      expect(account.keyPair.privateKey).toBe(null)
      expect(signer.keyPair.privateKey).toBe(null)
    })

    test('should be safe to call dispose more than once', () => {
      const account = new WalletAccountEvm(SEED_PHRASE, "0'/0/0")

      account.dispose()

      expect(() => account.dispose()).not.toThrow()
    })

    test('should report disposed state after dispose', () => {
      const account = new WalletAccountEvm(SEED_PHRASE, "0'/0/0")

      expect(account.disposed).toBe(false)

      account.dispose()

      expect(account.disposed).toBe(true)
    })

    test('should report disposed state even when a caller-supplied signer is left untouched', () => {
      const signer = new SeedSignerEvm(SEED_PHRASE)
      const account = new WalletAccountEvm(signer)

      account.dispose()

      // The account is disposed even though its unowned signer is still alive.
      expect(account.disposed).toBe(true)
      expect(signer.disposed).toBe(false)

      signer.dispose()
    })

    test('should not report disposed when only the underlying signer is disposed directly', () => {
      const signer = new SeedSignerEvm(SEED_PHRASE)
      const account = new WalletAccountEvm(signer)

      signer.dispose()

      // `disposed` reflects the account's own lifecycle, so disposing the signer externally
      // does not flip it, even though signer-dependent methods now throw (see below).
      expect(account.disposed).toBe(false)
    })

    test('should throw a DisposalError when signing after disposal', async () => {
      const account = new WalletAccountEvm(SEED_PHRASE, "0'/0/0")

      account.dispose()

      await expect(account.sign('Dummy message to sign.')).rejects.toThrow(DisposalError)
      await expect(account.signTransaction({ to: SPENDER_ADDRESS, value: 1n })).rejects.toThrow(DisposalError)
      await expect(account.delegate(DELEGATE_CONTRACT_ADDRESS)).rejects.toThrow(DisposalError)
      await expect(account.revokeDelegation()).rejects.toThrow(DisposalError)
    })

    test('should throw a DisposalError when the underlying shared signer is disposed directly', async () => {
      const signer = new SeedSignerEvm(SEED_PHRASE)
      const account = new WalletAccountEvm(signer)

      signer.dispose()

      await expect(account.sign('Dummy message to sign.')).rejects.toThrow(DisposalError)
    })
  })
})
