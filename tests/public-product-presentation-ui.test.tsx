import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { ProductAiGuide } from '../src/components/store/ProductAiGuide'
import { ProductGuideLink } from '../src/components/store/ProductGuideLink'

vi.mock('@tanstack/react-router', () => ({ Link: ({children, 'aria-label': label}: {children: React.ReactNode; 'aria-label'?:string}) => <a aria-label={label}>{children}</a> }))
vi.mock('@tanstack/react-start', () => ({ useServerFn: () => () => Promise.resolve(null) }))
const cached = vi.hoisted(() => ({ data:null as unknown }))
vi.mock('@tanstack/react-query', () => ({ useQuery: () => ({ data:cached.data, isLoading:false, isError:false, isFetching:false,refetch:vi.fn() }) }))
vi.mock('@/lib/ai/gemini-product-descriptions.functions', ()=>({getProductAiGuide:vi.fn()}))

const unknownId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
function guide(productId:string, canMatch:boolean, showReviewNotice:boolean) {
  return renderToStaticMarkup(createElement(ProductAiGuide,{productId,canMatch,showReviewNotice}))
}
describe('public product information presentation',()=>{
  it('shows neutral product information for missing medication identity and no prescription upload invitation',()=>{
    const html=guide(unknownId,false,true)
    expect(html).toContain('معلومات الصنف')
    expect(html).toContain('لم تُتحقق بيانات العبوة')
    expect(html).not.toContain('دليل الدواء لهذا الصنف')
    expect(html).not.toContain('رفع الوصفة')
    expect(html).not.toContain('الجرعة وطريقة الاستعمال')
  })
  it('hides stale clinical topics when the public identity becomes incomplete',()=>{
    cached.data={summary:'synthetic stale'}
    try {
      const html=guide(unknownId,false,true)
      expect(html).not.toContain('الجرعة وطريقة الاستعمال')
      expect(html).not.toContain('synthetic stale')
    } finally {cached.data=null}
  })
  it('retains drug guide entry for a medicinal identity candidate, without promising reviewed data',()=>{
    expect(guide(unknownId,true,true)).toContain('دليل الدواء لهذا الصنف')
  })
  it('retains an exact known safety alert even without a matched pack',()=>{
    const html=guide('169389d9-766f-4ad0-874e-f0f72763fb33',false,true)
    expect(html).toContain('العبوة تحتاج تحققًا من الصيدلي')
    expect(html).toContain('تعميم هيئة الأدوية اليمنية')
  })
  it('labels an ordinary unverified product card link as information, not medical advice',()=>{
    const html=renderToStaticMarkup(createElement(ProductGuideLink,{productId:unknownId,name:'شامبو تجريبي'}))
    expect(html).toContain('معلومات الصنف')
    expect(html).not.toContain('دليل الصنف')
  })
})
