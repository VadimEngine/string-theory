import { useEffect, RefObject } from 'react'

// Keeps the screen on while `active` (tuning, playing a progression). The
// browser drops the lock whenever the page is hidden, so it is taken again
// when the page becomes visible.
export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return
    let sentinel: WakeLockSentinel | null = null
    let released = false

    const acquire = () => {
      if (document.hidden) return
      navigator.wakeLock.request('screen')
        .then(lock => {
          if (released) void lock.release().catch(() => {})
          else sentinel = lock
        })
        .catch(() => { /* denied (e.g. battery saver) — nothing we can do */ })
    }

    acquire()
    document.addEventListener('visibilitychange', acquire)
    return () => {
      released = true
      document.removeEventListener('visibilitychange', acquire)
      void sentinel?.release().catch(() => {})
    }
  }, [active])
}

// Lets a mouse wheel scroll a horizontally scrolling strip (fretboard, piano).
export function useWheelScroll(ref: RefObject<HTMLElement>, enabled = true): void {
  useEffect(() => {
    const el = ref.current
    if (!enabled || !el) return
    const onWheel = (e: WheelEvent) => {
      if (e.deltaX !== 0) return
      e.preventDefault()
      el.scrollLeft += e.deltaY
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [ref, enabled])
}

// Wheel scrolling for a piano strip, plus centring it on middle C each time
// it appears (`enabled` flips to true).
export function usePianoScroll(ref: RefObject<HTMLElement>, enabled: boolean): void {
  useEffect(() => {
    const el = ref.current
    if (!enabled || !el) return
    const middleC = el.querySelector<HTMLElement>('[data-midi="60"]')
    if (!middleC) return
    const key = middleC.getBoundingClientRect()
    const box = el.getBoundingClientRect()
    el.scrollLeft += key.left + key.width / 2 - (box.left + box.width / 2)
  }, [ref, enabled])
  useWheelScroll(ref, enabled)
}
