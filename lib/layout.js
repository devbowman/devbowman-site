// The collage grid from Ryan's design: rows of one or two photos on a 24-column grid.
// Each photo has a size (a column span, or a name below) and a position (left, center, right or a column).
// Tablets use the same rows on 12 columns; phones put each photo on its own row (see phoneSpan).

export const SIZES = {XS: 4, S: 6, M: 9, L: 12, XL: 16, XXL: 20, FULL: 24}

// Row patterns for laying out a person or collection automatically.
const ONE = [
  {size: 16, x: 'center'},
  {size: 17, x: 'left', y: 'top'},
  {size: 14, x: 'right'},
  {size: 11, x: 'left'},
  {size: 8, x: 'center'},
  {size: 12, x: 4},
]
const TWO = [
  [{size: 6, x: 6, y: 'center'}, {size: 13, x: 'right'}],
  [{size: 13, x: 'left'}, {size: 6, x: 15, y: 'center'}],
  [{size: 12, x: 'left'}, {size: 12, x: 'right'}],
  [{size: 9, x: 3}, {size: 6, x: 17, y: 'bottom'}],
  [{size: 7, x: 'left', y: 'bottom'}, {size: 10, x: 12}],
]

function hash(s = '') {
  let h = 2166136261
  for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  return h >>> 0
}
function rng(seed) {
  let a = hash(seed) || 1
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// Lay a list of photo keys into rows, the same way every time for the same key.
export function autoRows(keys, seed) {
  const r = rng(seed)
  const rows = []
  let i = 0
  let lastOne = -1
  let lastTwo = -1
  while (i < keys.length) {
    const left = keys.length - i
    if (left >= 2 && (rows.length ? r() < 0.62 : r() < 0.4)) {
      let k = Math.floor(r() * TWO.length)
      if (k === lastTwo) k = (k + 1) % TWO.length
      lastTwo = k
      rows.push({items: TWO[k].map((t, j) => ({...t, photo: keys[i + j]}))})
      i += 2
    } else {
      let m = Math.floor(r() * ONE.length)
      if (m === lastOne) m = (m + 1) % ONE.length
      lastOne = m
      rows.push({items: [{...ONE[m], photo: keys[i]}]})
      i += 1
    }
  }
  return rows
}

const spanOf = (size, cols) => {
  const n = typeof size === 'number' ? size : Number(size) || SIZES[size] || 9
  return Math.max(1, Math.min(cols, Math.round((n / 24) * cols)))
}
function startOf(x, span, cols) {
  if (x === 'left') return 1
  if (x === 'right') return cols - span + 1
  const n = Number(x)
  if (Number.isFinite(n) && n > 0) return Math.max(1, Math.min(cols - span + 1, Math.round(((n - 1) / 24) * cols) + 1))
  return Math.floor((cols - span) / 2) + 1
}
const ALIGN = {top: 'start', center: 'center', bottom: 'end'}

// Grid placement for one row at a given column count: [{start, span, align}]
function place(items, cols) {
  let out = items.map((it) => {
    let span = spanOf(it.size, cols)
    // On phones a lone small photo still deserves most of the width.
    if (cols <= 6 && items.length === 1) span = Math.max(span, 4)
    if (cols <= 6 && items.length === 2) span = Math.max(span, 2)
    return {span, start: startOf(it.x, span, cols), align: ALIGN[it.y] || 'start'}
  })
  if (out.length === 2) {
    let [a, b] = out
    if (a.start + a.span > b.start) {
      // They overlap: first one on the left, second on the right, shrinking to fit with a gap column.
      const room = cols - 1
      if (a.span + b.span > room) {
        const scale = room / (a.span + b.span)
        a = {...a, span: Math.max(1, Math.floor(a.span * scale))}
        b = {...b, span: Math.max(1, room - a.span)}
      }
      a = {...a, start: 1}
      b = {...b, start: cols - b.span + 1}
      out = [a, b]
    }
  }
  return out
}

// Phones, as in Ryan's design: every photo on its own row of 6 columns, sized and placed from its desktop size and position.
const phoneSpan = (size) => {
  const n = typeof size === 'number' ? size : Number(size) || SIZES[size] || 12
  return n <= 7 ? 3 : n <= 11 ? 4 : n <= 15 ? 5 : 6
}

// Rows with CSS grid placements for desktop (24), tablet (12) and phone (6).
export function resolveRows(rows) {
  return rows.map((row) => {
    const d = place(row.items, 24)
    const t = place(row.items, 12)
    const m = place(row.items, 6)
    return {
      items: row.items.map((it, i) => ({
        ...it,
        style: {
          '--gd': `${d[i].start} / span ${d[i].span}`,
          '--gt': `${t[i].start} / span ${t[i].span}`,
          '--gm': `${m[i].start} / span ${m[i].span}`,
          '--ad': d[i].align,
          '--am': m[i].align,
          '--wd': d[i].span / 24,
          // Phone: width and left offset as fractions of 6 columns.
          '--pw': phoneSpan(it.size) / 6,
          '--px': (startOf(it.x, phoneSpan(it.size), 6) - 1) / 6,
        },
      })),
    }
  })
}
