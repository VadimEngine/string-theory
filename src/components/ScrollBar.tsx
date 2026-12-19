import { useEffect, useRef, useState, RefObject } from 'react'
import './ScrollBar.css'

interface ScrollBarProps {
  target: RefObject<HTMLElement>   // the horizontally scrolling element
}

const MIN_THUMB_PX = 48

// A touch-friendly horizontal scroll bar. The native one is a thin strip that
// lets go as soon as a finger drifts off it; this one has a tall touch area
// and captures the pointer, so the thumb follows the finger wherever it goes
// until it is lifted.
export default function ScrollBar({ target }: ScrollBarProps) {
  const railRef = useRef<HTMLDivElement>(null)
  // Where on the thumb it was grabbed (px from its left edge), while dragging.
  const grabRef = useRef<number | null>(null)
  const [thumb, setThumb] = useState({ left: 0, width: 0 })
  const [dragging, setDragging] = useState(false)

  useEffect(() => {
    const el = target.current, rail = railRef.current
    if (!el || !rail) return
    const sync = () => {
      const railW = rail.clientWidth
      const range = el.scrollWidth - el.clientWidth
      if (range <= 0 || railW <= 0) { setThumb({ left: 0, width: 0 }); return }
      const width = Math.max(MIN_THUMB_PX, railW * el.clientWidth / el.scrollWidth)
      setThumb({ left: (railW - width) * el.scrollLeft / range, width })
    }
    sync()
    el.addEventListener('scroll', sync, { passive: true })
    const observer = new ResizeObserver(sync)
    observer.observe(el)
    observer.observe(rail)
    if (el.firstElementChild) observer.observe(el.firstElementChild)
    return () => { el.removeEventListener('scroll', sync); observer.disconnect() }
  }, [target])

  function scrollToThumbLeft(left: number) {
    const el = target.current, rail = railRef.current
    if (!el || !rail) return
    const travel = rail.clientWidth - thumb.width
    if (travel <= 0) return
    const clamped = Math.max(0, Math.min(travel, left))
    el.scrollLeft = clamped / travel * (el.scrollWidth - el.clientWidth)
  }

  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    const rail = railRef.current
    if (!rail || thumb.width === 0) return
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    const x = e.clientX - rail.getBoundingClientRect().left
    const onThumb = x >= thumb.left && x <= thumb.left + thumb.width
    // Grabbing the thumb keeps it where it is; touching the rail elsewhere
    // brings the middle of the thumb under the finger.
    grabRef.current = onThumb ? x - thumb.left : thumb.width / 2
    setDragging(true)
    if (!onThumb) scrollToThumbLeft(x - grabRef.current)
  }

  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const rail = railRef.current
    if (grabRef.current === null || !rail) return
    scrollToThumbLeft(e.clientX - rail.getBoundingClientRect().left - grabRef.current)
  }

  function endDrag() {
    grabRef.current = null
    setDragging(false)
  }

  return (
    <div className={`scroll-bar${dragging ? ' dragging' : ''}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onLostPointerCapture={endDrag}
    >
      <div className="scroll-bar-rail" ref={railRef}>
        {thumb.width > 0 && (
          <div className="scroll-bar-thumb" style={{ width: thumb.width, transform: `translateX(${thumb.left}px)` }} />
        )}
      </div>
    </div>
  )
}
