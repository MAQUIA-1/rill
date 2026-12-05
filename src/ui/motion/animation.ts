export function animateVisible(node: Element, draw: (now: number, reduced: boolean) => boolean) {
  let visible = true
  let frame = 0
  const media = matchMedia('(prefers-reduced-motion: reduce)')
  const invalidate = () => {
    if (!frame && visible && !document.hidden) frame = requestAnimationFrame(tick)
  }
  const tick = (now: number) => {
    frame = 0
    if (draw(now, media.matches)) invalidate()
  }
  const check = () => {
    if (!visible || document.hidden) {
      cancelAnimationFrame(frame)
      frame = 0
    } else invalidate()
  }
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    check()
  })
  observer.observe(node)
  document.addEventListener('visibilitychange', check)
  media.addEventListener('change', check)
  invalidate()
  return {
    invalidate,
    dispose() {
      cancelAnimationFrame(frame)
      observer.disconnect()
      document.removeEventListener('visibilitychange', check)
      media.removeEventListener('change', check)
    },
  }
}

export function spring(state: { position: number; velocity: number }, goal: number, dt: number, reduced: boolean) {
  if (reduced || (Math.abs(goal - state.position) < 0.01 && Math.abs(state.velocity) < 0.03)) {
    state.position = goal
    state.velocity = 0
    return
  }
  while (dt > 0) {
    const step = Math.min(dt, 1 / 120)
    state.velocity += (180 * (goal - state.position) - 25 * state.velocity) * step
    state.position += state.velocity * step
    dt -= step
  }
}
