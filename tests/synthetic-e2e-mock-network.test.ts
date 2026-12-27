import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { expect, it } from 'vitest'

it('the CI mock server rejects an unrecognized fetch before native transport', () => {
  // Child's real transport is replaced before the mock server loads; a
  // regression from "error" to "bypass" can never contact any host here.
  const fixtureUrl = new URL('../scripts/e2e-mocks.mjs', import.meta.url).href
  const script = `
    import assert from 'node:assert/strict'
    let forwarded = 0
    globalThis.fetch = async () => {
      forwarded++
      throw new Error('SYNTHETIC_TRANSPORT_MUST_NOT_RUN')
    }
    await import(${JSON.stringify(fixtureUrl)})
    await assert.rejects(fetch('https://example.invalid/unhandled'))
    assert.equal(forwarded, 0)
  `
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
    cwd: fileURLToPath(new URL('..', import.meta.url)),
    timeout: 10_000,
    encoding: 'utf8',
  })
  expect(result.status, result.stderr).toBe(0)
})
