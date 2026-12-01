import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'

type Gesture = {
  key: number
  pointerId: number
  source: number
  startY: number
  y: number
  frame?: number
}

export function useStageReorder(move: (key: number, index: number) => void) {
  const list = useRef<HTMLDivElement>(null)
  const gesture = useRef<Gesture | undefined>(undefined)
  const [drop, setDrop] = useState<{ source: number; target: number }>()

  function targetAt({ source, y }: Gesture) {
    const rows = list.current?.children
    if (!rows) return source
    let target = 0
    for (let index = 0; index < rows.length; index++) {
      if (index === source) continue
      const bounds = rows[index].getBoundingClientRect()
      if (y < bounds.top + bounds.height / 2) break
      target++
    }
    return target
  }

  function track(active: Gesture) {
    if (gesture.current !== active) return
    const edge = 64
    const top = Math.max(0, edge - active.y)
    const bottom = Math.max(0, active.y - (window.innerHeight - edge))
    const scroll = Math.max(-18, Math.min(18, (bottom - top) / 4))
    if (scroll) window.scrollBy(0, scroll)
    const target = targetAt(active)
    setDrop((previous) => previous?.source === active.source && previous.target === target
      ? previous : { source: active.source, target })
    active.frame = requestAnimationFrame(() => track(active))
  }

  function finish(event: PointerEvent<HTMLButtonElement>, commit: boolean) {
    const active = gesture.current
    if (!active || active.pointerId !== event.pointerId) return
    gesture.current = undefined
    if (active.frame === undefined) return
    cancelAnimationFrame(active.frame)
    setDrop(undefined)
    if (commit) {
      active.y = event.clientY
      move(active.key, targetAt(active))
    }
  }

  useEffect(() => () => {
    const frame = gesture.current?.frame
    if (frame !== undefined) cancelAnimationFrame(frame)
  }, [])

  function handleProps(key: number, index: number) {
    return {
      onPointerDown(event: PointerEvent<HTMLButtonElement>) {
        if (gesture.current || !event.isPrimary || event.button !== 0) return
        event.currentTarget.setPointerCapture(event.pointerId)
        gesture.current = { key, pointerId: event.pointerId, source: index, startY: event.clientY, y: event.clientY }
      },
      onPointerMove(event: PointerEvent<HTMLButtonElement>) {
        const active = gesture.current
        if (!active || active.pointerId !== event.pointerId) return
        active.y = event.clientY
        if (active.frame === undefined && Math.abs(active.y - active.startY) >= 6) track(active)
      },
      onPointerUp: (event: PointerEvent<HTMLButtonElement>) => finish(event, true),
      onPointerCancel: (event: PointerEvent<HTMLButtonElement>) => finish(event, false),
      onLostPointerCapture: (event: PointerEvent<HTMLButtonElement>) => finish(event, false),
      onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
        if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
        event.preventDefault()
        if (gesture.current) return
        const handle = event.currentTarget
        move(key, index + (event.key === 'ArrowUp' ? -1 : 1))
        requestAnimationFrame(() => handle.focus())
      },
    }
  }

  return { list, drop, handleProps }
}
