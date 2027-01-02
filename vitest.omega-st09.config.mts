import { defineConfig } from 'vitest/config'
import { resolve } from 'node:path'
export default defineConfig({resolve:{alias:{'@':resolve(process.cwd(),'src')}},esbuild:{jsx:'automatic'},test:{environment:'jsdom',include:['tests/public-interaction-exact.test.tsx','tests/public-clinical-tools-safety.test.tsx','tests/clinical-engine.test.ts','tests/clinical-availability.test.tsx','tests/clinical-rag-availability.test.ts','tests/product-read-availability.test.tsx','tests/public-sitemap-complete.test.ts','tests/public-prescription-handoff.test.tsx','tests/public-strength-search.test.ts']}})
