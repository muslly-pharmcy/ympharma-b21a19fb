import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * Install affordance state.
 * - installed: running from the home screen; offer nothing.
 * - prompt: the browser handed us its own install prompt (Android/desktop Chromium).
 * - ios: iPhone/iPad Safari, which only installs through Share > Add to Home Screen.
 * - none: nothing truthful to offer.
 */
export type InstallMode = 'installed' | 'prompt' | 'ios' | 'none'

export interface InstallEnvironment {
  standalone: boolean
  hasPrompt: boolean
  userAgent: string
  maxTouchPoints: number
}

export function resolveInstallMode(env: InstallEnvironment): InstallMode {
  if (env.standalone) return 'installed'
  if (env.hasPrompt) return 'prompt'
  const ua = env.userAgent
  const appleDevice =
    /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && env.maxTouchPoints > 1)
  const otherIosBrowser = /CriOS|FxiOS|EdgiOS|OPiOS|GSA\//.test(ua)
  if (appleDevice && /Safari/.test(ua) && !otherIosBrowser) return 'ios'
  return 'none'
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<unknown>
}

function isStandalone(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

export function useInstallPrompt(): { mode: InstallMode; promptInstall: () => void } {
  const deferred = useRef<BeforeInstallPromptEvent | null>(null)
  const [mode, setMode] = useState<InstallMode>('none')

  useEffect(() => {
    const refresh = () =>
      setMode(
        resolveInstallMode({
          standalone: isStandalone(),
          hasPrompt: deferred.current !== null,
          userAgent: navigator.userAgent,
          maxTouchPoints: navigator.maxTouchPoints,
        }),
      )
    const onPrompt = (event: Event) => {
      event.preventDefault()
      deferred.current = event as BeforeInstallPromptEvent
      refresh()
    }
    const onInstalled = () => {
      deferred.current = null
      setMode('installed')
    }
    refresh()
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  const promptInstall = useCallback(() => {
    const event = deferred.current
    if (!event) return
    // A browser prompt can be used once. We never report success ourselves:
    // only the browser's own `appinstalled` event marks the app installed.
    deferred.current = null
    setMode('none')
    void event.prompt().catch(() => {})
  }, [])

  return { mode, promptInstall }
}
