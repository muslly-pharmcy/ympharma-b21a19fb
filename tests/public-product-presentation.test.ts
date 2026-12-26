import { describe, expect, it } from 'vitest'
import { publicProductPresentation, allowsDirectProductInquiryCart } from '../src/lib/public-product-presentation'

const unknownProduct = {
  id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', requires_prescription:true,
  active_ingredients: [], manufacturer:null, dosage_form:null, strength:null,
}
const completeDrug = { ...unknownProduct, active_ingredients:['Synthetic ingredient'], strength:'10 mg', dosage_form:'tablet', manufacturer:'Synthetic manufacturer' }
describe('public product presentation without changing clinical classification', () => {
  it.each(['shampoo', 'hair-removal cream', 'hair serum'])('keeps unverified %s on neutral inquiry with no claimed drug identity', name => {
    const result = publicProductPresentation({...unknownProduct,name_ar:name})
    expect(result).toMatchObject({ reviewOnly:true, canMatch:false, medicalCandidate:false })
    expect(result.notice).toContain('قد يلزم تقديم وصفة بعد التحقق')
    expect(result.notice).not.toContain('يتطلب وصفة طبية')
  })
  it.each([null, undefined, 'true', 1])('ambiguous flag %s cannot admit a cart action', flag => {
    expect(allowsDirectProductInquiryCart(flag)).toBe(false)
    expect(publicProductPresentation({...completeDrug,requires_prescription:flag})).toMatchObject({reviewOnly:true})
  })
  it('retains the prescription guard for a complete medicinal candidate', () => {
    const result=publicProductPresentation(completeDrug)
    expect(result).toMatchObject({reviewOnly:true,canMatch:true,medicalCandidate:true})
    expect(result.notice).toContain('يتطلب مراجعة وصفة طبية')
    expect(allowsDirectProductInquiryCart(true)).toBe(false)
  })
  it('an explicit false retains existing inquiry eligibility without calling an ordinary product a drug', () => {
    expect(publicProductPresentation({...unknownProduct,requires_prescription:false})).toMatchObject({reviewOnly:false,canMatch:false,medicalCandidate:false,notice:null})
    expect(allowsDirectProductInquiryCart(false)).toBe(true)
  })
  it.each([[], [' '], [null], [{}], '   '])('rejects incomplete ingredient evidence %j', ingredients => {
    expect(publicProductPresentation({...completeDrug,active_ingredients:ingredients}).canMatch).toBe(false)
  })
  it('does not suppress an exact existing drug safety-review alert for incomplete identity', () => {
    expect(publicProductPresentation({...unknownProduct,id:'169389d9-766f-4ad0-874e-f0f72763fb33',requires_prescription:false})).toMatchObject({reviewOnly:true,canMatch:false,medicalCandidate:true})
    expect(allowsDirectProductInquiryCart(false,'169389d9-766f-4ad0-874e-f0f72763fb33')).toBe(false)
  })
})
