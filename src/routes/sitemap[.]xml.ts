import { createFileRoute } from '@tanstack/react-router'
import type {} from '@tanstack/react-start'
import { DRUG_GUIDES } from '@/lib/content/drug-guides'

const BASE_URL = 'https://muslly.com'

function escapeXml(value: string) {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;')
}

function unavailableSitemap() {
  return new Response('Sitemap temporarily unavailable', {
    status: 503,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'Retry-After': '300' },
  })
}

interface SitemapEntry {
  path: string
  changefreq?: 'daily' | 'weekly' | 'monthly' | 'yearly'
  priority?: string
  lastmod?: string
}

export const Route = createFileRoute('/sitemap.xml')({
  server: {
    handlers: {
      GET: async () => {
        const staticEntries: SitemapEntry[] = [
          { path: '/', changefreq: 'daily', priority: '1.0' },
          { path: '/women-care', changefreq: 'monthly', priority: '0.8' },
          { path: '/shop', changefreq: 'daily', priority: '0.9' },
          { path: '/about', changefreq: 'monthly', priority: '0.7' },
          { path: '/policies', changefreq: 'monthly', priority: '0.5' },
          { path: '/contact', changefreq: 'monthly', priority: '0.7' },
          { path: '/request', changefreq: 'monthly', priority: '0.8' },
          // Local SEO landing
          { path: '/delivery/aden', changefreq: 'monthly', priority: '0.9' },
          // Interactive medical tools
          { path: '/tools', changefreq: 'monthly', priority: '0.8' },
          { path: '/tools/pediatric-dose', changefreq: 'monthly', priority: '0.7' },
          { path: '/tools/interactions', changefreq: 'monthly', priority: '0.7' },
          { path: '/tools/symptoms', changefreq: 'monthly', priority: '0.7' },
          { path: '/tools/schedule', changefreq: 'monthly', priority: '0.7' },
          { path: '/tools/bmi', changefreq: 'monthly', priority: '0.7' },
          // Clinical drug guides
          { path: '/guides', changefreq: 'weekly', priority: '0.8' },
          ...DRUG_GUIDES.map((g) => ({
            path: `/guides/${g.slug}`,
            changefreq: 'monthly' as const,
            priority: '0.8',
          })),
        ]


        // Retrieve public approved products in stable ID order. A partial
        // source result must never be published as a complete sitemap.
        const entries: SitemapEntry[] = [...staticEntries]
        try {
          const { getPublicSupabase } = await import('@/lib/supabase-public.server')
          const supabase = getPublicSupabase()
          const pageSize = 500
          const maxProducts = 50_000 - entries.length
          let remaining: number | null = null
          let cursor: string | null = null
          for (let page = 0; page < 250; page++) {
            let query = supabase.from('catalog_products')
              .select('id, updated_at', { count: 'exact' })
              .eq('is_public', true)
              .eq('status', 'approved')
              .order('id', { ascending: true })
              .limit(pageSize)
            if (cursor !== null) query = query.gt('id', cursor)
            const { data, error, count } = await query
            if (error || !Array.isArray(data) || count === null || !Number.isSafeInteger(count) || count < 0) {
              throw new Error('SITEMAP_SOURCE_UNAVAILABLE')
            }
            if (remaining === null) {
              if (count > maxProducts) throw new Error('SITEMAP_INDEX_REQUIRED')
              remaining = count
            }
            if (count !== remaining || data.length > pageSize || data.length > remaining || (remaining > 0 && !data.length)) {
              throw new Error('SITEMAP_SOURCE_INCOMPLETE')
            }
            for (const row of data as Array<{ id: string; updated_at: string | null }>) {
              // The database UUID order is a stable cursor. Reject repeated or
              // invalid records rather than emitting duplicate/malformed URLs.
              if (typeof row.id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(row.id)
                || (cursor !== null && row.id <= cursor)) throw new Error('SITEMAP_CURSOR_INCONSISTENT')
              cursor = row.id
              const modified = typeof row.updated_at === 'string' ? new Date(row.updated_at) : null
              entries.push({
                path: `/product/${row.id}`,
                changefreq: 'weekly',
                priority: '0.6',
                lastmod: modified && Number.isFinite(modified.getTime()) ? modified.toISOString() : undefined,
              })
            }
            remaining -= data.length
            if (remaining === 0) break
          }
          if (remaining !== 0) throw new Error('SITEMAP_SOURCE_INCOMPLETE')
        } catch {
          return unavailableSitemap()
        }

        const urls = entries.map((e) =>
          [
            '  <url>',
            `    <loc>${escapeXml(BASE_URL + e.path)}</loc>`,
            e.lastmod ? `    <lastmod>${escapeXml(e.lastmod)}</lastmod>` : null,
            e.changefreq ? `    <changefreq>${e.changefreq}</changefreq>` : null,
            e.priority ? `    <priority>${e.priority}</priority>` : null,
            '  </url>',
          ]
            .filter(Boolean)
            .join('\n'),
        )

        const xml = [
          '<?xml version="1.0" encoding="UTF-8"?>',
          '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
          ...urls,
          '</urlset>',
        ].join('\n')

        // Sitemap protocol bounds. An index is required above these limits.
        if (entries.length > 50_000 || new TextEncoder().encode(xml).length > 52_428_800) return unavailableSitemap()
        return new Response(xml, {
          headers: {
            'Content-Type': 'application/xml; charset=utf-8',
            'Cache-Control': 'public, max-age=3600',
          },
        })
      },
    },
  },
})
