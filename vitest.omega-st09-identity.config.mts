import { defineConfig } from 'vitest/config'
import { resolve } from 'node:path'
export default defineConfig({
  resolve: { alias: { '@': resolve(process.cwd(), 'src') } },
  esbuild: { jsx: 'automatic' },
  test: { environment: 'jsdom', include: ['tests/search-catalog-identity.test.tsx'] },
})
