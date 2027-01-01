// Copyright 2024 Tether Operations Limited
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
//     http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.

'use strict'

import { Contract, VoidSigner, Transaction, ZeroAddress } from 'ethers'

import { AssertionError, DisposalError, MaximumFeeExceededError, ProviderRequiredError, ValueError } from '@tetherto/wdk-wallet'

import WalletAccountReadOnlyEvm from './wallet-account-read-only-evm.js'

import SeedSignerEvm, { BIP_44_ETH_DERIVATION_PATH_PREFIX } from './signers/seed-signer-evm.js'
import PrivateKeySignerEvm from './signers/private-key-signer-evm.js'

/** @typedef {import('./signers/signer-evm.js').ISignerEvm} ISignerEvm */
/** @typedef {import('ethers').HDNodeWallet} HDNodeWallet */
/** @typedef {import('ethers').AuthorizationRequest} AuthorizationRequest */
/** @typedef {import('ethers').Authorization} Authorization */
/** @typedef {import('ethers').AuthorizationLike} AuthorizationLike */

/** @typedef {import('@tetherto/wdk-wallet').IWalletAccount} IWalletAccount */

/** @typedef {import('@tetherto/wdk-wallet').KeyPair} KeyPair */
/** @typedef {import('@tetherto/wdk-wallet').TransactionResult} TransactionResult */
/** @typedef {import('@tetherto/wdk-wallet').TransferResult} TransferResult */

/** @typedef {import('./wallet-account-read-only-evm.js').TypedData} TypedData */
/** @typedef {import('./wallet-account-read-only-evm.js').EvmTransaction} EvmTransaction */
/** @typedef {import('./wallet-account-read-only-evm.js').EvmTransferOptions} EvmTransferOptions */
/** @typedef {import('./wallet-account-read-only-evm.js').EvmGasOverrides} EvmGasOverrides */
/** @typedef {import('./wallet-account-read-only-evm.js').EvmWalletConfig} EvmWalletConfig */

/**
 * @typedef {Object} ApproveOptions
 * @property {string} token - The address of the token to approve.
 * @property {string} spender - The spender's address.
 * @property {number | bigint} amount - The amount of tokens to approve to the spender.
 */

/**
 * The options of a token approval, extended with the optional gas overrides of an evm transaction.
 *
 * @typedef {ApproveOptions & EvmGasOverrides} EvmApproveOptions
 */

/**
 * @typedef {Object} SignerOptions
 * @property {boolean} [shouldWipeSignerOnDisposal] - If true, wipes the signer given at construction on calls to the 'dispose' method.
 */

// Default BIP-44 account path, relative to BIP_44_ETH_DERIVATION_PATH_PREFIX, used by the
// seed overload when no path is given.
const DEFAULT_ACCOUNT_PATH = "0'/0/0"

const USDT_MAINNET_ADDRESS = '0xdAC17F958D2ee523a2206206994597C13D831ec7'

const DELEGATION_TX_GAS_LIMIT = 100_000

/** @implements {IWalletAccount<string>} */
export default class WalletAccountEvm extends WalletAccountReadOnlyEvm {
  /**
   * Creates a new evm wallet account from a BIP-39 seed, deriving the account's key at the
   * given BIP-44 path.
   *
   * @overload
   * @param {string | Uint8Array} seed - A BIP-39 mnemonic seed phrase, or a raw BIP-32 master seed (16-64 bytes).
   * @param {string} path - The BIP-44 account path, relative to "m/44'/60'" (e.g. "0'/0/0").
   * @param {EvmWalletConfig} [config] - The configuration object.
   * @throws {ValueError} If the given seed phrase is invalid.
   */

  /**
   * Creates a new evm wallet account from a BIP-39 seed at path m/44'/60'/0'/0/0.
   *
   * @overload
   * @param {string | Uint8Array} seed - A BIP-39 mnemonic seed phrase, or a raw BIP-32 master seed (16-64 bytes).
   * @param {EvmWalletConfig} [config] - The configuration object.
   * @throws {ValueError} If the given seed phrase is invalid.
   */

  /**
   * Creates a new evm wallet account using a signer.
   *
   * @overload
   * @param {ISignerEvm} signer - A signer implementing the EVM signer interface.
   * @param {EvmWalletConfig & SignerOptions} [config] - The configuration object.
   */

  constructor (seedOrSigner, pathOrConfig = {}, config = {}) {
    const isSeed = typeof seedOrSigner === 'string' || seedOrSigner instanceof Uint8Array
    const hasPath = typeof pathOrConfig === 'string'
    const [signer, configuration] = isSeed
      ? [
          new SeedSignerEvm(seedOrSigner, `${BIP_44_ETH_DERIVATION_PATH_PREFIX}/${hasPath ? pathOrConfig : DEFAULT_ACCOUNT_PATH}`),
          hasPath ? config : pathOrConfig
        ]
      : [seedOrSigner, pathOrConfig]

    super(signer.address, configuration)

    /**
     * If true, disposes the signer on calls to the 'dispose' method.
     *
     * @protected
     * @type {boolean}
     */
    this._shouldWipeSignerOnDisposal = isSeed || Boolean(configuration.shouldWipeSignerOnDisposal)

    /**
     * The wallet account configuration.
     *
     * @protected
     * @type {EvmWalletConfig}
     */
    this._config = configuration

    /** @private */
    this._signer = signer

    /** @private */
    this._disposed = false
  }

  /**
   * The derivation path of this account (see [BIP-44](https://github.com/bitcoin/bips/blob/master/bip-0044.mediawiki)),
   * or null if the account's signer is not bound to a BIP-44 position (e.g. private-key signers).
   *
   * @type {string | null}
   */
  get path () {
    return this._signer.path
  }

  /**
   * The account's key pair.
   *
   * The uint8 arrays are bound to the wallet account, so any external change will reflect to the internal representation. For this reason,
   * it's strongly recommended to treat the key pair as a read-only view of the keys. While it's still technically possible to alter their
   * content, client code should never do so.
   *
   * @type {KeyPair | null}
   */
  get keyPair () {
    return this._signer.keyPair
  }

  /**
   * True once this account's own {@link dispose} method has been called.
   *
   * This reflects the account's lifecycle only. A caller-supplied signer disposed externally
   * does not flip this flag -- the account is still considered alive until it is disposed itself,
   * even though its signer-dependent methods will throw a {@link DisposalError} (propagated from
   * the disposed signer) in the meantime.
   *
   * @type {boolean}
   */
  get disposed () {
    return this._disposed
  }

  /**
   * Creates a new evm wallet account from a raw private key.
   *
   * @param {string | Uint8Array} privateKey - The raw private key (hex string with or without 0x, or 32 bytes).
   * @param {EvmWalletConfig} [config] - The configuration object.
   * @returns {WalletAccountEvm} The wallet account.
   */
  static fromPrivateKey (privateKey, config = {}) {
    const signer = new PrivateKeySignerEvm(privateKey)
    return new WalletAccountEvm(signer, { ...config, shouldWipeSignerOnDisposal: true })
  }

  /**
   * Returns the account's address.
   *
   * @returns {Promise<string>} The account's address.
   */
  async getAddress () {
    return await this._signer.getAddress()
  }

  /**
   * Signs a message.
   *
   * @param {string} message - The message to sign.
   * @returns {Promise<string>} The message's signature.
   * @throws {DisposalError} If the account, or the externally supplied signer it uses, has been disposed.
   */
  async sign (message) {
    this._guardDisposed()

    return await this._signer.sign(message)
  }

  /**
   * Signs typed data according to EIP-712.
   *
   * @param {TypedData} typedData - The typed data to sign.
   * @returns {Promise<string>} The typed data signature.
   * @throws {DisposalError} If the account, or the externally supplied signer it uses, has been disposed.
   */
  async signTypedData ({ domain, types, message }) {
    this._guardDisposed()

    return await this._signer.signTypedData({ domain, types, message })
  }

  /**
   * Signs a transaction.
   *
   * If a provider is set, it also estimates the transaction's costs and checks them against the transaction max. fee option.
   *
   * The chain id is taken from the transaction if it has one, else from the wallet config if it sets a non-zero one, else from the provider.
   *
   * @param {EvmTransaction} tx - The transaction to sign.
   * @returns {Promise<string>} The signed transaction as a hex string.
   * @throws {ValueError} If the transaction is an EIP-4844 (type 3) blob transaction.
   * @throws {ValueError} If the resolved chain id is missing or 0.
   * @throws {MaximumFeeExceededError} If a provider is set, and the transaction's cost surpasses the transaction max. fee option.
   * @throws {DisposalError} If the account, or the externally supplied signer it uses, has been disposed.
   */
  async signTransaction (tx) {
    this._guardDisposed()

    if (WalletAccountReadOnlyEvm._isBlobTransaction(tx)) {
      throw new ValueError('eip-4844 blob transactions are not supported')
    }

    if (this._provider && this._config.transactionMaxFee !== undefined) {
      const { fee } = await this.quoteSendTransaction(tx)

      if (fee > this._config.transactionMaxFee) {
        throw new MaximumFeeExceededError('Exceeded maximum fee cost for transaction operation.')
      }
    }
    const chainId = tx.chainId ?? (this._config.chainId || (await this._provider?.getNetwork())?.chainId)

    if (!chainId || BigInt(chainId) === 0n) {
      throw new ValueError('A chain id is required to sign a transaction.')
    }

    return await this._signer.signTransaction({
      from: await this.getAddress(),
      ...tx,
      chainId
    })
  }

  /**
   * Sends a transaction.
   *
   * @param {EvmTransaction | string} tx - The transaction, or a signed raw transaction as a hex string.
   * @returns {Promise<TransactionResult>} The transaction's result; the fee is the maximum cost of the transaction as signed.
   * @throws {ProviderRequiredError} If the wallet is not connected to a provider.
   * @throws {MaximumFeeExceededError} If the transaction's cost exceeds the maximum transaction fee option.
   * @throws {ValueError} If the transaction mixes fee fields that its type doesn't support, or if it is an EIP-4844 (type 3) blob transaction.
   * @throws {DisposalError} If the account, or the externally supplied signer it uses, has been disposed.
   * @throws {Error} If the simulation of the transaction reverts, as an ethers error with code `CALL_EXCEPTION`.
   */
  async sendTransaction (tx) {
    this._guardDisposed()

    if (!this._provider) {
      throw new ProviderRequiredError('The wallet must be connected to a provider to send transactions.')
    }

    const maxFeeExceededErrorMessage = 'Exceeded maximum fee cost for transaction operation.'

    if (typeof tx === 'string') {
      const { fee } = await this.quoteSendTransaction(tx)

      this._assertMaxFee(fee, this._config.transactionMaxFee, maxFeeExceededErrorMessage)

      const hash = await this._provider.send('eth_sendRawTransaction', [tx])
      return { hash, fee }
    }

    return await this._sendPopulated(tx, this._config.transactionMaxFee, maxFeeExceededErrorMessage)
  }

  /** @private */
  _assertMaxFee (fee, maxFee, maxFeeExceededErrorMessage) {
    if (maxFee !== undefined && fee > maxFee) {
      throw new MaximumFeeExceededError(maxFeeExceededErrorMessage)
    }
  }

  /** @private */
  static _getMaxFee (tx) {
    return BigInt(tx.gasLimit) * BigInt(tx.maxFeePerGas ?? tx.gasPrice)
  }

  /** @private */
  async _getPendingNonce (address) {
    // A raw call, because provider.getTransactionCount goes through the ethers read cache (250ms by default).
    const nonce = await this._provider.send('eth_getTransactionCount', [address, 'pending'])
    return Number(nonce)
  }

  /** @private */
  async _sendPopulated (tx, maxFee, maxFeeExceededErrorMessage) {
    WalletAccountReadOnlyEvm._validateFeeFields(tx)

    const address = await this.getAddress()

    const gasLimit = await this._estimateGas({ from: address, ...tx })

    const nonce = tx.nonce ?? await this._getPendingNonce(address)

    const voidSigner = new VoidSigner(address, this._provider)
    const populated = await voidSigner.populateTransaction({ ...tx, nonce, gasLimit: tx.gasLimit ?? gasLimit })
    const fee = WalletAccountEvm._getMaxFee(populated)

    this._assertMaxFee(fee, maxFee, maxFeeExceededErrorMessage)

    const signed = await this._signer.signTransaction(populated)
    const hash = await this._provider.send('eth_sendRawTransaction', [signed])

    return { hash, fee }
  }

  /**
   * Quotes the costs of a send transaction operation.
   *
   * The transaction is always simulated through gas estimation, so one that would revert is rejected here instead of
   * reaching the signer. A `gasLimit` set on the transaction replaces the estimated gas in the quote, and a `maxFeePerGas`
   * (or `gasPrice`) set on it replaces the fee rate fetched from the provider, so the quote is the transaction's maximum
   * cost as it will be sent.
   * A signed raw transaction is simulated the same way and quoted from its own gas limit and fee cap.
   *
   * @param {EvmTransaction | string} tx - The transaction, or a signed raw transaction as a hex string.
   * @returns {Promise<Omit<TransactionResult, 'hash'>>} The transaction's quotes.
   * @throws {ProviderRequiredError} If the wallet is not connected to a provider.
   * @throws {ValueError} If the transaction mixes fee fields that its type doesn't support, or if it is an EIP-4844 (type 3) blob transaction.
   * @throws {Error} If the simulation of the transaction reverts, as an ethers error with code `CALL_EXCEPTION`.
   */
  async quoteSendTransaction (tx) {
    if (typeof tx === 'string') {
      if (!this._provider) {
        throw new ProviderRequiredError('The wallet must be connected to a provider to quote send transaction operations.')
      }

      const parsedTx = Transaction.from(tx)

      if (WalletAccountReadOnlyEvm._isBlobTransaction(parsedTx)) {
        throw new ValueError('eip-4844 blob transactions are not supported')
      }

      const { from, to, value, data, gasLimit, gasPrice, maxFeePerGas, maxPriorityFeePerGas, type, nonce, chainId, authorizationList } = parsedTx

      await this._estimateGas({ from, to, value, data, gasLimit, gasPrice, maxFeePerGas, maxPriorityFeePerGas, type, nonce, chainId, authorizationList })

      return { fee: WalletAccountEvm._getMaxFee(parsedTx) }
    }

    return await super.quoteSendTransaction(tx)
  }

  /**
   * Transfers a token to another address.
   *
   * @param {EvmTransferOptions} options - The transfer's options, including any gas overrides to carry onto the transaction.
   * @returns {Promise<TransferResult>} The transfer's result.
   * @throws {ProviderRequiredError} If the wallet is not connected to a provider.
   * @throws {MaximumFeeExceededError} If the transfer's cost exceeds the maximum transfer fee option.
   * @throws {DisposalError} If the account, or the externally supplied signer it uses, has been disposed.
   * @throws {ValueError} If the options mix gas override fields that the transaction's type doesn't support.
   * @throws {Error} If the simulation of the transfer reverts, as an ethers error with code `CALL_EXCEPTION`.
   */
  async transfer (options) {
    this._guardDisposed()

    if (!this._provider) {
      throw new ProviderRequiredError('The wallet must be connected to a provider to transfer tokens.')
    }

    const tx = await WalletAccountEvm._getTransferTransaction(options)

    return await this._sendPopulated(tx, this._config.transferMaxFee, 'Exceeded maximum fee cost for transfer operation.')
  }

  /**
   * Approves a specific amount of tokens to a spender.
   *
   * @param {EvmApproveOptions} options - The approve options, including any gas overrides to carry onto the transaction.
   * @returns {Promise<TransactionResult>} The transaction's result.
   * @throws {ProviderRequiredError} If the wallet is not connected to a provider.
   * @throws {ValueError} If trying to approve usdts on ethereum with allowance not equal to zero (due to the usdt allowance reset requirement).
   * @throws {DisposalError} If the account, or the externally supplied signer it uses, has been disposed.
   */
  async approve (options) {
    this._guardDisposed()

    if (!this._provider) {
      throw new ProviderRequiredError('The wallet must be connected to a provider to approve funds.')
    }

    const { token, spender, amount } = options
    const { chainId } = await this._provider.getNetwork()

    if (chainId === 1n && token.toLowerCase() === USDT_MAINNET_ADDRESS.toLowerCase()) {
      const currentAllowance = await this.getAllowance(token, spender)
      if (currentAllowance > 0n && BigInt(amount) > 0n) {
        throw new ValueError(
          'USDT requires the current allowance to be reset to 0 before setting a new non-zero value. Please send an "approve" transaction with an amount of 0 first.'
        )
      }
    }

    const abi = ['function approve(address spender, uint256 amount) returns (bool)']
    const contract = new Contract(token, abi, this._provider)

    const tx = {
      to: token,
      value: 0,
      data: contract.interface.encodeFunctionData('approve', [spender, amount]),
      ...WalletAccountReadOnlyEvm._getGasOverrides(options)
    }

    return await this.sendTransaction(tx)
  }

  /**
   * Returns a read-only copy of the account.
   *
   * @returns {Promise<WalletAccountReadOnlyEvm>} The read-only account.
   */
  async toReadOnlyAccount () {
    if (!this._evmReadOnlyAccount) {
      this._evmReadOnlyAccount = new WalletAccountReadOnlyEvm(await this.getAddress(), this._config)
    }

    return this._evmReadOnlyAccount
  }

  /**
   * Signs an ERC-7702 authorization tuple.
   *
   * The chainId is taken from the request, else the wallet config, else the provider; the nonce from the request,
   * else the account's pending nonce from the provider.
   *
   * A chainId of 0 makes the authorization valid on every chain, so it is only signed when given explicitly, never
   * when reported by the provider or set on the wallet config.
   *
   * @see https://eips.ethereum.org/EIPS/eip-7702
   * @param {AuthorizationRequest} auth - The authorization request.
   * @returns {Promise<Authorization>} The signed authorization.
   * @throws {DisposalError} If the account, or the externally supplied signer it uses, has been disposed.
   * @throws {ProviderRequiredError} If the wallet is not connected to a provider and a value must come from it: the nonce, or the chainId when none is configured.
   * @throws {AssertionError} If no chainId is provided or configured and the provider reports a chain id of 0.
   */
  async signAuthorization (auth) {
    this._guardDisposed()

    const populated = { ...auth }

    if (populated.chainId == null && this._config.chainId) {
      populated.chainId = this._config.chainId
    }

    if (populated.chainId == null || populated.nonce == null) {
      if (!this._provider) {
        throw new ProviderRequiredError('The wallet must be connected to a provider to populate the authorization chainId and nonce. Provide them explicitly to sign offline.')
      }
      if (populated.chainId == null) {
        const { chainId } = await this._provider.getNetwork()
        if (chainId === 0n) {
          throw new AssertionError('The provider reported chain id 0, which would make the authorization valid on every chain.')
        }
        populated.chainId = chainId
      }
      if (populated.nonce == null) {
        const address = await this.getAddress()
        populated.nonce = await this._getPendingNonce(address)
      }
    }
    return await this._signer.signAuthorization(populated)
  }

  /**
   * Delegates this EOA to a smart contract via an ERC-7702 type 4 transaction.
   *
   * The transaction is sent to the EOA itself with zero value, no data and a fixed gas limit, without being simulated.
   * When the delegate contract lacks a `receive`/`fallback` function, the transaction reverts on-chain but the delegation
   * still takes effect.
   *
   * The chain id is taken from the wallet config, else the provider. When the config also passes a pre-built provider,
   * the configured chain id is checked against that provider's network before anything is signed.
   *
   * The fee is checked against the transaction max. fee option before anything is signed, and the transaction is sent
   * with the gas price that was checked.
   *
   * If a transaction from the account is still pending, the delegation is sent after it. Nodes that allow a delegated
   * account only one in-flight transaction reject a revocation or re-delegation until that transaction is mined.
   *
   * @param {string} delegateAddress - The address of the contract to delegate to.
   * @returns {Promise<TransactionResult>} The transaction result.
   * @throws {ProviderRequiredError} If the wallet is not connected to a provider.
   * @throws {DisposalError} If the account, or the externally supplied signer it uses, has been disposed.
   * @throws {MaximumFeeExceededError} If the transaction's cost exceeds the maximum transaction fee option.
   * @throws {AssertionError} If the provider is on a different chain than the configured one.
   * @throws {AssertionError} If no chain id is configured and the provider reports a chain id of 0.
   */
  async delegate (delegateAddress) {
    this._guardDisposed()

    if (!this._provider) {
      throw new ProviderRequiredError('The wallet must be connected to a provider to delegate.')
    }

    const address = await this.getAddress()
    const chainId = this._config.chainId || undefined

    if (chainId !== undefined) {
      const network = await this._provider.getNetwork()

      if (network.chainId !== BigInt(chainId)) {
        throw new AssertionError(`The provider is on chain ${network.chainId}, not on chain ${chainId}.`)
      }
    }

    // Ethers leaves the eip-1559 fees null when the base fee is 0, as on bnb smart chain.
    const feeData = await this._provider.getFeeData()
    const maxFeePerGas = feeData.maxFeePerGas ?? feeData.gasPrice
    const maxPriorityFeePerGas = feeData.maxPriorityFeePerGas ?? feeData.gasPrice
    const fee = WalletAccountEvm._getMaxFee({ gasLimit: DELEGATION_TX_GAS_LIMIT, maxFeePerGas })

    this._assertMaxFee(fee, this._config.transactionMaxFee, 'Exceeded maximum fee cost for transaction operation.')

    const nonce = await this._getPendingNonce(address)

    const auth = await this.signAuthorization({
      address: delegateAddress,
      nonce: nonce + 1
    })

    // Not sent through sendTransaction, which would share the signed authorization with the node to estimate the gas,
    // and throw without sending the transaction if the estimation reverts.
    const signed = await this._signer.signTransaction({
      from: address,
      type: 4,
      chainId: auth.chainId,
      nonce,
      to: address,
      value: 0,
      gasLimit: DELEGATION_TX_GAS_LIMIT,
      maxFeePerGas,
      maxPriorityFeePerGas,
      authorizationList: [auth]
    })
    const hash = await this._provider.send('eth_sendRawTransaction', [signed])

    return { hash, fee }
  }

  /**
   * Revokes any active ERC-7702 delegation by delegating to the zero address.
   *
   * @returns {Promise<TransactionResult>} The transaction result.
   * @throws {ProviderRequiredError} If the wallet is not connected to a provider.
   * @throws {DisposalError} If the account, or the externally supplied signer it uses, has been disposed.
   * @throws {MaximumFeeExceededError} If the transaction's cost exceeds the maximum transaction fee option.
   * @throws {AssertionError} If the provider is on a different chain than the configured one.
   * @throws {AssertionError} If no chain id is configured and the provider reports a chain id of 0.
   */
  async revokeDelegation () {
    return await this.delegate(ZeroAddress)
  }

  /**
   * Disposes the wallet account. Also wipes the signer if the account owns it (i.e. for an
   * account created from a seed or private key, or when `shouldWipeSignerOnDisposal` was set in
   * the config); a caller-supplied signer is left untouched otherwise.
   */
  dispose () {
    if (this._disposed) return

    if (this._shouldWipeSignerOnDisposal) {
      this._signer.dispose()
    }

    this._disposed = true
  }

  /** @private */
  _guardDisposed () {
    if (this.disposed) {
      throw new DisposalError('The account has been disposed.')
    }
  }
}
