// Catalog data is optional on the landing page: it must not hide the
// pharmacy contact or educational content when a data source is slow.
function optionalWithin<T, F>(load: () => Promise<T>, fallback: F, timeoutMs: number) {
  let timer: ReturnType<typeof setTimeout> | undefined
  const deadline = new Promise<F>((resolve) => {
    timer = setTimeout(() => resolve(fallback), timeoutMs)
  })
  const work = Promise.resolve().then(load).catch(() => fallback)
  return Promise.race([work, deadline]).finally(() => {
    if (timer !== undefined) clearTimeout(timer)
  })
}

export async function loadStorefrontCatalog<P, C, F>(
  products: () => Promise<P>,
  categories: () => Promise<C>,
  { timeoutMs = 1_500, unavailableProducts }: { timeoutMs?: number; unavailableProducts: F },
) {
  const [productResult, categoryResult] = await Promise.all([
    optionalWithin(products, unavailableProducts, timeoutMs),
    optionalWithin(categories, undefined, timeoutMs),
  ])
  return { products: productResult, categories: categoryResult }
}
