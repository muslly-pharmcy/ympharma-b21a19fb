import assert from 'node:assert/strict'
import { test } from 'vitest'
import { resolveReviewedGuide } from '../src/lib/ai/product-guide-policy'
import { agentSkill, proposeSkillRevision, proposalAfterConsecutiveFailures } from '../src/lib/ai/runtime/agent-skill-catalog'
const product={id:'fixture',is_public:true,status:'approved',requires_prescription:true,active_ingredients:'fixture ingredient',strength:'strength-a',dosage_form:'form-a',manufacturer:'maker-a',barcode:null}
const review={productId:'fixture',ingredient:'fixture ingredient',strength:'strength-a',form:'form-a',manufacturer:'maker-a',reviewedBy:'staff-fixture',reviewedOn:'2026-12-10',marketEvidence:{market:'YE' as const,localLeafletMatched:true as const,evidenceId:'fixture-local-leaflet'},sourceUrl:'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=fixture',summary:'ملخص مرجعي تجريبي',dosage:['وصف إرشادي تجريبي'],interactions:['تحذير تجريبي']}
test('legacy generated metadata and missing review do not produce guidance',()=>{const unsafe={...product,metadata:{ai_guide:{summary:'unsourced',dosage:['unsourced']}}};assert.equal(resolveReviewedGuide(unsafe,[]),null)})
test('exact reviewed product may expose labeled source and review date',()=>assert.equal(resolveReviewedGuide(product,[review])?.reviewedOn,'2026-12-10'))
test('different strength, form, ingredient, or product id fail closed',()=>{for(const k of ['id','strength','dosage_form','active_ingredients'])assert.equal(resolveReviewedGuide({...product,[k]:'other'},[review]),null)})
test('non-drug products and hidden drafts have no medication panel',()=>{assert.equal(resolveReviewedGuide({...product,active_ingredients:null},[review]),null);assert.equal(resolveReviewedGuide({...product,is_public:false},[review]),null)})
test('unknown source or missing reviewer fail closed',()=>{assert.equal(resolveReviewedGuide(product,[{...review,sourceUrl:'https://fake.example/label'}]),null);assert.equal(resolveReviewedGuide(product,[{...review,reviewedBy:''}]),null)})
test('agents get different scoped skills; unknown agents do not acquire a skill',()=>{assert.notEqual(agentSkill('inventory_analyst').id,agentSkill('pharmacy_assistant').id);assert.equal(agentSkill('unknown'),null)})
test('skill revisions are review-only and versioned, never new authority',()=>{const p=proposeSkillRevision('pharmacy_assistant','missing_source');assert.ok(p);assert.equal(p.status,'draft_review_required');assert.equal(p.canDeploy,false);assert.equal(p.addedCapabilities.length,0);assert.ok(p.tests.length>=2);assert.equal(proposeSkillRevision('pharmacy_assistant','shell_access'),null)})

test('two otherwise approved entries cannot silently select one',()=>assert.equal(resolveReviewedGuide(product,[review,{...review,reviewedBy:'other'}]),null))

test('repeated execution failure yields only a review draft', () => {
  assert.equal(proposalAfterConsecutiveFailures('inventory_analyst', 1), null)
  assert.equal(proposalAfterConsecutiveFailures('not-registered', 2), null)
  assert.equal(proposalAfterConsecutiveFailures('inventory_analyst', Infinity), null)
  const proposal = proposalAfterConsecutiveFailures('inventory_analyst', 2)
  assert.ok(proposal)
  assert.equal(proposal.canDeploy, false)
  assert.deepEqual(proposal.addedCapabilities, [])
})

test('pharmacopoeia is shown separately and never substitutes for the clinical label', () => {
  const reference = { standard: 'WHO_PH_INT' as const, edition: 'fixture', monograph: 'test monograph', url: 'https://digicollections.net/phint/en/fixture' }
  const ready = resolveReviewedGuide(product, [{ ...review, compendialReference: reference }])
  assert.equal(ready?.compendialReference?.standard, 'WHO_PH_INT')
  assert.equal(ready?.sourceUrl, review.sourceUrl)
  assert.equal(resolveReviewedGuide(product, [{ ...review, sourceUrl: reference.url, compendialReference: reference }]), null)
  const wrong = { ...reference, url: 'https://digicollections.net/unrelated/monograph' }
  assert.equal(resolveReviewedGuide(product, [{ ...review, compendialReference: wrong }])?.compendialReference, null)
})

test('foreign clinical reference requires checked local leaflet equivalence', () => {
  const sdiguide = { ...review, sourceUrl: 'https://sdi.sfda.gov.sa/Home/Result?drugId=fixture' }
  assert.equal(resolveReviewedGuide(product, [sdiguide])?.sourceUrl, sdiguide.sourceUrl)
  const withoutEvidence = { ...sdiguide, marketEvidence: { ...sdiguide.marketEvidence, evidenceId: '' } }
  assert.equal(resolveReviewedGuide(product, [withoutEvidence]), null)
  const registry = { ...review, sourceUrl: 'https://ysbda.com/registration/fixture' }
  assert.equal(resolveReviewedGuide(product, [registry]), null)
})


test('the active ingredient comes from the exact reviewed identity, never raw catalogue text alone', () => {
  assert.equal(resolveReviewedGuide(product, [review])?.activeIngredient, review.ingredient)
  assert.equal(resolveReviewedGuide(product, [])?.activeIngredient, undefined)
  assert.equal(resolveReviewedGuide({...product, active_ingredients:'wrong version'}, [review]), null)
})

test('different makers or unmatched pack barcodes never share clinical guidance', () => {
  const matchingPack = { ...product, barcode: '0123456789012' }
  const matchingReview = { ...review, barcode: '0123456789012' }
  assert.ok(resolveReviewedGuide(matchingPack, [matchingReview]))
  assert.ok(resolveReviewedGuide({ ...matchingPack, barcode: '٠١٢٣٤٥٦٧٨٩٠١٢' }, [matchingReview]))
  assert.equal(resolveReviewedGuide({ ...product, manufacturer: 'maker-b' }, [review]), null)
  assert.equal(resolveReviewedGuide(matchingPack, [review]), null)
  assert.equal(resolveReviewedGuide(product, [matchingReview]), null)
  assert.equal(resolveReviewedGuide({ ...product, barcode: 'unknown' }, [review]), null)
})

test('blank ingredient components cannot become a valid clinical identity', () => {
  for (const parts of [[' ', ''], ['fixture ingredient', ' '], ['fixture ingredient', 'fixture ingredient']]) {
    const forged = { ...review, ingredient: parts.map((part) => part.trim()).join(' | ') }
    assert.equal(resolveReviewedGuide({ ...product, active_ingredients: parts }, [forged]), null)
  }
})

test('impossible or future review dates do not authorize publication', () => {
  for (const reviewedOn of ['2026-02-30', '2026-13-01', '9999-12-31']) {
    assert.equal(resolveReviewedGuide(product, [{ ...review, reviewedOn }]), null)
  }
})

test('a drug information directory without a product identifier is not a label', () => {
  for (const sourceUrl of [
    'https://dailymed.nlm.nih.gov/dailymed/',
    'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm',
    'https://sdi.sfda.gov.sa/Home/Result',
    'https://www.sfda.gov.sa/en/details_data',
  ]) {
    assert.equal(resolveReviewedGuide(product, [{ ...review, sourceUrl }]), null)
  }
})
