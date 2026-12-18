/** @interface */
export interface IWalletAccountReadOnlyEvm extends IWalletAccountReadOnly {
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
     * Verifies a typed data signature.
     *
     * @param {TypedData} typedData - The typed data to verify.
     * @param {string} signature - The signature to verify.
     * @returns {Promise<boolean>} True if the signature is valid.
     */
    verifyTypedData(typedData: TypedData, signature: string): Promise<boolean>;
    /**
     * Returns the current allowance for the given token and spender.
     *
     * @param {string} token - The token's address.
     * @param {string} spender - The spender's address.
     * @returns {Promise<bigint>} The allowance.
     * @throws {InvalidTokenError} If the token is not a valid ERC 20 token's address.
     * @throws {ProviderRequiredError} If the method requires a provider.
     * @throws {ProviderError} If the provider fails to fetch the allowance for the given token and spender.
     */
    getAllowance(token: string, spender: string): Promise<bigint>;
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
     * Quotes the costs of a send transaction operation.
     *
     * @param {EvmTransaction} tx - The transaction.
     * @returns {Promise<Omit<TransactionResult, 'hash'>>} The transaction's quotes.
     * @throws {ValueError} If the transaction is not valid.
     * @throws {ProviderRequiredError} If the method requires a provider.
     * @throws {ProviderError} If the provider fails to estimate the costs of the transaction.
     * @throws {TransactionError} If the transaction fails with an error.
     */
    quoteSendTransaction(tx: EvmTransaction): Promise<Omit<TransactionResult, "hash">>;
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
}
/** @implements {IWalletAccountReadOnlyEvm} */
export default class WalletAccountReadOnlyEvm extends WalletAccountReadOnly implements IWalletAccountReadOnlyEvm {
    /**
     * Whether a value is an EIP-1193 provider (e.g. a browser wallet).
     *
     * @protected
     * @param {string | Eip1193Provider | Provider} value - The value to inspect.
     * @returns {boolean} True if the value is an EIP-1193 provider.
     */
    protected static _isEip1193Provider(value: string | Eip1193Provider | Provider): boolean;
    /**
     * Builds an ethers provider from the wallet configuration. When `chainId` is set, the providers built here are
     * pinned to that chain and never ask the rpc for it:
     * - a url string -> a new `JsonRpcProvider`
     * - an already-built ethers provider (or failover wrapper) -> reused as-is, with its own network configuration
     * - anything else (EIP-1193 / browser wallet) -> wrapped in a `BrowserProvider`
     * - an array of the above -> a `FailoverProvider` across each entry
     *
     * @protected
     * @param {Omit<EvmWalletConfig, 'transferMaxFee' | 'transactionMaxFee'>} [config] - The configuration object.
     * @returns {Provider | undefined} The provider, or undefined if none is configured.
     */
    protected static _buildProvider(config?: Omit<EvmWalletConfig, "transferMaxFee" | "transactionMaxFee">): Provider | undefined;
    /**
     * Whether the given transaction is an EIP-4844 (type 3) blob transaction.
     *
     * @protected
     * @param {EvmTransaction | Transaction} tx - The transaction to inspect.
     * @returns {boolean} True if the transaction explicitly targets type 3, or carries any blob field.
     */
    protected static _isBlobTransaction(tx: EvmTransaction | Transaction): boolean;
    /**
     * Validates that a transaction does not mix fee fields its type doesn't support.
     *
     * @protected
     * @param {EvmTransaction} tx - The transaction to validate.
     * @throws {ValueError} If the transaction mixes fee fields that its type doesn't support, or if it is an EIP-4844 (type 3) blob transaction.
     */
    protected static _validateFeeFields(tx: EvmTransaction): void;
    /**
     * Extracts the gas and fee overrides set on transfer or approve options.
     *
     * @protected
     * @param {EvmGasOverrides} options - The options to read the overrides from.
     * @returns {EvmGasOverrides} Only the gas and fee fields that are set on the options.
     */
    protected static _getGasOverrides(options: EvmGasOverrides): EvmGasOverrides;
    /**
     * Returns an evm transaction to execute the given token transfer.
     *
     * @protected
     * @param {EvmTransferOptions} options - The transfer's options, including any gas overrides and ERC-7702 authorizations to carry onto the transaction.
     * @returns {Promise<EvmTransaction>} The ERC-20 transfer call as an evm transaction, with the options' gas overrides and authorizations applied.
     */
    protected static _getTransferTransaction(options: EvmTransferOptions): Promise<EvmTransaction>;
    /**
     * Creates a new evm read-only wallet account.
     *
     * @param {string} address - The account's address.
     * @param {Omit<EvmWalletConfig, 'transferMaxFee' | 'transactionMaxFee'>} [config] - The configuration object.
     */
    constructor(address: string, config?: Omit<EvmWalletConfig, "transferMaxFee" | "transactionMaxFee">);
    /**
     * The read-only wallet account configuration.
     *
     * @protected
     * @type {Omit<EvmWalletConfig, 'transferMaxFee' | 'transactionMaxFee'>}
     */
    protected _config: Omit<EvmWalletConfig, "transferMaxFee" | "transactionMaxFee">;
    /**
     * An ethers provider to interact with a node of the blockchain.
     *
     * @protected
     * @type {Provider | undefined}
     */
    protected _provider: Provider | undefined;
    /**
     * The account's address, or undefined if the account's signer doesn't expose its address
     * synchronously.
     *
     * @deprecated Use {@link getAddress} instead. This property will be removed in an upcoming
     * release: not all signers (e.g. hardware signers) can expose the address synchronously.
     * @type {string | undefined}
     */
    get address(): string | undefined;
    /**
     * The account's configuration.
     *
     * @type {Readonly<Omit<EvmWalletConfig, 'transferMaxFee' | 'transactionMaxFee'>>}
     */
    get config(): Readonly<Omit<EvmWalletConfig, "transferMaxFee" | "transactionMaxFee">>;
    /**
     * The type of blockchain the account interacts with (e.g., 'evm', 'bitcoin', 'solana').
     *
     * @type {'evm'}
     */
    get blockchainType(): "evm";
    /**
     * The provider the account uses to interact with the network. Undefined if the account isn't connected to any provider.
     *
     * @type {Provider | undefined}
     */
    get provider(): Provider | undefined;
    /**
     * Overrides the base default to allow for slower EVM inclusion and confirmation.
     *
     * @type {number}
     */
    get defaultWaitTimeout(): number;
    /**
     * Returns true if the account also includes signing operations.
     *
     * @returns {this is WalletAccountEvm} True if the account also includes signing operations.
     */
    isFullAccount(): this is WalletAccountEvm;
    /**
     * Returns the account's eth balance.
     *
     * @returns {Promise<bigint>} The eth balance (in weis).
     * @throws {ProviderRequiredError} If the wallet is not connected to a provider.
     */
    getBalance(): Promise<bigint>;
    /**
     * Returns the account balance for a specific token.
     *
     * @param {string} tokenAddress - The smart contract address of the token.
     * @returns {Promise<bigint>} The token balance (in base unit).
     * @throws {ProviderRequiredError} If the wallet is not connected to a provider.
     */
    getTokenBalance(tokenAddress: string): Promise<bigint>;
    /**
     * Returns the account balances for multiple tokens.
     *
     * @param {string[]} tokenAddresses - The smart contract addresses of the tokens.
     * @returns {Promise<Record<string, bigint>>} A mapping of token addresses to their balances (in base units).
     * @throws {ProviderRequiredError} If the wallet is not connected to a provider.
     */
    getTokenBalances(tokenAddresses: string[]): Promise<Record<string, bigint>>;
    /**
     * Quotes the costs of a send transaction operation.
     *
     * The transaction is always simulated through gas estimation, so one that would revert is rejected here instead of
     * reaching the signer. A `gasLimit` set on the transaction replaces the estimated gas in the quote, and a `maxFeePerGas`
     * (or `gasPrice`) set on it replaces the fee rate fetched from the provider, so the quote is the transaction's maximum
     * cost as it will be sent.
     *
     * @param {EvmTransaction} tx - The transaction.
     * @returns {Promise<Omit<TransactionResult, 'hash'>>} The transaction's quotes.
     * @throws {ProviderRequiredError} If the wallet is not connected to a provider.
     * @throws {ValueError} If the transaction mixes fee fields that its type doesn't support, or if it is an EIP-4844 (type 3) blob transaction.
     * @throws {Error} If the simulation of the transaction reverts, as an ethers error with code `CALL_EXCEPTION`.
     */
    quoteSendTransaction(tx: EvmTransaction): Promise<Omit<TransactionResult, "hash">>;
    /**
     * Quotes the costs of a transfer operation.
     *
     * @param {EvmTransferOptions} options - The transfer's options, including any gas overrides to carry onto the transaction.
     * @returns {Promise<Omit<TransferResult, 'hash'>>} The transfer's quotes.
     * @throws {ProviderRequiredError} If the wallet is not connected to a provider.
     * @throws {ValueError} If the options mix gas override fields that the transaction's type doesn't support.
     * @throws {Error} If the simulation of the transfer reverts, as an ethers error with code `CALL_EXCEPTION`.
     */
    quoteTransfer(options: EvmTransferOptions): Promise<Omit<TransferResult, "hash">>;
    /**
     * Returns a transaction's receipt.
     *
     * @deprecated Use {@link getTransaction} instead, which returns a normalized, finality-based receipt. The raw ethers receipt remains available on its `receipt` property.
     * @param {string} hash - The transaction's hash.
     * @returns {Promise<EvmTransactionReceipt | null>} – The receipt, or null if the transaction has not been included in a block yet.
     * @throws {ProviderRequiredError} If the wallet is not connected to a provider.
     */
    getTransactionReceipt(hash: string): Promise<EvmTransactionReceipt | null>;
    /**
     * Returns a normalized, finality-based receipt for a transaction.
     *
     * @param {string} hash - The transaction's hash.
     * @returns {Promise<TransactionReceipt & EvmTransactionDetails>} The normalized receipt.
     * @throws {ProviderRequiredError} If the wallet is not connected to a provider.
     * @throws {ValueError} If the hash is not a valid transaction hash.
     * @throws {NoSuchElementError} If no transaction has been found for the given hash.
     */
    getTransaction(hash: string): Promise<TransactionReceipt & EvmTransactionDetails>;
    /**
     * Blocks until a transaction reaches a terminal state (the requested finality target or `dropped`), or times out.
     *
     * @param {string} hash - The transaction's hash.
     * @param {WaitForTransactionOptions} [options] - The wait options.
     * @returns {Promise<TransactionReceipt & EvmTransactionDetails>} The terminal receipt: the finality target reached (inspect `success` to tell success from revert), or `dropped`.
     * @throws {TimeoutError} If the target is not reached before the timeout.
     */
    waitForTransaction(hash: string, options?: WaitForTransactionOptions): Promise<TransactionReceipt & EvmTransactionDetails>;
    /**
     * Returns the current allowance for the given token and spender.
     * @param {string} token - The token's address.
     * @param {string} spender - The spender's address.
     * @returns {Promise<bigint>} The allowance.
     * @throws {ProviderRequiredError} If the wallet is not connected to a provider.
     */
    getAllowance(token: string, spender: string): Promise<bigint>;
    /**
     * Verifies a message's signature.
     *
     * @param {string} message - The original message.
     * @param {string} signature - The signature to verify.
     * @returns {Promise<boolean>} True if the signature is valid.
     */
    verify(message: string, signature: string): Promise<boolean>;
    /**
     * Verifies a typed data signature.
     *
     * @param {TypedData} typedData - The typed data to verify.
     * @param {string} signature - The signature to verify.
     * @returns {Promise<boolean>} True if the signature is valid.
     */
    verifyTypedData(typedData: TypedData, signature: string): Promise<boolean>;
    /**
     * Checks if this account has an active ERC-7702 delegation.
     *
     * @returns {Promise<DelegationInfo>} The delegation info.
     * @throws {ProviderRequiredError} If the wallet is not connected to a provider.
     */
    getDelegation(): Promise<DelegationInfo>;
    /**
     * Estimates the gas of a transaction by simulating it against the connected provider, using the authorization-list
     * aware estimation for ERC-7702 transactions.
     *
     * @protected
     * @param {EvmTransactionRequest} tx - The transaction to simulate, including its `from` address.
     * @returns {Promise<bigint>} The gas units the simulated transaction consumed.
     */
    protected _estimateGas(tx: EvmTransactionRequest): Promise<bigint>;
    /**
     * Returns whether a block is at or below the chain's `finalized` block. Chains that don't support the tag are treated as not finalized.
     *
     * @protected
     * @param {number} blockNumber - The block number to check.
     * @returns {Promise<boolean>} True if the block is finalized.
     */
    protected _isFinalized(blockNumber: number): Promise<boolean>;
    /**
     * Returns whether an unmined transaction has been replaced, i.e. its sender's mined nonce has already advanced past the transaction's nonce.
     *
     * @protected
     * @param {EvmTransactionResponse} transaction - The unmined transaction.
     * @returns {Promise<boolean>} True if the transaction's nonce slot is already taken.
     */
    protected _isReplaced(transaction: EvmTransactionResponse): Promise<boolean>;
    /** @private */
    private _estimateGasWithAuthList;
    /** @private */
    private _getFeeRate;
}
export type Provider = import("ethers").Provider;
export type Eip1193Provider = import("ethers").Eip1193Provider;
export type TypedDataDomain = import("ethers").TypedDataDomain;
export type TypedDataField = import("ethers").TypedDataField;
export type AuthorizationLike = import("ethers").AuthorizationLike;
export type EvmTransactionReceipt = import("ethers").TransactionReceipt;
export type EvmTransactionResponse = import("ethers").TransactionResponse;
export type EvmTransactionRequest = import("ethers").TransactionRequest;
export type Transaction = import("ethers").Transaction;
export type TransactionResult = import("@tetherto/wdk-wallet").TransactionResult;
export type TransferResult = import("@tetherto/wdk-wallet").TransferResult;
export type TransactionReceipt = import("@tetherto/wdk-wallet").TransactionReceipt;
export type WaitForTransactionOptions = import("@tetherto/wdk-wallet").WaitForTransactionOptions;
export type TransferOptions = import("@tetherto/wdk-wallet").TransferOptions;
export type IWalletAccountEvm = import("./wallet-account-evm.js").IWalletAccountEvm;
export type WalletAccountEvm = import("./wallet-account-evm.js").default;
/**
 * The EVM-specific fields added to a normalized transaction receipt.
 */
export type EvmTransactionDetails = {
    /**
     * - The number of confirmations (0 while pending or dropped).
     */
    confirmations: number;
    /**
     * - The native ethers receipt, or null while the transaction is pending or dropped.
     */
    receipt: EvmTransactionReceipt | null;
};
export type TypedData = {
    /**
     * - The domain separator.
     */
    domain: TypedDataDomain;
    /**
     * - The type definitions.
     */
    types: Record<string, TypedDataField[]>;
    /**
     * - The message data.
     */
    message: Record<string, unknown>;
};
export type DelegationInfo = {
    /**
     * - Whether the account has an active ERC-7702 delegation.
     */
    isDelegated: boolean;
    /**
     * - The address of the delegate contract, or null if not delegated.
     */
    delegateAddress: string | null;
};
export type EvmTransaction = {
    /**
     * - The transaction's recipient. Omit or pass null to deploy a contract.
     */
    to?: string | null;
    /**
     * - The amount of ethers to send to the recipient (in weis).
     */
    value: number | bigint;
    /**
     * - The transaction's data in hex format.
     */
    data?: string;
    /**
     * - The maximum amount of gas this transaction is permitted to use.
     */
    gasLimit?: number | bigint;
    /**
     * - The price (in wei) per unit of gas this transaction will pay.
     */
    gasPrice?: number | bigint;
    /**
     * - The maximum price (in wei) per unit of gas this transaction will pay for the combined [EIP-1559](https://eips.ethereum.org/EIPS/eip-1559) block's base fee and this transaction's priority fee.
     */
    maxFeePerGas?: number | bigint;
    /**
     * - The price (in wei) per unit of gas this transaction will allow in addition to the [EIP-1559](https://eips.ethereum.org/EIPS/eip-1559) block's base fee to bribe miners into giving this transaction priority. This is included in the maxFeePerGas, so this will not affect the total maximum cost set with maxFeePerGas.
     */
    maxPriorityFeePerGas?: number | bigint;
    /**
     * - The [EIP-2718](https://eips.ethereum.org/EIPS/eip-2718) transaction type: 0 for legacy, 1 for [EIP-2930](https://eips.ethereum.org/EIPS/eip-2930) access-list, 2 for [EIP-1559](https://eips.ethereum.org/EIPS/eip-1559), 4 for ERC-7702. Type 3 ([EIP-4844](https://eips.ethereum.org/EIPS/eip-4844) blob transactions) is not supported and is rejected. Omit to have the type inferred from the transaction's fields and the network's fee data.
     */
    type?: number;
    /**
     * - The transaction nonce.
     */
    nonce?: number;
    /**
     * - The chain ID of the network.
     */
    chainId?: number | bigint;
    /**
     * - An optional list of ERC-7702 signed authorizations for type 4 transactions.
     */
    authorizationList?: AuthorizationLike[];
};
/**
 * The gas and fee fields of an evm transaction that can be set on transfer and approve options.
 */
export type EvmGasOverrides = Pick<EvmTransaction, "gasLimit" | "gasPrice" | "maxFeePerGas" | "maxPriorityFeePerGas">;
/**
 * The options of a token transfer, extended with the optional gas overrides and ERC-7702 authorizations of an evm
 * transaction.
 */
export type EvmTransferOptions = TransferOptions & EvmGasOverrides & Pick<EvmTransaction, "authorizationList">;
export type EvmWalletConfig = {
    /**
     * - The url of the rpc provider, an already-built ethers provider (e.g. a `JsonRpcProvider` or a failover wrapper), or an instance of a class that implements eip-1193. It's also possible to provide an array of these instead. In such case, connection errors will cause the wallet to automatically fallback on the next provider in the list. An already-built provider is reused as-is, which lets a manager share a single provider across all the accounts it creates.
     */
    provider?: string | Provider | Eip1193Provider | Array<string | Provider | Eip1193Provider>;
    /**
     * - If set and if 'provider' is a list of urls or EIP 1193 providers, the number of additional retry attempts after the initial call fails. Total attempts = `1 + retries`. For example, `retries: 3` with 4 providers will try each provider once before throwing. If `retries` exceeds the number of providers, the failover will loop back and retry already-failed providers in round-robin order. Default: 3.
     */
    retries?: number;
    /**
     * - The chain ID of the network. When provided, skips automatic chain ID detection from the provider, except for an already-built provider passed in `provider`, which is reused with its own network configuration.
     */
    chainId?: number;
    /**
     * - The maximum fee amount for transfer operations.
     */
    transferMaxFee?: number | bigint;
    /**
     * - The maximum fee amount for sendTransaction and signTransaction operations.
     */
    transactionMaxFee?: number | bigint;
};
import { WalletAccountReadOnly, IWalletAccountReadOnly } from '@tetherto/wdk-wallet';
