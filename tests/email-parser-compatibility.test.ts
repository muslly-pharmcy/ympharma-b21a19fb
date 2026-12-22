import { createRequire } from 'node:module'
import React from 'react'
import { render } from '@react-email/render'
import { describe, expect, it } from 'vitest'

const require = createRequire(import.meta.url)
// Follow the real email converter's dependency resolution, not an unrelated
// hoisted installation of the same parser.
const emailRequire = createRequire(require.resolve('@react-email/render'))
const textRequire = createRequire(emailRequire.resolve('html-to-text'))
const parser = textRequire('htmlparser2')

describe('email parser dependency compatibility, synthetic inputs only', () => {
  it('does not repeat media from a nested RSS item in its parent and a second feed item', () => {
    const feed = parser.parseFeed(
      '<rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/"><channel><title>Fixture</title>' +
      '<item><title>Outer</title><media:content url="https://example.invalid/a"/>' +
      '<item><title>Inner</title><media:content url="https://example.invalid/b"/></item></item>' +
      '<item><title>Sibling</title></item></channel></rss>',
    )
    expect(feed.items.map((item: { title: string }) => item.title)).toEqual(['Outer', 'Sibling'])
    // Fixed upstream treats outermost items as entries; nested media remains
    // with the outermost item and must be emitted exactly once across entries.
    expect(feed.items.flatMap((item: { media: Array<{ url: string }> }) =>
      item.media.map(media => media.url))).toEqual(['https://example.invalid/a', 'https://example.invalid/b'])
  })
  it('retains independent selections and removes duplicate descendants', () => {
    const document = parser.parseDocument('<div><p>one<span>two</span></p></div><p>three</p>')
    const selected = parser.DomUtils.findAll((node: { name: string }) => ['div', 'p', 'span'].includes(node.name), document.children)
    const subset = parser.DomUtils.removeSubsets(selected)
    expect(subset.map((node: { name: string }) => node.name)).toEqual(['div', 'p'])
    expect(subset.map((node: unknown) => parser.DomUtils.textContent(node))).toEqual(['onetwo', 'three'])
  })
  it('renders bilingual transactional email with text, links, entities and list order unchanged', async () => {
    const element = React.createElement('html', { lang: 'ar', dir: 'rtl' },
      React.createElement('body', {},
        React.createElement('h1', {}, 'صيدلية المصلي'),
        React.createElement('p', {}, 'رقم الطلب: 2.5 & متابعة'),
        React.createElement('a', { href: 'https://example.invalid/order' }, 'متابعة'),
        React.createElement('ul', {}, React.createElement('li', {}, 'First'), React.createElement('li', {}, 'Second'))))
    const plain = await render(element, { plainText: true })
    expect(plain).toBe('صيدلية المصلي\n\nرقم الطلب: 2.5 & متابعة\n\nمتابعة https://example.invalid/order\n * First\n * Second')
    const html = await render(element)
    expect(html).toContain('صيدلية المصلي')
    expect(html).toContain('2.5 &amp; متابعة')
    expect(html).toContain('https://example.invalid/order')
  })
})
