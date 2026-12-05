import assert from 'node:assert/strict'
import Module from 'node:module'
import { test } from 'node:test'

test('blockchain verification shares only identical in-flight reads and fails closed', async context => {
  const keys = ['BLOCKCHAIN_RPC_URL', 'BLOCKCHAIN_CONTRACT_ADDRESS', 'BLOCKCHAIN_PRIVATE_KEY'] as const
  const originalEnv = keys.map(key => process.env[key])
  process.env.BLOCKCHAIN_RPC_URL = 'http://rpc.test'
  process.env.BLOCKCHAIN_CONTRACT_ADDRESS = 'test-contract'
  process.env.BLOCKCHAIN_PRIVATE_KEY = 'test-only'
  let providers = 0
  let reads = 0
  let networkChecks = 0
  let chainId = 11155111n
  let onChainHash = 'hash-a'
  let fail = false
  let gate = Promise.resolve()
  class FakeProvider {
    constructor() { providers++ }
    destroy() {}
    async getNetwork() { networkChecks++; return { chainId } }
  }
  class FakeContract {
    async getHash() {
      reads++
      await gate
      if (fail) throw new Error('RPC unavailable')
      return [onChainHash, 1700000000n]
    }
  }
  const moduleId = require.resolve('./blockchain')
  const replacements = [
    { id: require.resolve('ethers'), exports: { JsonRpcProvider: FakeProvider, Contract: FakeContract } },
    { id: require.resolve('./logger'), exports: { logger: { error() {}, warn() {}, info() {} } } },
  ]
  const originals = replacements.map(({ id }) => require.cache[id])
  replacements.forEach(({ id, exports }) => {
    const stub = new Module(id)
    stub.exports = exports
    stub.loaded = true
    require.cache[id] = stub
  })
  context.after(() => {
    replacements.forEach(({ id }, index) => {
      const original = originals[index]
      if (original) require.cache[id] = original
      else delete require.cache[id]
    })
    keys.forEach((key, index) => {
      if (originalEnv[index] === undefined) delete process.env[key]
      else process.env[key] = originalEnv[index]
    })
    delete require.cache[moduleId]
  })
  const { verifyExamHash } = await import('./blockchain')

  await context.test('twenty simultaneous identical checks use one RPC read', async () => {
    let release: () => void = () => {}
    gate = new Promise<void>(resolve => { release = resolve })
    const checks = Array.from({ length: 20 }, () => verifyExamHash('exam', 'hash-a', 'tx'))
    await new Promise(resolve => setImmediate(resolve))
    assert.equal(reads, 1)
    assert.equal(networkChecks, 1)
    release()
    assert((await Promise.all(checks)).every(result => result.isValid))
    gate = Promise.resolve()
  })
  await context.test('later requests read again and detect a changed on-chain hash', async () => {
    onChainHash = 'hash-b'
    assert.equal((await verifyExamHash('exam', 'hash-a', 'tx')).isValid, false)
    assert.equal(reads, 2)
    assert.equal(providers, 1)
    onChainHash = 'hash-a'
  })
  await context.test('different content, exam or transaction never shares results', async () => {
    const before = reads
    const results = await Promise.all([
      verifyExamHash('exam', 'hash-a', 'tx'),
      verifyExamHash('exam', 'hash-b', 'tx'),
      verifyExamHash('other', 'hash-a', 'tx'),
      verifyExamHash('exam', 'hash-a', 'other-tx'),
    ])
    assert.equal(reads - before, 4)
    assert.deepEqual(results.map(result => result.isValid), [true, false, true, true])
    assert.equal(results[3]?.txHash, 'other-tx')
  })
  await context.test('failed reads are not retained and a subsequent request can recover', async () => {
    fail = true
    const before = reads
    const failed = await Promise.all([
      verifyExamHash('exam', 'hash-a', 'tx'), verifyExamHash('exam', 'hash-a', 'tx'),
    ])
    assert(failed.every(result => !result.isValid && result.onChainHash === null))
    assert.equal(reads - before, 1)
    fail = false
    assert.equal((await verifyExamHash('exam', 'hash-a', 'tx')).isValid, true)
    assert.equal(reads - before, 2)
  })
  await context.test('a wrong chain is rejected before reading the contract', async () => {
    chainId = 1n
    const before = reads
    assert.equal((await verifyExamHash('exam', 'hash-a', 'tx')).isValid, false)
    assert.equal(reads, before)
  })
})
