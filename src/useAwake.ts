import { useEffect } from 'react'

/** Nobody has played for so long: the phone may go dark again. */
const IDLE = 600_000

/** Keeps the screen on while rounds are played, where the browser allows it (iOS from 16.4 on). */
export function useAwake(played: unknown) {
  useEffect(() => {
    let lock: WakeLockSentinel | undefined, over = false
    const release = () => {
      over = true
      void lock?.release()
    }
    const ask = async () => {
      if (over || document.hidden) return
      // Refused when the battery is low, or before the first tap: then the phone's own setting counts.
      lock = await navigator.wakeLock?.request('screen').catch(() => undefined)
      if (over) void lock?.release()
    }
    void ask()
    // The browser takes the lock away when the page is hidden.
    document.addEventListener('visibilitychange', ask)
    const idle = setTimeout(release, IDLE)
    return () => {
      release()
      clearTimeout(idle)
      document.removeEventListener('visibilitychange', ask)
    }
  }, [played])
}
