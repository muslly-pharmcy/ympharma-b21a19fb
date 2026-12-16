import { describe, it, expect, vi } from 'vitest'
import { isIllustrativeCatalogMedia, signCatalogMedia } from '../src/lib/catalog-media-policy'

const product = '52938281-b7ca-4881-8751-b6e13dbf7e9d'
const row = { product_id: product, storage_bucket: 'product-images', storage_path: product + '/photo.png', status: 'approved', kind: 'primary' }

describe('generated images are not product packshots', () => {
  it.each([
    {...row, metadata: { media_origin: 'ai_illustration' } },
    {...row, storage_path: product + '/ai-illustration-example.png' },
    {...row, metadata: { alt_text: 'تصور توضيحي مولّد بالذكاء الاصطناعي للمنتج' } },
  ])('blocks a marked illustration even if its old row status is approved', async(media) => {
    const from = vi.fn()
    expect(isIllustrativeCatalogMedia(media)).toBe(true)
    await expect(signCatalogMedia({ from }, product, media)).resolves.toBe(null)
    expect(from).not.toHaveBeenCalled()
  })

  it('allows the normal signed path for an approved verified packshot', async () => {
    const from = vi.fn().mockReturnValue({ createSignedUrl: vi.fn().mockResolvedValue({ data: { signedUrl: 'signed-reference' }, error: null }) })
    await expect(signCatalogMedia({ from }, product, row)).resolves.toBe('signed-reference')
  })
})
