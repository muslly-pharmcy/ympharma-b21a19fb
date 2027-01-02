import { defineConfig } from 'vitest/config'
import { resolve } from 'node:path'
export default defineConfig({resolve:{alias:{'@':resolve(process.cwd(),'src')}},esbuild:{jsx:'automatic'},test:{environment:'node',include:["tests/guide-reference-review.test.ts","tests/guest-inquiry-choice.test.ts","tests/guide-reference-review-priority.test.ts","tests/pharmacy-health-disclosure.test.ts"]}})
