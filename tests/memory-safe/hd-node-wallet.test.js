import * as bip39 from 'bip39'

import { describe, expect, test } from '@jest/globals'

import { HDNodeWallet } from 'ethers'

import MemorySafeHDNodeWallet from '../../src/memory-safe/hd-node-wallet.js'

const VALID_SEED_PHRASE = 'cook voyage document eight skate token alien guide drink uncle term abuse'
const VALID_SEED = bip39.mnemonicToSeedSync(VALID_SEED_PHRASE)

const ACCOUNT_PATH = "m/44'/60'/0'/0/0"
const ZERO_KEY = Buffer.alloc(32)

// Wraps a real node so every child it derives, at any depth, is recorded in `created`.
// Nothing is mocked: the real node does the derivation, and the proxy only keeps references.
// The private key buffer is captured at creation, because dispose() zeroes it and then drops the reference.
function recordNodes (node, created) {
  return new Proxy(node, {
    get (target, property, receiver) {
      if (property === 'deriveChild') {
        return index => {
          const child = target.deriveChild(index)
          created.push(child.privateKeyBuffer)
          return recordNodes(child, created)
        }
      }

      const value = Reflect.get(target, property, target)

      // Run derivePath with the proxy as `this`, so its deriveChild calls are recorded.
      if (property === 'derivePath') {
        return path => value.call(receiver, path)
      }

      return typeof value === 'function' ? value.bind(target) : value
    }
  })
}

describe('MemorySafeHDNodeWallet', () => {
  describe('derivePath', () => {
    test('should derive the same key as ethers for an absolute path', () => {
      const root = MemorySafeHDNodeWallet.fromSeed(VALID_SEED)

      const leaf = root.derivePath(ACCOUNT_PATH)

      const expected = HDNodeWallet.fromSeed(VALID_SEED).derivePath(ACCOUNT_PATH).privateKey
      expect(Buffer.from(leaf.privateKeyBuffer).toString('hex')).toBe(expected.slice(2))
    })

    test('should derive the same key as ethers for a relative path', () => {
      const root = MemorySafeHDNodeWallet.fromSeed(VALID_SEED)

      const leaf = root.derivePath("44'/60'/0'/0/0")

      const expected = HDNodeWallet.fromSeed(VALID_SEED).derivePath(ACCOUNT_PATH).privateKey
      expect(Buffer.from(leaf.privateKeyBuffer).toString('hex')).toBe(expected.slice(2))
    })

    test('should zero the private key of every intermediate node', () => {
      const created = []
      const root = recordNodes(MemorySafeHDNodeWallet.fromSeed(VALID_SEED), created)

      const leaf = root.derivePath(ACCOUNT_PATH)

      expect(created).toHaveLength(5)
      for (const privateKey of created.slice(0, -1)) {
        expect(Buffer.from(privateKey)).toEqual(ZERO_KEY)
      }
      expect(created.at(-1)).toBe(leaf.privateKeyBuffer)
      expect(Buffer.from(leaf.privateKeyBuffer)).not.toEqual(ZERO_KEY)
    })

    test('should not dispose the given node', () => {
      const reference = MemorySafeHDNodeWallet.fromSeed(VALID_SEED)
      const root = MemorySafeHDNodeWallet.fromSeed(VALID_SEED)

      root.derivePath(ACCOUNT_PATH)

      expect(Buffer.from(root.privateKeyBuffer)).toEqual(Buffer.from(reference.privateKeyBuffer))
    })

    test('should return the given node for the master path', () => {
      const root = MemorySafeHDNodeWallet.fromSeed(VALID_SEED)

      expect(root.derivePath('m')).toBe(root)
      expect(Buffer.from(root.privateKeyBuffer)).not.toEqual(ZERO_KEY)
    })

    test('should zero the intermediate nodes when the path is invalid mid-walk', () => {
      const created = []
      const root = recordNodes(MemorySafeHDNodeWallet.fromSeed(VALID_SEED), created)

      expect(() => root.derivePath("44'/60'/x")).toThrow('invalid path component')

      expect(created).toHaveLength(2)
      for (const privateKey of created) {
        expect(Buffer.from(privateKey)).toEqual(ZERO_KEY)
      }
    })

    test('should record intermediate nodes that a non-wiping walk leaves intact', () => {
      const created = []
      let current = recordNodes(MemorySafeHDNodeWallet.fromSeed(VALID_SEED), created)

      for (const index of [0x80000000 + 44, 0x80000000 + 60, 0x80000000, 0, 0]) {
        current = current.deriveChild(index)
      }

      expect(created).toHaveLength(5)
      for (const privateKey of created.slice(0, -1)) {
        expect(Buffer.from(privateKey)).not.toEqual(ZERO_KEY)
      }
    })
  })
})
