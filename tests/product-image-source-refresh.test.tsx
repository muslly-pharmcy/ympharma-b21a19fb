// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { ProductImage } from '../src/components/store/ProductImage'

const before = 'https://example.test/product-photo?token=old'
const after = 'https://example.test/product-photo?token=new'
const alt = 'Synthetic product'
let host: HTMLDivElement
let root: Root

beforeEach(() => {
  ;(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
})
function render(src: string | null, approvedOnly = true) {
  act(() => root.render(<ProductImage product={{id:'synthetic',primary_image_url:src}} alt={alt} approvedOnly={approvedOnly} />))
}
function photo() { return host.querySelector<HTMLImageElement>('img[alt="Synthetic product"]') }
function fallback() { return host.querySelector('[data-testid="neutral-product-image"]') }
function dispatch(element: Element | null, event: 'load' | 'error') {
  expect(element).not.toBeNull()
  act(() => element!.dispatchEvent(new Event(event)))
}

describe('Product photo source refresh', () => {
  it('recovers from an expired/unavailable signed URL when the next approved URL arrives', () => {
    render(before)
    dispatch(photo(), 'error')
    expect(fallback()).not.toBeNull()
    render(after)
    expect(fallback()).toBeNull()
    expect(photo()?.getAttribute('src')).toBe(after)
    dispatch(photo(), 'load')
    expect(photo()?.className).toContain('opacity-100')
  })
  it('keeps a neutral illustration after a failure while only the product object changes', () => {
    render(before)
    dispatch(photo(), 'error')
    render(before)
    expect(fallback()).not.toBeNull()
    expect(photo()).toBeNull()
  })
  it('does not keep the loaded state from an old image while a new URL is loading', () => {
    render(before)
    dispatch(photo(), 'load')
    expect(photo()?.className).toContain('opacity-100')
    render(after)
    expect(photo()?.getAttribute('src')).toBe(after)
    expect(photo()?.className).toContain('opacity-0')
    dispatch(photo(), 'load')
    expect(photo()?.className).toContain('opacity-100')
  })
  it('retains neutral illustration when an approved photo is withdrawn; new approved photo can recover', () => {
    render(before)
    dispatch(photo(),'error')
    render(null)
    expect(fallback()).not.toBeNull()
    expect(photo()).toBeNull()
    render(after)
    expect(photo()?.getAttribute('src')).toBe(after)
  })
  it('recovers a non-approvedOnly image when its source changes without altering approvedOnly rules', () => {
    render(before,false)
    dispatch(photo(),'error')
    expect(photo()).toBeNull()
    render(after,false)
    expect(photo()?.getAttribute('src')).toBe(after)
  })
})
