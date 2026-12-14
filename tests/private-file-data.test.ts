import { describe, expect, it } from 'vitest'
import { readPrivateFileDataUrl } from '@/lib/private-file-data.server'

const storageFor = (blob: Blob | null, error: { message: string } | null = null) => ({
  from: () => ({ download: async () => ({ data: blob, error }) }),
})

describe('authorized private file responses', () => {
  it('returns bytes only after the caller passed the surrounding authorization check', async () => {
    const result = await readPrivateFileDataUrl(storageFor(new Blob(['abc'], { type: 'image/png' })), 'bucket', 'path', ['image/png'])
    expect(result).toBe(`data:image/png;base64,${btoa('abc')}`)
  })

  it('rejects an unexpected MIME type', async () => {
    await expect(readPrivateFileDataUrl(storageFor(new Blob(['abc'], { type: 'text/html' })), 'bucket', 'path', ['image/png']))
      .rejects.toThrow('نوع الملف غير مسموح')
  })

  it('rejects files above six megabytes', async () => {
    const blob = new Blob([new Uint8Array(6 * 1024 * 1024 + 1)], { type: 'image/png' })
    await expect(readPrivateFileDataUrl(storageFor(blob), 'bucket', 'path', ['image/png'])).rejects.toThrow('حجم الملف غير مسموح')
  })
})
