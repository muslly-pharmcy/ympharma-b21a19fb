import { expect, test, type Page } from '@playwright/test'

async function gotoReady(page: Page, path: string) {
  await page.goto(path)
  await expect(page.locator('html')).toHaveAttribute('data-hydrated', 'true')
}

test('unavailable or unrecognized clinical knowledge never produces a clean interaction result', async ({ page }) => {
  await gotoReady(page, '/tools/interactions')
  const input = page.getByRole('textbox', { name: 'اسم المادة الفعالة' })
  const add = page.getByRole('button', { name: 'إضافة', exact: true })
  for (const ingredient of ['synthetic-unknown-a', 'synthetic-unknown-b']) {
    await input.fill(ingredient)
    await expect(add).toBeEnabled()
    await add.click()
    await expect(input).toHaveValue('')
  }
  await page.getByRole('button', { name: 'فحص التداخلات', exact: true }).click()
  await expect(page.getByText('تعذّر التحقق من التداخلات أو التعرف على جميع المواد. لا تعتبر ذلك تأكيدًا للأمان؛ راجع الصيدلي.')).toBeVisible()
  await expect(page.getByText('لا توجد تداخلات موثّقة لدينا')).toHaveCount(0)
})

test('pediatric dose route does not calculate doses without verified product evidence', async ({ page }) => {
  await gotoReady(page, '/tools/pediatric-dose')
  await expect(page.getByText('حساب الجرعة غير متاح حاليًا')).toBeVisible()
  await expect(page.getByRole('button', { name: 'التالي', exact: true })).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'تواصل مع الصيدلية' })).toBeVisible()
})

test('medicine schedule uses only explicitly supplied prescription times without automatic intervals', async ({ page }) => {
  await gotoReady(page, '/tools/schedule')
  await page.getByLabel('اسم أو رمز الدواء').fill('synthetic reminder')
  await expect(page.getByRole('button', { name: 'أضف الموعد المؤكد' })).toBeDisabled()
  await page.getByLabel('الموعد المحدد في الوصفة').fill('09:25')
  await page.getByRole('button', { name: 'أضف الموعد المؤكد' }).click()
  await expect(page.getByText('09:25')).toBeVisible()
  await expect(page.getByText('synthetic reminder', { exact: false })).toHaveCount(1)
  await page.getByRole('button', { name: 'مسح كل المواعيد' }).click()
  await expect(page.getByText('09:25')).toHaveCount(0)
})

test('a public product card opens only its own guide and does not invent clinical content', async ({ page }) => {
  await gotoReady(page, '/shop?page=1')
  await page.getByRole('link', { name: 'دليل الصنف: منتج اختبار اصطناعي' }).click()
  await expect(page).toHaveURL(/\/product\/[^#]+#medication-guide$/)
  const guide = page.getByRole('region', { name: 'دليل الدواء لهذا الصنف' })
  await expect(guide).toBeVisible()
  await expect(guide.getByText(/لا يوجد دليل دوائي مراجع لهذه البطاقة|بيانات العبوة غير مكتملة/)).toBeVisible()
  await expect(guide.getByRole('button', { name: 'التداخلات الدوائية' })).toHaveCount(0)
  await expect(guide.getByRole('button', { name: 'الجرعة وطريقة الاستعمال' })).toHaveCount(0)
  await expect(guide.getByRole('link', { name: 'تواصل مع الصيدلي' })).toBeVisible()
  await expect(guide.getByRole('link', { name: 'نشرة الاستخدام' })).toHaveCount(0)
})
