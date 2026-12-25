// Public storefront location only; never use it to infer ERP branch identity.
// Public map listing and Aden directories agree on the Rimi/Saber landmark.
// Source: https://yemennewsgate.net/makan/sidlih-al-masli-al-mosali-pharmacy-adn
// Place ID also matched the local-business lookup; coordinates from its map link.
// It is a published map pin, not a fresh device GPS measurement.
export const PHARMACY_LOCATION = {
  districtAr: 'المنصورة',
  streetAr: 'ريمي، أمام مستشفى صابر',
  addressAr: 'عدن — المنصورة، ريمي، أمام مستشفى صابر',
  addressEn: 'Rimi, opposite Saber Hospital, Al Mansoura, Aden, Yemen',
  latitude: 12.853739,
  longitude: 44.990346,
  placeId: 'ChIJv9FyVr0CHhYRqNuwWVJteY8',
} as const

const coordinates = `${PHARMACY_LOCATION.latitude},${PHARMACY_LOCATION.longitude}`
const pin = encodeURIComponent(coordinates)
export const PHARMACY_MAPS = {
  place: `https://www.google.com/maps/search/?api=1&query=${pin}&query_place_id=${PHARMACY_LOCATION.placeId}`,
  // Omitting origin lets the visitor's navigation app use their current location
  // with their own permission; this site never requests or stores GPS.
  directions: `https://www.google.com/maps/dir/?api=1&destination=${pin}&destination_place_id=${PHARMACY_LOCATION.placeId}`,
  embed: `https://www.google.com/maps?q=${pin}&output=embed`,
} as const

export const PHARMACY_GEO_SCHEMA = {
  '@type': 'GeoCoordinates',
  latitude: PHARMACY_LOCATION.latitude,
  longitude: PHARMACY_LOCATION.longitude,
} as const

export const PHARMACY_ADDRESS_SCHEMA = {
  '@type': 'PostalAddress',
  streetAddress: PHARMACY_LOCATION.streetAr,
  addressLocality: PHARMACY_LOCATION.districtAr,
  addressRegion: 'عدن',
  addressCountry: 'YE',
} as const

export const PHARMACY_ENTITY_ID = 'https://muslly.com/#organization'
