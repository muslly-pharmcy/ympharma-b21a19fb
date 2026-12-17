// Offline staff screening only. Text markers are NOT clinical identification.
// No database calls, writes, approvals, or network access.
import { readFileSync } from 'node:fs'

const rules = [
  ['tablet', /\b(?:tablets?|tabs?|fct)\b|أقراص|اقراص|قرص/iu],
  ['capsule', /\b(?:capsules?|caps?)\b|كبسول/iu],
  ['injectable', /\b(?:injection|injectable|inj|ampoules?|amps?|vials?)\b|امبول|أمبول|فيال|حقن/iu],
  ['suppository', /\b(?:suppositor(?:y|ies)|supp)\b|تحاميل|لبوس/iu],
  ['cream', /\bcream\b|كريم/iu],
  ['ointment', /\bointment\b|مرهم/iu],
  ['drops', /\bdrops?\b|قطرات|قطرة/iu],
  ['syrup', /\bsyrup\b|شراب/iu],
]
const forms = (value) => rules.filter(([, re]) => re.test(value)).map(([key]) => key)
const snapshot = JSON.parse(readFileSync(new URL('../src/lib/ai/data/product-reference-aliases.json', import.meta.url), 'utf8'))
if (snapshot.mode !== 'discovery_only' || !Array.isArray(snapshot.rows)) throw new Error('Invalid discovery snapshot')
const ids = new Set()
const counts = { explicit_text_conflict: 0, same_text_marker: 0, unclear_text: 0 }
const queue = []
for (const row of snapshot.rows) {
  if (!Array.isArray(row) || row.length !== 4 || row.some((value) => typeof value !== 'string') || ids.has(row[0])) {
    throw new Error('Invalid or duplicate discovery row')
  }
  const [productId, catalogArabic, catalogEnglish, referenceTitle] = row
  ids.add(productId)
  const catalogMarkers = forms(catalogArabic + ' ' + catalogEnglish)
  const referenceMarkers = forms(referenceTitle)
  const category = catalogMarkers.length === 1 && referenceMarkers.length === 1
    ? catalogMarkers[0] === referenceMarkers[0] ? 'same_text_marker' : 'explicit_text_conflict'
    : 'unclear_text'
  counts[category]++
  queue.push({ productId, catalogArabic, catalogEnglish, referenceTitle, catalogMarkers, referenceMarkers, category, clinicalVerified: false, decision: 'hold_for_pharmacist' })
}
const order = { explicit_text_conflict: 0, unclear_text: 1, same_text_marker: 2 }
queue.sort((a, b) => order[a.category] - order[b.category] || a.productId.localeCompare(b.productId))
console.log(JSON.stringify({
  screened: snapshot.screened,
  candidates: queue.length,
  counts,
  clinicalVerified: 0,
  note: 'Text-only screening; even same markers do not establish equivalent strength, composition, route, pack or market eligibility.',
  ...(process.argv.includes('--rows') ? { queue } : {}),
}, null, 2))
