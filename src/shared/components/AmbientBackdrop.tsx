import { Component, Suspense, lazy, useEffect, useRef, useState, type ReactNode } from 'react'

const AmbientMoleculeField = lazy(() => import('@/shared/3d/AmbientMoleculeField'))
// A cosmetic import or renderer failure must never replace the storefront.
class OptionalBackdropBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? null : this.props.children }
}

type Network = EventTarget & { saveData?: boolean; effectiveType?: string; downlink?: number }

function supportsWebGL() {
  try {
    const context = document.createElement('canvas').getContext('webgl2')
    if (!context) return false
    // The probe is not the renderer. Free the temporary context promptly.
    context.getExtension?.('WEBGL_lose_context')?.loseContext()
    return true
  } catch {
    return false
  }
}

function observeMedia(query: MediaQueryList, onChange: () => void) {
  if (typeof query.addEventListener === 'function') {
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }
  // Older Safari/iOS exposes only the legacy MediaQueryList API.
  query.addListener?.(onChange)
  return () => query.removeListener?.(onChange)
}

/** The static backdrop is always available. 3D is optional, lazy and resource-gated. */
export function AmbientBackdrop({ className = '' }: { className?: string }) {
  const hostRef = useRef<HTMLDivElement>(null)
  const [enabled, setEnabled] = useState(false)

  useEffect(() => {
    if (!hostRef.current || typeof window.matchMedia !== 'function' ||
        typeof IntersectionObserver !== 'function') return
    const wideScreen = window.matchMedia('(min-width: 1024px)')
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const nav = navigator as Navigator & { connection?: Network; deviceMemory?: number }
    const connection = nav.connection
    const lowEnd = (nav.hardwareConcurrency ?? 8) <= 2 || (nav.deviceMemory ?? 8) <= 2
    let visible = false
    let loaded = document.readyState === 'complete'
    let rendererSupported: boolean | undefined
    let timer: ReturnType<typeof setTimeout> | undefined
    let idle: number | undefined
    let alive = true
    let active = false
    const cancel = () => {
      if (timer !== undefined) clearTimeout(timer)
      if (idle !== undefined && typeof window.cancelIdleCallback === 'function') window.cancelIdleCallback(idle)
      timer = undefined
      idle = undefined
    }
    const eligible = () => {
      const slow = ['slow-2g', '2g', '3g'].includes(connection?.effectiveType ?? '') ||
        (typeof connection?.downlink === 'number' && connection.downlink < 1.5)
      return loaded && visible && document.visibilityState !== 'hidden' && wideScreen.matches &&
        !connection?.saveData && !reducedMotion.matches && !lowEnd && !slow
    }
    const update = () => {
      if (!alive) return
      if (!eligible()) {
        cancel()
        if (active) { active = false; setEnabled(false) }
        return
      }
      if (active || rendererSupported === false || timer !== undefined || idle !== undefined) return
      // Never probe WebGL or request the large animation chunk in the critical
      // loading path. Recheck eligibility at execution, not only scheduling.
      timer = setTimeout(() => {
        timer = undefined
        const start = () => {
          idle = undefined
          if (!alive || !eligible()) return
          rendererSupported ??= supportsWebGL()
          if (rendererSupported) { active = true; setEnabled(true) }
        }
        if (typeof window.requestIdleCallback === 'function') idle = window.requestIdleCallback(start, { timeout: 1500 })
        else start()
      }, 500)
    }
    const onLoad = () => { loaded = true; update() }
    const removeWide = observeMedia(wideScreen, update)
    const removeReduced = observeMedia(reducedMotion, update)
    connection?.addEventListener?.('change', update)
    document.addEventListener('visibilitychange', update)
    if (!loaded) window.addEventListener('load', onLoad, { once: true })
    const io = new IntersectionObserver(([entry]) => {
      visible = !!entry?.isIntersecting
      update()
    }, { rootMargin: '0px' })
    io.observe(hostRef.current)

    return () => {
      alive = false
      cancel()
      io.disconnect()
      removeWide()
      removeReduced()
      connection?.removeEventListener?.('change', update)
      document.removeEventListener('visibilitychange', update)
      window.removeEventListener('load', onLoad)
    }
  }, [])

  return (
    <div ref={hostRef} className={`pointer-events-none absolute inset-0 ${className}`} aria-hidden>
      <div className="absolute inset-0 gradient-glow" />
      <div className="absolute -top-24 -right-16 h-72 w-72 rounded-full bg-primary/15 blur-3xl" />
      <div className="absolute -bottom-24 -left-10 h-72 w-72 rounded-full bg-gold/15 blur-3xl" />
      {enabled && (
        <OptionalBackdropBoundary>
          <Suspense fallback={null}>
            <AmbientMoleculeField />
          </Suspense>
        </OptionalBackdropBoundary>
      )}
    </div>
  )
}

export default AmbientBackdrop
