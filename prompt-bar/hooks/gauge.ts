// The rings and the cache line: three colors, each always in its own place. No engine calls here.

export const GREEN = '#3fa66b'
export const YELLOW = '#e5b729'
export const RED = '#e0433a'

type Stretch = { from: number; to: number; color: string }

export type Marks = { yellow: number; red: number }
/** A chat is compacted before its window is full, so its ring warns earlier than the two limits. */
export const CONTEXT: Marks = { yellow: 60, red: 80 }
export const LIMIT: Marks = { yellow: 70, red: 90 }

export const level = (percent: number, at: Marks) => (percent >= at.red ? RED : percent >= at.yellow ? YELLOW : GREEN)

const filled = (all: Stretch[], full: number) =>
  all.map(one => ({ ...one, to: Math.min(full, one.to) })).filter(one => one.to > one.from)

/** The filled part of a ring, in percent of the circle: green, then yellow, then red as it goes round. */
export const stretches = (percent: number, at: Marks) =>
  filled(
    [
      { from: 0, to: at.yellow, color: GREEN },
      { from: at.yellow, to: at.red, color: YELLOW },
      { from: at.red, to: 100, color: RED },
    ],
    Math.min(100, Math.max(0, percent)),
  )

export function ring(percent: number | undefined, at: Marks): string {
  const around = 2 * Math.PI * 7
  const arcs = (percent === undefined ? [] : stretches(percent, at)).map(({ from, to, color }) => {
    const long = ((to - from) / 100) * around

    return `<circle cx="9" cy="9" r="7" fill="none" stroke="${color}" stroke-width="3" stroke-dasharray="${long.toFixed(2)} ${(around - long).toFixed(2)}" transform="rotate(${(from * 3.6 - 90).toFixed(1)} 9 9)"/>`
  })

  return `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 18 18"><circle cx="9" cy="9" r="7" fill="none" stroke="#8a8a8a" stroke-opacity="0.35" stroke-width="3"/>${arcs.join('')}</svg>`
}

/** The cache line in twelfths, five minutes of the hour each: red up to 10 minutes, yellow up to 25, then green. */
export const CELLS = 12
const LINE: Stretch[] = [
  { from: 0, to: 2, color: RED },
  { from: 2, to: 5, color: YELLOW },
  { from: 5, to: CELLS, color: GREEN },
]
/** As time runs out the green end goes first, and the red is what remains. */
export const left = (part: number) => filled(LINE, part * CELLS)
export const cell = (i: number) => LINE.find(one => i < one.to)!.color

export const share = (now: number, whole: number) => Math.min(1, Math.max(0, whole <= 0 ? 0 : now / whole))

export const LINE_WIDTH = 114
export const LINE_HEIGHT = 12
const EDGE = 5 // room for half the arrow at either end, so that it always points at the true place

/** The cache line with an arrow over the place it has come to; no arrow once the cache is cold. */
export function line(part: number): string {
  const long = LINE_WIDTH - 2 * EDGE
  const step = long / CELLS
  const pieces = left(part).map(
    ({ from, to, color }) =>
      `<rect x="${(EDGE + from * step).toFixed(2)}" y="8" width="${((to - from) * step).toFixed(2)}" height="4" fill="${color}"/>`,
  )
  const x = EDGE + part * long
  const arrow = part > 0 ? `<path d="M${(x - 4.5).toFixed(2)} 0.5H${(x + 4.5).toFixed(2)}L${x.toFixed(2)} 7Z" fill="#a6a6a6"/>` : ''

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${LINE_WIDTH}" height="${LINE_HEIGHT}" viewBox="0 0 ${LINE_WIDTH} ${LINE_HEIGHT}"><rect x="${EDGE}" y="8" width="${long}" height="4" fill="#8a8a8a" fill-opacity="0.3"/>${pieces.join('')}${arrow}</svg>`
}

export const DIVIDER =
  '<svg xmlns="http://www.w3.org/2000/svg" width="2" height="26" viewBox="0 0 2 26"><rect width="2" height="26" rx="1" fill="#8a8a8a" fill-opacity="0.6"/></svg>'

// Undo, a square of its own beside the button it belongs to: white while there is something to take back, asleep otherwise.
export const UNDO_SIZE = 28
export const undoSquare = (isLit: boolean) => {
  const ink = isLit ? '#252525' : '#6d6d6d'

  return `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28"><rect width="28" height="28" rx="7" fill="${isLit ? '#f4f4f4' : '#363636'}"/><path transform="translate(5.6 6.6)" d="M7 1 .8 6.8 7 12.6V9.3c4 0 6.700 1.200 9 4.500C15.400 8.600 12.400 4.700 7 4.300Z" fill="${ink}" stroke="${ink}" stroke-width="0.9" stroke-linejoin="round"/></svg>`
}
