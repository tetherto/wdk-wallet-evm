/**
 * @interface
 * @extends {IWalletAccountReadOnlyEvm}
 * @extends {IWalletAccount<TSignedTransaction>}
 * @template [TSignedTransaction=unknown]
 */
export interface IWalletAccountEvm<TSignedTransaction = unknown> extends IWalletAccountReadOnlyEvm, IWalletAccount<TSignedTransaction>  {
    /**
     * The type of blockchain the account interacts with (e.g., 'evm', 'bitcoin', 'solana').
     *
     * @type {'evm'}
     */
    get blockchainType(): "evm";
    /**
     * Returns true if the account also includes signing operations.
     *
     * @returns {this is IWalletAccountEvm} True if the account also includes signing operations.
     */
    isFullAccount(): this is IWalletAccountEvm;
    /**
     * Signs typed data according to EIP-712.
     *
     * @param {TypedData} typedData - The typed data to sign.
     * @returns {Promise<string>} The typed data signature.
     * @throws {DisposalError} If the account has been disposed.
     */
    signTypedData(typedData: TypedData): Promise<string>;
    /**
     * Signs a transaction.
     *
     * @param {EvmTransaction} tx - The transaction to sign.
     * @returns {Promise<TSignedTransaction>} The signed transaction.
     * @throws {ValueError} If the transaction is not valid.
     * @throws {DisposalError} If the account has been disposed.
     */
    signTransaction(tx: EvmTransaction): Promise<TSignedTransaction>;
    /**
     * Sends a transaction.
     *
     * @param {EvmTransaction | TSignedTransaction} tx - The transaction.
     * @returns {Promise<TransactionResult>} The transaction's result.
     * @throws {ValueError} If the transaction is not valid.
     * @throws {ProviderRequiredError} If the method requires a provider.
     * @throws {ProviderError} If the provider fails to perform the transaction.
     * @throws {TransactionError} If the transaction fails with an error.
     * @throws {MaximumFeeExceededError} If the costs of the transaction exceeds the transaction max. fee option.
     * @throws {DisposalError} If the account has been disposed.
     */
    sendTransaction(tx: EvmTransaction | TSignedTransaction): Promise<TransactionResult>;
    /**
     * Quotes the costs of a send transaction operation.
     *
     * @param {EvmTransaction | TSignedTransaction} tx - The transaction.
     * @returns {Promise<Omit<TransactionResult, 'hash'>>} The transaction's quotes.
     * @throws {ValueError} If the transaction is not valid.
     * @throws {ProviderRequiredError} If the method requires a provider.
     * @throws {ProviderError} If the provider fails to estimate the costs of the transaction.
     * @throws {TransactionError} If the transaction fails with an error.
     */
    quoteSendTransaction(tx: EvmTransaction | TSignedTransaction): Promise<Omit<TransactionResult, "hash">>;
    /**
     * Quotes the costs of a transfer operation.
     *
     * @param {EvmTransferOptions} options - The transfer's options.
     * @returns {Promise<Omit<TransferResult, 'hash'>>} The transfer's quotes.
     * @throws {ValueError} If the transfer options are not valid.
     * @throws {InvalidTokenError} If the token is not a valid ERC 20 token's address.
     * @throws {ProviderRequiredError} If the method requires a provider.
     * @throws {ProviderError} If the provider fails to estimate the costs of the transfer.
     * @throws {TransferError} If the transfer fails with an error.
     */
    quoteTransfer(options: EvmTransferOptions): Promise<Omit<TransferResult, "hash">>;
    /**
     * Transfers a token to another address.
     *
     * @param {EvmTransferOptions} options - The transfer's options, including any gas overrides to carry onto the transaction.
     * @returns {Promise<TransferResult>} The transfer's result.
     * @throws {ValueError} If the transfer options are not valid.
     * @throws {InvalidTokenError} If the token is not a valid ERC 20 token's address.
     * @throws {ProviderRequiredError} If the method requires a provider.
     * @throws {ProviderError} If the provider fails to perform the transfer.
     * @throws {TransferError} If the transfer fails with an error.
     * @throws {MaximumFeeExceededError} If the costs of the transfer exceeds the transfer max. fee option.
     * @throws {DisposalError} If the account has been disposed.
     */
    transfer(options: EvmTransferOptions): Promise<TransferResult>;
    /**
     * Approves a specific amount of tokens to a spender.
     *
     * @param {EvmApproveOptions} options - The approve options, including any gas overrides to carry onto the transaction.
     * @returns {Promise<TransactionResult>} The transaction's result.
     * @throws {ValueError} If the approve options are not valid.
     * @throws {InvalidTokenError} If the token is not a valid ERC 20 token's address.
     * @throws {ProviderRequiredError} If the method requires a provider.
     * @throws {ProviderError} If the provider fails to perform the approval.
     * @throws {TransactionError} If the approval fails with an error.
     * @throws {DisposalError} If the account has been disposed.
     */
    approve(options: EvmApproveOptions): Promise<TransactionResult>;
    /**
     * Returns a transaction's receipt.
     *
     * @deprecated Use {@link getTransaction} instead, which returns a normalized, finality-based receipt. The native receipt fields remain available on each module's extended return type.
     * @param {string} hash - The transaction's hash.
     * @returns {Promise<EvmTransactionReceipt | null>} The receipt, or null if the transaction has not been included in a block yet.
     * @throws {ValueError} If the hash is not valid.
     * @throws {ProviderRequiredError} If the method requires a provider.
     * @throws {ProviderError} If the provider fails to fetch the transaction's receipt.
     */
    getTransactionReceipt(hash: string): Promise<EvmTransactionReceipt | null>;
    /**
     * Returns a normalized, finality-based receipt for a transaction.
     *
     * @param {string} hash - The transaction's identifier (hash / signature / lt:hash).
     * @returns {Promise<TransactionReceipt & EvmTransactionDetails>} The normalized receipt.
     * @throws {ValueError} If the hash is not a valid identifier.
     * @throws {NoSuchElementError} If no transaction has been found for the given hash.
     * @throws {ProviderRequiredError} If the method requires a provider.
     * @throws {ProviderError} If the provider fails to fetch the transaction.
     */
    getTransaction(hash: string): Promise<TransactionReceipt & EvmTransactionDetails>;
    /**
     * Blocks until a transaction reaches a terminal state (the requested finality target or `dropped`), or times out.
     *
     * @param {string} hash - The transaction's identifier.
     * @param {WaitForTransactionOptions} [options] - The wait options.
     * @returns {Promise<TransactionReceipt & EvmTransactionDetails>} The terminal receipt: the finality target reached (inspect `success` to tell success from revert), or `dropped`.
     * @throws {ValueError} If the hash is not a valid identifier.
     * @throws {ProviderRequiredError} If the method requires a provider.
     * @throws {ProviderError} If the provider fails to fetch the transaction.
     * @throws {TimeoutError} If the operation times out.
     */
    waitForTransaction(hash: string, options?: WaitForTransactionOptions): Promise<TransactionReceipt & EvmTransactionDetails>;
    /**
     * Returns a read-only copy of the account.
     *
     * @returns {Promise<IWalletAccountReadOnlyEvm>} The read-only account.
     */
    toReadOnlyAccount(): Promise<IWalletAccountReadOnlyEvm>;
}
/** @implements {IWalletAccountEvm<string>} */
export default class WalletAccountEvm extends WalletAccountReadOnlyEvm implements IWalletAccountEvm<string> {
    /**
     * Creates a new evm wallet account from a raw private key.
     *
     * @param {string | Uint8Array} privateKey - The raw private key (hex string with or without 0x, or 32 bytes).
     * @param {EvmWalletConfig} [config] - The configuration object.
     * @returns {WalletAccountEvm} The wallet account.
     */
    static fromPrivateKey(privateKey: string | Uint8Array, config?: EvmWalletConfig): WalletAccountEvm;
    /** @private */
    private static _getMaxFee;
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
    constructor(seed: string | Uint8Array, path: string, config?: EvmWalletConfig);
    /**
     * Creates a new evm wallet account from a BIP-39 seed at path m/44'/60'/0'/0/0.
     *
     * @overload
     * @param {string | Uint8Array} seed - A BIP-39 mnemonic seed phrase, or a raw BIP-32 master seed (16-64 bytes).
     * @param {EvmWalletConfig} [config] - The configuration object.
     * @throws {ValueError} If the given seed phrase is invalid.
     */
    constructor(seed: string | Uint8Array, config?: EvmWalletConfig);
    /**
     * Creates a new evm wallet account using a signer.
     *
     * @overload
     * @param {ISignerEvm} signer - A signer implementing the EVM signer interface.
     * @param {EvmWalletConfig & SignerOptions} [config] - The configuration object.
     */
    constructor(signer: ISignerEvm, config?: EvmWalletConfig & SignerOptions);
    /**
     * If true, disposes the signer on calls to the 'dispose' method.
     *
     * @protected
     * @type {boolean}
     */
    protected _shouldWipeSignerOnDisposal: boolean;
    /**
     * The wallet account configuration.
     *
     * @protected
     * @type {EvmWalletConfig & SignerOptions}
     */
    protected _config: EvmWalletConfig & SignerOptions;
    /** @private */
    private _signer;
    /** @private */
    private _disposed;
    /**
     * The account's configuration.
     *
     * @type {Readonly<EvmWalletConfig & SignerOptions>}
     */
    get config(): Readonly<EvmWalletConfig & SignerOptions>;
    /**
     * The derivation path of this account (see [BIP-44](https://github.com/bitcoin/bips/blob/master/bip-0044.mediawiki)),
     * or null if the account's signer is not bound to a BIP-44 position (e.g. private-key signers).
     *
     * @type {string | null}
     */
    get path(): string | null;
    /**
     * The account's key pair.
     *
     * The uint8 arrays are bound to the wallet account, so any external change will reflect to the internal representation. For this reason,
     * it's strongly recommended to treat the key pair as a read-only view of the keys. While it's still technically possible to alter their
     * content, client code should never do so.
     *
     * @type {KeyPair | null}
     */
    get keyPair(): KeyPair | null;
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
    get disposed(): boolean;
    /**
     * Returns true if the account also includes signing operations.
     *
     * @returns {this is WalletAccountEvm} True if the account also includes signing operations.
     */
    isFullAccount (): this is WalletAccountEvm;
    /**
     * Returns the account's address.
     *
     * @returns {Promise<string>} The account's address.
     */
    getAddress(): Promise<string>;
    /**
     * Signs a message.
     *
     * @param {string} message - The message to sign.
     * @returns {Promise<string>} The message's signature.
     * @throws {DisposalError} If the account, or the externally supplied signer it uses, has been disposed.
     */
    sign(message: string): Promise<string>;
    /**
     * Signs typed data according to EIP-712.
     *
     * @param {TypedData} typedData - The typed data to sign.
     * @returns {Promise<string>} The typed data signature.
     * @throws {DisposalError} If the account, or the externally supplied signer it uses, has been disposed.
     */
    signTypedData({ domain, types, message }: TypedData): Promise<string>;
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
    signTransaction(tx: EvmTransaction): Promise<string>;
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
    sendTransaction(tx: EvmTransaction | string): Promise<TransactionResult>;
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
    quoteSendTransaction(tx: EvmTransaction | string): Promise<Omit<TransactionResult, "hash">>;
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
    transfer(options: EvmTransferOptions): Promise<TransferResult>;
    /**
     * Approves a specific amount of tokens to a spender.
     *
     * @param {EvmApproveOptions} options - The approve options, including any gas overrides to carry onto the transaction.
     * @returns {Promise<TransactionResult>} The transaction's result.
     * @throws {ProviderRequiredError} If the wallet is not connected to a provider.
     * @throws {ValueError} If trying to approve usdts on ethereum with allowance not equal to zero (due to the usdt allowance reset requirement).
     * @throws {DisposalError} If the account, or the externally supplied signer it uses, has been disposed.
     */
    approve(options: EvmApproveOptions): Promise<TransactionResult>;
    /**
     * Returns a read-only copy of the account.
     *
     * @returns {Promise<WalletAccountReadOnlyEvm>} The read-only account.
     */
    toReadOnlyAccount(): Promise<WalletAccountReadOnlyEvm>;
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
    signAuthorization(auth: AuthorizationRequest): Promise<Authorization>;
    /**
     * Delegates this EOA to a smart contract via an ERC-7702 type 4 transaction.
     *
     * The transaction is sent to the EOA itself with zero value and no data.
     * A fixed gas limit is used because `eth_estimateGas` may revert when
     * the delegate contract lacks a `receive`/`fallback` function.
     *
     * The chain id is taken from the wallet config, else the provider. When the config also passes a pre-built provider,
     * the configured chain id is checked against that provider's network before anything is signed.
     *
     * If a transaction from the account is still pending, the delegation is sent after it. Nodes that allow a delegated
     * account only one in-flight transaction reject a revocation or re-delegation until that transaction is mined.
     *
     * @param {string} delegateAddress - The address of the contract to delegate to.
     * @returns {Promise<TransactionResult>} The transaction result.
     * @throws {ProviderRequiredError} If the wallet is not connected to a provider.
     * @throws {DisposalError} If the account, or the externally supplied signer it uses, has been disposed.
     * @throws {AssertionError} If the provider is on a different chain than the configured one.
     * @throws {AssertionError} If no chain id is configured and the provider reports a chain id of 0.
     */
    delegate(delegateAddress: string): Promise<TransactionResult>;
    /**
     * Revokes any active ERC-7702 delegation by delegating to the zero address.
     *
     * @returns {Promise<TransactionResult>} The transaction result.
     * @throws {ProviderRequiredError} If the wallet is not connected to a provider.
     * @throws {DisposalError} If the account, or the externally supplied signer it uses, has been disposed.
     * @throws {AssertionError} If the provider is on a different chain than the configured one.
     * @throws {AssertionError} If no chain id is configured and the provider reports a chain id of 0.
     */
    revokeDelegation(): Promise<TransactionResult>;
    /**
     * Disposes the wallet account. Also wipes the signer if the account owns it (i.e. for an
     * account created from a seed or private key, or when `shouldWipeSignerOnDisposal` was set in
     * the config); a caller-supplied signer is left untouched otherwise.
     */
    dispose(): void;
    /** @private */
    private _assertMaxFee;
    /** @private */
    private _getPendingNonce;
    /** @private */
    private _sendPopulated;
    /** @private */
    private _guardDisposed;
}
export type ISignerEvm = import("./signers/signer-evm.js").ISignerEvm;
export type HDNodeWallet = import("ethers").HDNodeWallet;
export type AuthorizationRequest = import("ethers").AuthorizationRequest;
export type Authorization = import("ethers").Authorization;
export type AuthorizationLike = import("ethers").AuthorizationLike;
export type IWalletAccount<TSignedTransaction> = import("@tetherto/wdk-wallet").IWalletAccount<TSignedTransaction>;
export type KeyPair = import("@tetherto/wdk-wallet").KeyPair;
export type TransactionResult = import("@tetherto/wdk-wallet").TransactionResult;
export type TransferResult = import("@tetherto/wdk-wallet").TransferResult;
export type TransactionReceipt = import("@tetherto/wdk-wallet").TransactionReceipt;
export type WaitForTransactionOptions = import("@tetherto/wdk-wallet").WaitForTransactionOptions;
export type IWalletAccountReadOnlyEvm = import("./wallet-account-read-only-evm.js").IWalletAccountReadOnlyEvm;
export type TypedData = import("./wallet-account-read-only-evm.js").TypedData;
export type EvmTransaction = import("./wallet-account-read-only-evm.js").EvmTransaction;
export type EvmTransferOptions = import("./wallet-account-read-only-evm.js").EvmTransferOptions;
export type EvmGasOverrides = import("./wallet-account-read-only-evm.js").EvmGasOverrides;
export type EvmWalletConfig = import("./wallet-account-read-only-evm.js").EvmWalletConfig;
export type EvmTransactionReceipt = import("./wallet-account-read-only-evm.js").EvmTransactionReceipt;
export type EvmTransactionDetails = import("./wallet-account-read-only-evm.js").EvmTransactionDetails;
export type ApproveOptions = {
    /**
     * - The address of the token to approve.
     */
    token: string;
    /**
     * - The spender's address.
     */
    spender: string;
    /**
     * - The amount of tokens to approve to the spender.
     */
    amount: number | bigint;
};
/**
 * The options of a token approval, extended with the optional gas overrides of an evm transaction.
 */
export type EvmApproveOptions = ApproveOptions & EvmGasOverrides;
export type SignerOptions = {
    /**
     * - If true, wipes the signer given at construction on calls to the 'dispose' method.
     */
    shouldWipeSignerOnDisposal?: boolean;
};
import WalletAccountReadOnlyEvm from './wallet-account-read-only-evm.js';
