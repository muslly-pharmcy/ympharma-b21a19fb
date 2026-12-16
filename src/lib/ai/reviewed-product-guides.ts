import type { ReviewedGuide } from './product-guide-policy'

// Add a record only after a pharmacist verifies the actual product, label
// version, formulation, strength, manufacturer, available pack barcode,
// administration route and Arabic copy.
// Record a WHO or USP monograph as a separate compendial reference; it cannot replace the clinical label.
// A signed-off comparison with the locally supplied Yemen leaflet is required; store its internal evidence ID, not patient information.
// Do not populate this from model output, public metadata or product names.
export const REVIEWED_PRODUCT_GUIDES: readonly ReviewedGuide[] = []
