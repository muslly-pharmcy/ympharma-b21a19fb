import {defineConfig,configDefaults} from 'vitest/config'
import {fileURLToPath} from 'node:url'
export default defineConfig({resolve:{alias:{'@':fileURLToPath(new URL('./src',import.meta.url))}},test:{environment:'node',exclude:[...configDefaults.exclude,'scripts/qa/isolated-diagnostics.test.mjs']}})
