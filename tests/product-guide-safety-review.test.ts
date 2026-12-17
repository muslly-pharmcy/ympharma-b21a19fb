import { describe, expect, it } from 'vitest'
import { guideSafetyReview } from '@/lib/ai/product-guide-safety-review'

describe('safety notice only for recorded identity candidates', () => {
  it.each(['169389d9-766f-4ad0-874e-f0f72763fb33', '7f9f1918-8425-452c-a646-524fbe85c01d', '44aaa6ba-dc57-498c-a9f1-3da657fb40d7'])('flags %s without asserting a recall match', (id) => {
    const notice = guideSafetyReview(id)
    expect(notice?.noticeUrl).toBe('https://t.me/SBDYEMEN/3551')
    expect(notice?.message).toContain('لا تكفي بيانات هذه البطاقة')
  })
  it('does not generalize to other IDs', () => {
    expect(guideSafetyReview('c63978eb-0d07-431b-8181-140d55c2c817')).toBeNull()
  })
})
