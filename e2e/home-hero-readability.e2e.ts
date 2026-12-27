import { expect, test } from '@playwright/test'

test.describe('home hero typography and primary action contrast', () => {
  for (const mode of ['light', 'dark'] as const) {
    test(`Arabic hero keeps readable spacing and CTA contrast in ${mode} mode`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: mode })
      await page.goto('/')
      await page.evaluate(async (theme) => {
        document.documentElement.classList.toggle('dark', theme === 'dark')
        await document.fonts.ready
      }, mode)

      const title = page.getByRole('heading', { name: 'صحتك تبدأ من المصلي', exact: true })
      await expect(title).toBeVisible()
      const typography = await title.evaluate((h) => {
        const style = getComputedStyle(h)
        const tagline = h.nextElementSibling!
        const range = document.createRange()
        range.selectNodeContents(h)
        const lineRects = Array.from(range.getClientRects()).map((r) => ({ top: r.top, bottom: r.bottom }))
        range.selectNodeContents(tagline)
        const taglineTop = Math.min(...Array.from(range.getClientRects()).map((r) => r.top))
        return {
          lineHeight: parseFloat(style.lineHeight) / parseFloat(style.fontSize),
          font: style.fontFamily,
          fontLoaded: document.fonts.check('700 32px "IBM Plex Sans Arabic"', 'صحتك'),
          taglineGap: taglineTop - Math.max(...lineRects.map((r) => r.bottom)),
          titleWidth: h.getBoundingClientRect().width,
          parentWidth: h.parentElement!.getBoundingClientRect().width,
        }
      })
      expect(typography.font).toContain('IBM Plex Sans Arabic')
      expect(typography.fontLoaded).toBe(true)
      console.log('hero typography', mode, typography)
      expect.soft(typography.lineHeight).toBeGreaterThanOrEqual(1.35)
      expect.soft(typography.taglineGap).toBeGreaterThanOrEqual(4)
      expect(typography.titleWidth).toBeLessThanOrEqual(typography.parentWidth + 1)

      const action = page.getByRole('link', { name: 'تسوّق الآن', exact: true })
      await expect(action).toBeVisible()
      const contrast = await action.evaluate((el) => {
        function luminance(color: string) {
          const rgb = color.match(/[\d.]+/g)?.slice(0, 3).map(Number)
          if (!rgb || rgb.length !== 3) throw new Error(`Unexpected color: ${color}`)
          const [r, g, b] = rgb.map((v) => {
            const s = v / 255
            return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
          })
          return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
        }
        const style = getComputedStyle(el)
        const foreground = luminance(style.color)
        const background = luminance(style.backgroundColor)
        return (Math.max(foreground, background) + 0.05) / (Math.min(foreground, background) + 0.05)
      })
      console.log('primary action contrast', mode, contrast)
      expect.soft(contrast).toBeGreaterThanOrEqual(4.5)
      const primary = page.getByRole('link', { name: 'تصفّح الأصناف', exact: true })
      await expect(primary).toBeVisible()
      await expect(primary).toHaveCSS('animation-name', 'none')
      await expect(page.locator('.musally-hero-lockup img')).toBeVisible()
      await expect(page.locator('.musally-symbol-mark')).toBeVisible()
      await expect(page.locator('.musally-hero-motion canvas')).toHaveCount(0)
    })
  }
})
