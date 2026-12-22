import { createRequire } from 'node:module'
import { EventEmitter } from 'node:events'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const require = createRequire(import.meta.url)
const nativeRequire = createRequire(require.resolve('native-run/package.json'))
const plist = nativeRequire('plist')
const { UsbmuxdClient } = nativeRequire('./dist/ios/lib/client/usbmuxd.js')
const { UsbmuxProtocolReader } = nativeRequire('./dist/ios/lib/protocol/usbmux.js')
const { buildBinary } = plist
const fixture = {
  HostID: 'synthetic-no-device',
  RootCertificate: Buffer.from('synthetic cert bytes'),
  RootPrivateKey: Buffer.from('synthetic key bytes'),
}

function packet(value: unknown) {
  const body = Buffer.from(plist.build(value))
  const header = Buffer.alloc(16)
  header.writeUInt32LE(16 + body.length, 0)
  header.writeUInt32LE(1, 4)
  header.writeUInt32LE(8, 8)
  return Buffer.concat([header, body])
}

class FixtureSocket extends EventEmitter {
  writes = 0
  constructor(private readonly reply: Buffer) { super() }
  write() {
    if (++this.writes === 2) queueMicrotask(() => {
      this.emit('data', this.reply.subarray(0, 12))
      this.emit('data', this.reply.subarray(12))
    })
    return true
  }
}

describe('iOS plist 5 compatibility (synthetic USB responses, no device)', () => {
  it('preserves Buffer values inside XML protocol messages, including arrays', () => {
    const reader = new UsbmuxProtocolReader(() => {})
    const body = Buffer.from(plist.build({ Nested: [fixture.RootCertificate, { key: fixture.RootPrivateKey }] }))
    const result = reader.parseBody(body)
    expect(Buffer.isBuffer(result.Nested[0])).toBe(true)
    expect(result.Nested[0]).toEqual(fixture.RootCertificate)
    expect(result.Nested[1].key).toEqual(fixture.RootPrivateKey)
  })
  it('reads an XML pairing record and retains TLS certificate/key Buffer types', async () => {
    const response = packet({ PairRecordData: Buffer.from(plist.build(fixture)) })
    const client = new UsbmuxdClient(new FixtureSocket(response))
    const record = await client.readPairRecord('synthetic')
    expect(record).toEqual(fixture)
    expect(Buffer.isBuffer(record.RootCertificate)).toBe(true)
    expect(Buffer.isBuffer(record.RootPrivateKey)).toBe(true)
  })
  it('reads a binary pairing record inside the XML USB response', async () => {
    const response = packet({ PairRecordData: Buffer.from(buildBinary(fixture)) })
    const client = new UsbmuxdClient(new FixtureSocket(response))
    expect(await client.readPairRecord('synthetic')).toEqual(fixture)
  })
  it('does not accept malformed XML pairing data', async () => {
    const response = packet({ PairRecordData: Buffer.from('not a property list') })
    const client = new UsbmuxdClient(new FixtureSocket(response))
    await expect(client.readPairRecord('synthetic')).rejects.toThrow()
  })
  it('preserves the data in Info.plist when Capacitor adds debug and scene keys', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'musally-ios-plist-'))
    try {
      const capRequire = createRequire(require.resolve('@capacitor/cli/package.json'))
      const spm = capRequire('./dist/util/spm.js')
      const path = join(dir, 'Info.plist')
      writeFileSync(path, plist.build({ CFBundleIdentifier: 'fixture.example', FixtureData: fixture.RootCertificate }))
      const config = { ios: { nativeTargetDirAbs: dir } }
      await spm.addInfoPlistDebugIfNeeded(config)
      await spm.addSceneManifestIfNeeded(config)
      const result = plist.parse(readFileSync(path, 'utf8'))
      expect(result.CFBundleIdentifier).toBe('fixture.example')
      expect(result.CAPACITOR_DEBUG).toBe('$(CAPACITOR_DEBUG)')
      expect(spm.hasSceneManifest(config)).toBe(true)
      expect(Buffer.from(result.FixtureData)).toEqual(fixture.RootCertificate)
    } finally { rmSync(dir, { recursive: true, force: true }) }
  })
  it('preserves Xcode model version strings through simple-plist', () => {
    const simple = require('simple-plist')
    const value = { _XCCurrentVersionName: 'Fixture.xcdatamodel', IsValid: true }
    expect(simple.parse(simple.stringify(value))).toEqual(value)
  })
})
