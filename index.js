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

/** @typedef {import('ethers').TypedDataDomain} TypedDataDomain */
/** @typedef {import('ethers').TypedDataField} TypedDataField */
/** @typedef {import('ethers').AuthorizationRequest} AuthorizationRequest */
/** @typedef {import('ethers').Authorization} Authorization */
/** @typedef {import('ethers').AuthorizationLike} AuthorizationLike */
/** @typedef {import('ethers').TransactionReceipt} EvmTransactionReceipt */
/** @typedef {import('ethers').TransactionResponse} EvmTransactionResponse */
/** @typedef {import('ethers').TransactionRequest} EvmTransactionRequest */

/** @typedef {import('@tetherto/wdk-wallet').FeeRates} FeeRates */
/** @typedef {import('@tetherto/wdk-wallet').KeyPair} KeyPair */
/** @typedef {import('@tetherto/wdk-wallet').TransactionResult} TransactionResult */
/** @typedef {import('@tetherto/wdk-wallet').TransferResult} TransferResult */
/** @typedef {import('@tetherto/wdk-wallet').TransferOptions} TransferOptions */
/** @typedef {import('@tetherto/wdk-wallet').Finality} Finality */
/** @typedef {import('@tetherto/wdk-wallet').TransactionReceipt} TransactionReceipt */
/** @typedef {import('@tetherto/wdk-wallet').WaitForTransactionTarget} WaitForTransactionTarget */
/** @typedef {import('@tetherto/wdk-wallet').WaitForTransactionOptions} WaitForTransactionOptions */
/** @typedef {import('@tetherto/wdk-wallet').ProviderErrorOptions} ProviderErrorOptions */

/** @typedef {import('./src/wallet-account-read-only-evm.js').TypedData} TypedData */
/** @typedef {import('./src/wallet-account-read-only-evm.js').DelegationInfo} DelegationInfo */
/** @typedef {import('./src/wallet-account-read-only-evm.js').EvmTransaction} EvmTransaction */
/** @typedef {import('./src/wallet-account-read-only-evm.js').EvmGasOverrides} EvmGasOverrides */
/** @typedef {import('./src/wallet-account-read-only-evm.js').EvmTransferOptions} EvmTransferOptions */
/** @typedef {import('./src/wallet-account-read-only-evm.js').EvmWalletConfig} EvmWalletConfig */
/** @typedef {import('./src/wallet-account-read-only-evm.js').EvmTransactionDetails} EvmTransactionDetails */

/** @typedef {import('./src/wallet-account-evm.js').ApproveOptions} ApproveOptions */
/** @typedef {import('./src/wallet-account-evm.js').SignerOptions} SignerOptions */
/** @typedef {import('./src/wallet-account-evm.js').EvmApproveOptions} EvmApproveOptions */

export { default } from './src/wallet-manager-evm.js'

export { default as WalletAccountReadOnlyEvm } from './src/wallet-account-read-only-evm.js'

export { default as WalletAccountEvm } from './src/wallet-account-evm.js'

export {
  AssertionError,
  DisposalError,
  InvalidSignerError,
  MaximumFeeExceededError,
  NoSuchElementError,
  ProviderError,
  ProviderErrorReason,
  ProviderRequiredError,
  TimeoutError,
  UnsupportedOperationError,
  ValueError,
  WdkError
} from '@tetherto/wdk-wallet'

export { ISigner } from '@tetherto/wdk-wallet'
