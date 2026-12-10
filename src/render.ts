import { GRID } from './types'
import type { MapDoc, Shape, Sym } from './types'

export const SVG_NS = 'http://www.w3.org/2000/svg'
export const INK = '#111'
export const GRAY = '#d6d6d6'
export const FONT = "system-ui, 'Hiragino Sans', 'Noto Sans JP', 'Yu Gothic', sans-serif"

export function el<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number> = {},
  ...children: SVGElement[]
): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG_NS, tag)
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v))
  node.append(...children)
  return node
}

/** クリック判定用の透明な太線 */
function hitLine(x1: number, y1: number, x2: number, y2: number) {
  return el('line', { x1, y1, x2, y2, stroke: 'transparent', 'stroke-width': 12, 'stroke-linecap': 'round' })
}

/** 描画順：下から 部品 → 壁 → 開口 → 文字 */
export function layerOf(s: Shape): number {
  switch (s.type) {
    case 'wall':
      return 1
    case 'opening':
      return 2
    case 'label':
      return 3
    default:
      return 0
  }
}

export function renderShape(s: Shape): SVGGElement {
  const g = el('g', { 'data-id': s.id })
  switch (s.type) {
    case 'wall':
      g.append(
        el('line', { x1: s.x1, y1: s.y1, x2: s.x2, y2: s.y2, stroke: INK, 'stroke-width': 4, 'stroke-linecap': 'square' }),
        hitLine(s.x1, s.y1, s.x2, s.y2),
      )
      break
    case 'opening': {
      g.append(el('line', { x1: s.x1, y1: s.y1, x2: s.x2, y2: s.y2, stroke: '#fff', 'stroke-width': 8 }))
      if (s.style === 'dashed') {
        g.append(
          el('line', { x1: s.x1, y1: s.y1, x2: s.x2, y2: s.y2, stroke: INK, 'stroke-width': 1.5, 'stroke-dasharray': '4 3' }),
        )
      } else if (s.style === 'double') {
        const len = Math.hypot(s.x2 - s.x1, s.y2 - s.y1) || 1
        const nx = (-(s.y2 - s.y1) / len) * 2.5
        const ny = ((s.x2 - s.x1) / len) * 2.5
        for (const k of [1, -1]) {
          g.append(
            el('line', {
              x1: s.x1 + nx * k,
              y1: s.y1 + ny * k,
              x2: s.x2 + nx * k,
              y2: s.y2 + ny * k,
              stroke: INK,
              'stroke-width': 1.2,
            }),
          )
        }
      }
      g.append(hitLine(s.x1, s.y1, s.x2, s.y2))
      break
    }
    case 'line':
      g.append(
        el('line', {
          x1: s.x1,
          y1: s.y1,
          x2: s.x2,
          y2: s.y2,
          stroke: INK,
          'stroke-width': s.width,
          ...(s.style === 'dashed' ? { 'stroke-dasharray': `${s.width * 6} ${s.width * 5}` } : {}),
        }),
        hitLine(s.x1, s.y1, s.x2, s.y2),
      )
      break
    case 'rect':
      g.append(
        el('rect', {
          x: s.x,
          y: s.y,
          width: s.w,
          height: s.h,
          rx: s.rounded ? Math.min(8, s.w / 4, s.h / 4) : 0,
          fill: s.fill === 'gray' ? GRAY : '#fff',
          stroke: INK,
          'stroke-width': 1.2,
        }),
      )
      break
    case 'circle':
      g.append(
        el('circle', {
          cx: s.cx,
          cy: s.cy,
          r: s.r,
          fill: 'none',
          stroke: INK,
          'stroke-width': 1.5,
          ...(s.style === 'dashed' ? { 'stroke-dasharray': '5 4' } : {}),
        }),
        el('circle', { cx: s.cx, cy: s.cy, r: s.r, fill: 'none', stroke: 'transparent', 'stroke-width': 12 }),
      )
      break
    case 'label': {
      const t = el('text', {
        x: s.x,
        y: s.y + s.size * 0.88,
        'font-size': s.size,
        'font-family': FONT,
        'font-weight': 600,
        fill: INK,
      })
      t.textContent = s.text
      g.append(t)
      break
    }
    case 'symbol':
      g.append(renderSymbol(s))
      break
  }
  return g
}

function renderSymbol(s: Sym): SVGGElement {
  const k = s.size / 30
  const g = el('g', { transform: `translate(${s.x} ${s.y}) rotate(${s.rotation}) scale(${k})` })
  const stroke = { stroke: INK, 'stroke-width': 1.5 / Math.max(k, 0.3), fill: '#fff' }
  switch (s.kind) {
    case 'warning': {
      g.append(el('polygon', { points: '0,-15 16,13 -16,13', ...stroke, 'stroke-linejoin': 'round' }))
      const t = el('text', {
        x: 0,
        y: 10,
        'font-size': 14,
        'font-family': FONT,
        'font-weight': 700,
        'text-anchor': 'middle',
        fill: INK,
      })
      t.textContent = '!'
      g.append(t)
      break
    }
    case 'crosswalk':
      g.append(el('rect', { x: -18, y: -14, width: 36, height: 28, ...stroke }))
      for (const x of [-9, 0, 9]) g.append(el('line', { x1: x, y1: -14, x2: x, y2: 14, ...stroke }))
      break
    case 'valve':
      g.append(
        el('circle', { cx: 0, cy: 0, r: 8, ...stroke }),
        el('line', { x1: -8, y1: 0, x2: 8, y2: 0, ...stroke }),
        el('line', { x1: 0, y1: -8, x2: 0, y2: 8, ...stroke }),
      )
      break
    case 'breakline':
      g.append(
        el('line', { x1: -9, y1: 10, x2: -1, y2: -10, ...stroke }),
        el('line', { x1: 1, y1: 10, x2: 9, y2: -10, ...stroke }),
      )
      break
  }
  g.append(el('rect', { x: -16, y: -16, width: 32, height: 32, fill: 'transparent' }))
  return g
}

export function sortedShapes(doc: MapDoc): Shape[] {
  return doc.shapes
    .map((s, i) => ({ s, i }))
    .sort((a, b) => layerOf(a.s) - layerOf(b.s) || a.i - b.i)
    .map((x) => x.s)
}

export function gridPattern(id = 'grid'): SVGPatternElement {
  return el(
    'pattern',
    { id, width: GRID, height: GRID, patternUnits: 'userSpaceOnUse' },
    el('path', { d: `M ${GRID} 0 L 0 0 0 ${GRID}`, fill: 'none', stroke: '#e2e2e2', 'stroke-width': 1 }),
  )
}

/** 書き出し用の SVG 文字列を作る */
export function buildExportSvg(doc: MapDoc, withGrid: boolean): { svg: string; w: number; h: number } {
  const w = doc.cols * GRID
  const h = doc.rows * GRID
  const svg = el('svg', { xmlns: SVG_NS, viewBox: `0 0 ${w} ${h}`, width: w, height: h })
  svg.append(el('rect', { x: 0, y: 0, width: w, height: h, fill: '#fff' }))
  if (withGrid) {
    svg.append(el('defs', {}, gridPattern('export-grid')))
    svg.append(el('rect', { x: 0, y: 0, width: w, height: h, fill: 'url(#export-grid)' }))
  }
  for (const s of sortedShapes(doc)) {
    const g = renderShape(s)
    g.removeAttribute('data-id')
    svg.append(g)
  }
  return { svg: new XMLSerializer().serializeToString(svg), w, h }
}
