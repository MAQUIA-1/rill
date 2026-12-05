const icons = {
  bluetooth: 'M12 2v20l7-6L5 5m7-3 7 6L5 19',
  settings: 'M10 3h4l.5 2.4 1.5.9 2.3-.8 2 3.5-1.8 1.6v2.8l1.8 1.6-2 3.5-2.3-.8-1.5.9L14 21h-4l-.5-2.4-1.5-.9-2.3.8-2-3.5 1.8-1.6v-2.8L3.7 9l2-3.5 2.3.8 1.5-.9L10 3ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  chevron: 'm6 9 6 6 6-6',
  check: 'm5 12 4 4L19 6',
  back: 'm15 5-7 7 7 7',
  overview: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  live: 'M3 5h5v5m13-5h-5v5m5 9h-5v-5M3 19h5v-5',
  tare: 'M3 18h18M6 14V9h12v5M12 3v6m-3-3 3 3 3-3',
  reset: 'M3 11a9 9 0 1 1 3 8M3 4v7h7',
  play: 'M8 4.5Q7 4 7 6V18Q7 20 9 19L20 13Q21 12 19 11Z',
  finish: 'M6.5 5h11A1.5 1.5 0 0 1 19 6.5v11a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 17.5v-11A1.5 1.5 0 0 1 6.5 5Z',
  more: 'M5 12h.01m6.99 0h.01m6.99 0h.01',
  grip: 'M9 5h.01m5.99 0h.01M9 12h.01m5.99 0h.01M9 19h.01m5.99 0h.01',
  close: 'm6 6 12 12M18 6 6 18',
  trash: 'M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5',
  up: 'm6 15 6-6 6 6',
  down: 'm6 9 6 6 6-6',
  minus: 'M6 12h12',
} as const

export function Icon({ name }: { name: keyof typeof icons }) {
  return <svg className={`icon icon-${name}`} viewBox="0 0 24 24" aria-hidden="true">
    <path d={icons[name]} />
  </svg>
}
