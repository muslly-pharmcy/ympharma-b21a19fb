import { build } from 'esbuild'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// Playwright's own TSX transform produces component-test descriptors, not
// server-renderable React elements. Use the existing locked bundler to compile
// the exact production component for both server and browser, in isolation.
export async function buildMarketingFixture(): Promise<{body:string; bundle:string}> {
  const shared = {
    bundle: true,
    write: false as const,
    jsx: 'automatic' as const,
    define: { 'process.env.NODE_ENV': '"production"' },
  }
  const server = await build({
    ...shared,
    stdin: {
      contents: `import React from 'react';
import {renderToString} from 'react-dom/server';
import {MarketingModule} from './src/modules/marketing/MarketingModule';
export const body = renderToString(React.createElement(MarketingModule));`,
      resolveDir: process.cwd(),
      loader: 'tsx',
    },
    platform: 'node',
    format: 'cjs',
  })
  const browser = await build({
    ...shared,
    stdin: {
      contents: `import React, {useEffect} from 'react';
import {hydrateRoot} from 'react-dom/client';
import {MarketingModule} from './src/modules/marketing/MarketingModule';
function Fixture() {
  useEffect(() => {document.documentElement.dataset.fixtureHydrated='true'}, []);
  return React.createElement(MarketingModule);
}
hydrateRoot(document.getElementById('root'), React.createElement(Fixture));`,
      resolveDir: process.cwd(),
      loader: 'tsx',
    },
    platform: 'browser',
    format: 'iife',
    minify: true,
  })
  const dir = mkdtempSync(join(tmpdir(), 'marketing-e2e-'))
  try {
    const serverFile = join(dir, 'fixture.cjs')
    writeFileSync(serverFile, server.outputFiles[0].text)
    const requireFixture = createRequire(join(process.cwd(), 'package.json'))
    const result: unknown = requireFixture(serverFile)
    if (!result || typeof result !== 'object' || !('body' in result) || typeof result.body !== 'string') {
      throw new Error('Expected a rendered marketing fixture')
    }
    return { body: result.body, bundle: browser.outputFiles[0].text }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}
