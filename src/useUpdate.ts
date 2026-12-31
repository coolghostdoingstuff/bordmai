// Takes a new version while the app stays open: from the Home Screen it may lie in the background for days.
import { useEffect, useState } from 'react'

/** `free` = nothing on the screen would be lost by opening the page again. */
export function useUpdate(free: boolean) {
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let found: ServiceWorkerRegistration | undefined
    // The first visit ends here too: then there is no version to replace, and `ready` waits for it.
    void navigator.serviceWorker?.ready.then((it) => {
      found = it
      const watch = () => {
        const next = it.installing
        next?.addEventListener('statechange', () => next.state === 'activated' && setReady(true))
      }
      watch()
      it.addEventListener('updatefound', watch)
    })
    const look = () => document.hidden || void found?.update().catch(() => undefined)
    document.addEventListener('visibilitychange', look)
    return () => document.removeEventListener('visibilitychange', look)
  }, [])

  useEffect(() => {
    if (ready && free) location.reload()
  }, [ready, free])
}
