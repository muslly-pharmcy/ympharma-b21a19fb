// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'

const legacy = vi.hoisted(() => ({ start: vi.fn(), poll: vi.fn(), imported: vi.fn(), deniedFetch: vi.fn() }))
vi.mock('@/lib/seedance.functions', () => {
  legacy.imported()
  return { startSeedanceVideo: legacy.start, pollSeedanceVideo: legacy.poll }
})
import { SeedanceStudio } from '@/components/ai/SeedanceStudio'

describe('held video UI cannot trigger an older paid backend', () => {
  beforeEach(() => {
    legacy.start.mockReset().mockResolvedValue({ jobId: 'legacy-paid-job', alreadyRunning: false })
    legacy.poll.mockReset().mockResolvedValue({ status: 'completed', url: 'https://synthetic.invalid/paid-video', error: null })
    legacy.deniedFetch.mockReset().mockImplementation(() => { throw new Error('Unexpected outbound request') })
    vi.stubGlobal('fetch', legacy.deniedFetch)
  })
  afterEach(() => {
    try {
      expect(legacy.start).not.toHaveBeenCalled()
      expect(legacy.poll).not.toHaveBeenCalled()
      expect(legacy.deniedFetch).not.toHaveBeenCalled()
    } finally { cleanup(); vi.unstubAllGlobals() }
  })
  it('keeps scene text local, disables paid/saved-review action, and still builds the local prompt', async () => {
    render(<SeedanceStudio />)
    fireEvent.change(screen.getByPlaceholderText('مثال: وصول الرئيس التنفيذي'), { target: { value: 'عنوان اصطناعي للاختبار' } })
    fireEvent.change(screen.getByPlaceholderText('صف حركة الكاميرا، انفعال الشخصية، والإضاءة المطلوبة...'), { target: { value: 'وصف اصطناعي غير حقيقي للاختبار' } })
    const held = screen.getByRole('button', { name: /مراجعة مهمة فيديو محفوظة|توليد الفيديو ومراجعة المقاطع/ })
    await act(async () => { fireEvent.click(held) })
    expect(legacy.start).not.toHaveBeenCalled()
    expect(legacy.poll).not.toHaveBeenCalled()
    expect(held).toHaveProperty('disabled', true)
    expect(legacy.imported).not.toHaveBeenCalled()

    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /توليد الأمر السينمائي/ })) })
    expect(screen.getByText(/الأمر النهائي الموجه/)).toBeTruthy()
  })
})
