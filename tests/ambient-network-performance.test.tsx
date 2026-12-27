// @vitest-environment jsdom
import { createElement } from 'react'
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AmbientBackdrop } from '@/shared/components/AmbientBackdrop'
const probe = vi.fn()
let rendererFails=false
vi.mock('@/shared/3d/AmbientMoleculeField', () => ({default: () => { if(rendererFails) throw Error('synthetic optional renderer error');return createElement('div', {'data-testid':'ambient-3d'}) }}))
let conn: EventTarget & { saveData?: boolean; effectiveType?: string; downlink?: number }
let wide: EventTarget & { matches: boolean }
let reduced: EventTarget & { matches: boolean }
let observer: IntersectionObserverCallback | undefined
let visibility: DocumentVisibilityState
const change = (target: EventTarget) => target.dispatchEvent(new Event('change'))
const tick = async (ms=2000) => { await act(async () => { await vi.advanceTimersByTimeAsync(ms) }) }
const view = (isIntersecting=true) => act(() => observer?.([{isIntersecting} as IntersectionObserverEntry],{} as IntersectionObserver))
beforeEach(() => {
  vi.useFakeTimers()
  conn = Object.assign(new EventTarget(),{effectiveType:'4g',downlink:10,saveData:false})
  wide=Object.assign(new EventTarget(),{matches:true})
  reduced=Object.assign(new EventTarget(),{matches:false})
  visibility='visible'; observer=undefined; rendererFails=false; probe.mockReset().mockReturnValue({})
  vi.stubGlobal('matchMedia', (q:string) => q.includes('1024')?wide:reduced)
  vi.stubGlobal('WebGLRenderingContext', function() {})
  vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockImplementation(probe)
  vi.stubGlobal('IntersectionObserver',class { constructor(cb:IntersectionObserverCallback){observer=cb} observe(){} disconnect(){} })
  Object.defineProperty(navigator,'connection',{configurable:true,get:()=>conn})
  Object.defineProperty(navigator,'hardwareConcurrency',{configurable:true,value:8})
  vi.spyOn(document,'visibilityState','get').mockImplementation(()=>visibility)
  vi.spyOn(document,'readyState','get').mockReturnValue('complete')
})
afterEach(()=>{cleanup();vi.restoreAllMocks();vi.unstubAllGlobals();vi.useRealTimers();Reflect.deleteProperty(navigator,'connection')})
describe('ambient decoration is optional and responsive to resource constraints',()=>{
  it('does not probe or download for slow 2g/3g even when data saver is off',async()=>{
    conn.effectiveType='2g';const r=render(createElement(AmbientBackdrop));view();await tick()
    expect(probe).not.toHaveBeenCalled();expect(r.queryByTestId('ambient-3d')).toBeNull()
  })
  it('does not probe when actual downlink is below the safety threshold',async()=>{
    conn.downlink=0.4;render(createElement(AmbientBackdrop));view();await tick();expect(probe).not.toHaveBeenCalled()
  })
  it('does not probe before viewport and idle, and preserves desktop effect',async()=>{
    const r=render(createElement(AmbientBackdrop));expect(probe).not.toHaveBeenCalled()
    view();expect(probe).not.toHaveBeenCalled();await tick();expect(probe).toHaveBeenCalledTimes(1);expect(r.queryByTestId('ambient-3d')).not.toBeNull()
  })
  it('turns off active decoration on connection downgrade and when document is hidden',async()=>{
    const r=render(createElement(AmbientBackdrop));view();await tick()
    expect(r.queryByTestId('ambient-3d')).not.toBeNull()
    act(()=>{conn.saveData=true;change(conn)});expect(r.queryByTestId('ambient-3d')).toBeNull()
    act(()=>{conn.saveData=false;change(conn)});await tick();expect(r.queryByTestId('ambient-3d')).not.toBeNull()
    act(()=>{visibility='hidden';document.dispatchEvent(new Event('visibilitychange'))});expect(r.queryByTestId('ambient-3d')).toBeNull()
  })
  it('waits for the load event and cancels delayed work when leaving the viewport',async()=>{
    vi.spyOn(document,'readyState','get').mockReturnValue('loading')
    const r=render(createElement(AmbientBackdrop));view();await tick();expect(probe).not.toHaveBeenCalled()
    act(()=>window.dispatchEvent(new Event('load')));view(false);await tick()
    expect(probe).not.toHaveBeenCalled()
    view();await tick();expect(r.queryByTestId('ambient-3d')).not.toBeNull()
    view(false);expect(r.queryByTestId('ambient-3d')).toBeNull()
  })
  it('contains a failing optional renderer without losing the static background',async()=>{
    rendererFails=true
    const consoleError=vi.spyOn(console,'error').mockImplementation(()=>{})
    const r=render(createElement(AmbientBackdrop));view();await tick()
    expect(consoleError).toHaveBeenCalled();expect(r.queryByTestId('ambient-3d')).toBeNull()
    expect(r.container.querySelector('.gradient-glow')).not.toBeNull()
  })
  it('gracefully uses the static backdrop when observer is missing',async()=>{
    vi.stubGlobal('IntersectionObserver',undefined)
    const r=render(createElement(AmbientBackdrop));await tick();expect(probe).not.toHaveBeenCalled();expect(r.container.querySelector('.gradient-glow')).not.toBeNull()
  })
  it('handles legacy matchMedia listeners and disables narrow / reduced-motion without WebGL probe',async()=>{
    wide.matches=false
    const legacy={matches:false,addListener:vi.fn(),removeListener:vi.fn()}
    vi.stubGlobal('matchMedia',(q:string)=>q.includes('1024')?legacy:reduced)
    const r=render(createElement(AmbientBackdrop));view();await tick()
    expect(probe).not.toHaveBeenCalled();r.unmount();expect(legacy.addListener).toHaveBeenCalled();expect(legacy.removeListener).toHaveBeenCalled()
  })
})
