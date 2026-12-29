// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { CategoryGrid } from '@/components/store/CategoryGrid'

const categories = [{ id: 'a', label: 'قسم أول' }, { id: 'b', label: 'قسم ثان' }]
afterEach(cleanup)

describe('category rail accessibility (synthetic categories)', () => {
  it('names each region from its own unique heading', () => {
    render(<><CategoryGrid categories={categories} onSelect={vi.fn()} /><CategoryGrid categories={categories} onSelect={vi.fn()} /></>)
    const rails = screen.getAllByRole('region', { name: 'تصفّح الأقسام' })
    expect(rails).toHaveLength(2)
    const ids = rails.map(rail => rail.getAttribute('aria-labelledby'))
    expect(new Set(ids).size).toBe(2)
    for (const [i, rail] of rails.entries()) expect(within(rail).getByRole('heading').id).toBe(ids[i])
  })
  it('does not intentionally hide horizontal overflow affordance', () => {
    const { container } = render(<CategoryGrid categories={categories} onSelect={vi.fn()} />)
    const rail = container.querySelector('.overflow-x-auto')!
    expect(rail.classList.contains('[scrollbar-width:thin]')).toBe(true)
    expect(rail.classList.contains('[scrollbar-width:none]')).toBe(false)
    expect(rail.classList.contains('[&::-webkit-scrollbar]:hidden')).toBe(false)
  })
  it('sets explicit keyboard-focus styles on all category buttons', () => {
    render(<CategoryGrid categories={categories} onSelect={vi.fn()} />)
    for (const button of screen.getAllByRole('button')) {
      for (const style of ['focus-visible:outline-2', 'focus-visible:outline-offset-[-2px]', 'focus-visible:outline-foreground']) expect(button.classList.contains(style)).toBe(true)
    }
  })
  it('preserves pressed state, selecting a category and clearing it', () => {
    const select = vi.fn()
    const { rerender } = render(<CategoryGrid categories={categories} activeCategoryId="b" onSelect={select} />)
    expect(screen.getByRole('button', { name: 'قسم ثان' }).getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: 'قسم أول' }))
    expect(select).toHaveBeenLastCalledWith('a')
    fireEvent.click(screen.getByRole('button', { name: 'قسم ثان' }))
    expect(select).toHaveBeenLastCalledWith(undefined)
    rerender(<CategoryGrid categories={categories} onSelect={select} />)
    expect(screen.getByRole('button', { name: 'كل الأقسام' }).getAttribute('aria-pressed')).toBe('true')
  })
})
