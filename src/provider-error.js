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

import { ProviderError, ProviderErrorReason, WdkError } from '@tetherto/wdk-wallet'

/** @typedef {import('ethers').EthersError} EthersError */
/** @typedef {import('ethers').ServerError} ServerError */
/** @typedef {import('ethers').UnsupportedOperationError} UnsupportedOperationError */

/**
 * The error of a JSON-RPC response.
 *
 * @internal
 * @typedef {Object} RpcError
 * @property {number | string} [code] - The error's code. It's a string if a wallet provider failed with a transport error.
 * @property {string} [message] - The error's message.
 * @property {any} [data] - The error's data.
 */

// ProviderErrorReason has no value for rate limits yet.
const TOO_MANY_REQUESTS = 'TOO_MANY_REQUESTS'

const FETCH_ERROR_MESSAGES = [
  'fetch failed', // Node.js
  'Failed to fetch', // Chrome
  'NetworkError', // Firefox
  'Content-Length header of network response exceeds response Body.', // Firefox, if the connection drops halfway through a response
  'Decoding failed.', // Firefox, if the response can't be decompressed
  'Load failed', // Safari
  'The Internet connection appears to be offline.', // Safari 16
  'Network request failed', // React Native
  'Network request timed out' // React Native
]

// A code on one of these errors signals a bug or an invalid provider url, not a failed connection.
const BUG_ERROR_NAMES = ['TypeError', 'RangeError', 'URLError']

/**
 * Returns the JSON-RPC error that the node answered with, if the given ethers error wraps one.
 *
 * @param {EthersError} error - The ethers error.
 * @returns {RpcError | undefined} The JSON-RPC error, or undefined if the error doesn't wrap one.
 */
function getRpcError (error) {
  let rpcError

  if (error.code === 'UNKNOWN_ERROR') {
    rpcError = error.error
  }

  // The error that ethers throws if the node doesn't support the method.
  if (error.code === 'UNSUPPORTED_OPERATION') {
    rpcError = error.info?.error
  }

  // MetaMask wraps the node's error in the data of its own.
  return rpcError?.data?.code ? rpcError.data : rpcError
}

/**
 * Whether ethers failed to read the body of the node's response, because it's not valid JSON.
 *
 * @param {UnsupportedOperationError} error - The ethers error.
 * @returns {boolean} True if the response's body is invalid.
 */
function isInvalidBodyError (error) {
  return error.operation === 'bodyJson'
}

/**
 * Returns the provider error's reason for an http error response.
 *
 * @param {ServerError} error - The ethers error.
 * @returns {string} The reason that matches the response's http status.
 */
function getHttpErrorReason (error) {
  // When ethers stops retrying a 429, it throws a 599 that only mentions the original status in its text.
  const originalStatus = error.info?.responseStatus?.match(/^599 .*\((\d{3}) /)?.[1]
  const status = Number(originalStatus ?? error.response?.statusCode)

  switch (status) {
    case 401:
      return ProviderErrorReason.UNAUTHORIZED
    case 403:
      return ProviderErrorReason.FORBIDDEN
    case 408:
    case 504:
      return ProviderErrorReason.REQUEST_TIMEOUT
    case 429:
      return TOO_MANY_REQUESTS
    default:
      // Ethers sets no status if it can't read the response, which makes this comparison false.
      return status < 500
        ? ProviderErrorReason.NETWORK_ERROR
        : ProviderErrorReason.INTERNAL_SERVER_ERROR
  }
}

/**
 * Returns the code of an error thrown by the socket, TLS, http or fetch layer below ethers.
 *
 * @param {Error | RpcError} error - The error thrown below ethers, or the JSON-RPC error that a wallet provider reported it with.
 * @returns {string | undefined} The code, or undefined if the error has none.
 */
function getTransportErrorCode (error) {
  // Fetch sets the code on the cause. Bare sets it on the error of each address, if it can't connect to any of them.
  return [error, error.cause, error.errors?.[0]]
    .filter(source => !BUG_ERROR_NAMES.includes(source?.name))
    .map(source => source?.code)
    .find(code => typeof code === 'string')
}

/**
 * Returns the provider error's reason for an error thrown by the socket, TLS, http or fetch layer below ethers.
 *
 * @param {Error | RpcError} error - The error thrown below ethers, or the JSON-RPC error that a wallet provider reported it with.
 * @returns {string | null} The reason, or null if the error is not a transport failure.
 */
function getTransportErrorReason (error) {
  const code = getTransportErrorCode(error)
  const message = typeof error.message === 'string' ? error.message : ''
  const isFetchError = FETCH_ERROR_MESSAGES.some(fetchMessage => message.startsWith(fetchMessage))

  if (/TIMED?OUT$/.test(code) || error.name === 'TimeoutError' || (isFetchError && message.endsWith('timed out'))) {
    return ProviderErrorReason.REQUEST_TIMEOUT
  }

  if (code || error.name === 'AbortError' || isFetchError) {
    return ProviderErrorReason.NETWORK_ERROR
  }

  return null
}

/**
 * Returns the provider error's reason for a JSON-RPC error.
 *
 * @param {RpcError} error - The JSON-RPC error.
 * @returns {string} The reason that matches the error's code.
 */
function getRpcErrorReason (error) {
  switch (error.code) {
    case 4100:
      return ProviderErrorReason.UNAUTHORIZED
    case 4900:
    case 4901:
      return ProviderErrorReason.NETWORK_ERROR
    case 429:
    case -32005:
      return TOO_MANY_REQUESTS
    default:
      return getTransportErrorReason(error) ?? ProviderErrorReason.INTERNAL_SERVER_ERROR
  }
}

/**
 * Returns the provider error's reason for an error thrown by ethers.
 *
 * @param {EthersError} error - The ethers error.
 * @returns {string | null} The reason, or null if the error is not a provider failure.
 */
function getEthersErrorReason (error) {
  switch (error.code) {
    case 'TIMEOUT':
      return ProviderErrorReason.REQUEST_TIMEOUT
    case 'NETWORK_ERROR':
      return ProviderErrorReason.NETWORK_ERROR
    case 'SERVER_ERROR':
      return getHttpErrorReason(error)
    // The caller only passes valid arguments to ethers, so the invalid value is in the node's response.
    case 'INVALID_ARGUMENT':
    case 'NUMERIC_FAULT':
    case 'BUFFER_OVERRUN':
    case 'BAD_DATA':
      return ProviderErrorReason.INTERNAL_SERVER_ERROR
    case 'UNKNOWN_ERROR':
      return getRpcErrorReason(getRpcError(error))
    case 'UNSUPPORTED_OPERATION':
      return getRpcError(error) || isInvalidBodyError(error)
        ? ProviderErrorReason.INTERNAL_SERVER_ERROR
        : null
    default:
      return null
  }
}

/**
 * Converts an error that an ethers provider throws for a request with valid arguments into a provider error, with the original error as its cause.
 *
 * @internal
 * @param {Error} error - The original error.
 * @returns {ProviderError | null} The provider error, or null if the original error is not a provider failure.
 */
export function toProviderError (error) {
  if (error instanceof WdkError) {
    return null
  }

  // Only the errors created by ethers have a short message.
  const reason = error.shortMessage ? getEthersErrorReason(error) : getTransportErrorReason(error)

  if (!reason) {
    return null
  }

  // The node can answer with any value as the message.
  const rpcMessage = getRpcError(error)?.message
  const originalMessage = typeof rpcMessage === 'string' && rpcMessage ? rpcMessage : error.shortMessage || error.message

  // The message is empty if the connection fails for every address of a host.
  const message = originalMessage || `The connection failed with code '${getTransportErrorCode(error)}'.`

  return new ProviderError(message, { reason, cause: error })
}
