import coldFlu from '@/assets/sections/cold-flu.webp'
import digestive from '@/assets/sections/digestive.webp'
import firstAid from '@/assets/sections/first-aid.webp'
import general from '@/assets/sections/general.webp'
import hygiene from '@/assets/sections/hygiene.webp'
import motherBaby from '@/assets/sections/mother-baby.webp'
import painFever from '@/assets/sections/pain-fever.webp'
import skinCare from '@/assets/sections/skin-care.webp'
import vitamins from '@/assets/sections/vitamins.webp'
import womensCare from '@/assets/sections/womens-care.webp'

/**
 * Illustrations of a store section, shown where a product has no approved
 * photo of its own. They picture what the section is about, never a pack.
 */
const SECTION_ART: Record<string, string> = {
  'cold-flu': coldFlu,
  digestive,
  'first-aid': firstAid,
  'skin-care': skinCare,
  vitamins,
  hygiene,
  'mother-baby': motherBaby,
  'pain-fever': painFever,
  'womens-care': womensCare,
}

export function sectionArt(slug?: string | null): string {
  return (slug && SECTION_ART[slug]) || general
}
