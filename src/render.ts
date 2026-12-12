import { GRID } from './types'
import type { MapDoc, Shape, Sym } from './types'
import { SVG_NS, el } from './svg'
import { SYMBOLS } from './symbols'

export { el, SVG_NS }
export const INK = '#111'
export const PAPER = '#fff'
export const GRAY = '#d6d6d6'
export const FONT = "system-ui, 'Hiragino Sans', 'Noto Sans JP', 'Yu Gothic', sans-serif"

/** クリック判定用の透明な太線 */
function hitLine(x1: number, y1: number, x2: number, y2: number) {
  return el('line', { x1, y1, x2, y2, stroke: 'transparent', 'stroke-width': 12, 'stroke-linecap': 'round' })
}

/** 描画順：下から 床塗り → 部品 → 壁 → 開口・建具 → 文字 → 番号 */
export function layerOf(s: Shape): number {
  switch (s.type) {
    case 'area':
      return -1
    case 'wall':
      return 1
    case 'opening':
      return 2
    case 'symbol':
      return SYMBOLS[s.kind].inWall ? 2 : 0
    case 'label':
      return 3
    case 'marker':
      return 4
    case 'fog':
      return 10
    default:
      return 0
  }
}

const AREA_FILL = {
  gray: '#e6e6e6',
  dark: '#9a9a9a',
  hatch: 'url(#pat-hatch)',
  cross: 'url(#pat-cross)',
  dots: 'url(#pat-dots)',
}

export function renderShape(s: Shape, player = false): SVGGElement {
  const g = el('g', { 'data-id': s.id })
  const ink = s.color || INK
  if (s.gm) g.setAttribute('class', 'gm')
  switch (s.type) {
    case 'wall':
      g.append(
        el('line', { x1: s.x1, y1: s.y1, x2: s.x2, y2: s.y2, stroke: ink, 'stroke-width': 4, 'stroke-linecap': 'square' }),
        hitLine(s.x1, s.y1, s.x2, s.y2),
      )
      break
    case 'opening': {
      g.append(el('line', { x1: s.x1, y1: s.y1, x2: s.x2, y2: s.y2, stroke: PAPER, 'stroke-width': 8 }))
      if (s.style === 'dashed') {
        g.append(
          el('line', { x1: s.x1, y1: s.y1, x2: s.x2, y2: s.y2, stroke: ink, 'stroke-width': 1.5, 'stroke-dasharray': '4 3' }),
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
              stroke: ink,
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
          stroke: ink,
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
          fill: s.fillColor || (s.fill === 'gray' ? GRAY : PAPER),
          stroke: ink,
          'stroke-width': 1.2,
        }),
      )
      break
    case 'area':
      g.append(
        el('rect', {
          x: s.x,
          y: s.y,
          width: s.w,
          height: s.h,
          fill: AREA_FILL[s.pattern],
          stroke: s.border ? INK : 'none',
          'stroke-width': 1,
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
          stroke: ink,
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
        fill: ink,
      })
      t.textContent = s.text
      g.append(t)
      break
    }
    case 'marker': {
      const r = s.size / 2
      const t = el('text', {
        x: s.x,
        y: s.y + s.size * 0.18,
        'font-size': s.size * (s.num.length > 2 ? 0.42 : 0.55),
        'font-family': FONT,
        'font-weight': 700,
        'text-anchor': 'middle',
        fill: PAPER,
      })
      t.textContent = s.num
      g.append(el('circle', { cx: s.x, cy: s.y, r, fill: ink, stroke: PAPER, 'stroke-width': 1.5 }), t)
      break
    }
    case 'symbol':
      g.append(renderSymbol(s))
      break
    case 'image':
      g.append(
        el('image', { href: s.data, x: s.x, y: s.y, width: s.w, height: s.h, preserveAspectRatio: 'none' }),
        el('rect', { x: s.x, y: s.y, width: s.w, height: s.h, fill: 'transparent' }),
      )
      break
    case 'fog':
      if (player) {
        g.append(el('rect', { x: s.x, y: s.y, width: s.w, height: s.h, fill: '#1a1a1a' }))
      } else {
        // GM 画面では下が見えるように薄く表示し、枠線でつかめるようにする
        g.append(
          el('rect', {
            x: s.x,
            y: s.y,
            width: s.w,
            height: s.h,
            fill: s.revealed ? 'none' : 'rgba(20,20,40,.18)',
            stroke: '#555',
            'stroke-width': 1.5,
            'stroke-dasharray': '6 4',
            'pointer-events': 'none',
          }),
          el('rect', {
            x: s.x,
            y: s.y,
            width: s.w,
            height: s.h,
            fill: 'none',
            stroke: 'transparent',
            'stroke-width': 12,
            'pointer-events': 'stroke',
          }),
        )
        const t = el('text', {
          x: s.x + 6,
          y: s.y + 16,
          'font-size': 11,
          'font-family': FONT,
          fill: '#555',
          'pointer-events': 'none',
        })
        t.textContent = s.revealed ? '霧（晴れ）' : '霧'
        g.append(t)
      }
      break
  }
  return g
}

function renderSymbol(s: Sym): SVGGElement {
  const def = SYMBOLS[s.kind] ?? SYMBOLS.warning
  const k = s.size / 30
  const g = el('g', {
    transform: `translate(${s.x} ${s.y}) rotate(${s.rotation}) scale(${s.flip ? -k : k} ${k})`,
  })
  const paper = def.inWall ? PAPER : s.fillColor || PAPER
  g.append(...def.draw({ ink: s.color || INK, paper, px: 1 / k }))
  const [x, y, w, h] = def.box
  g.append(el('rect', { x, y, width: w, height: h, fill: 'transparent' }))
  return g
}

export function sortedShapes(doc: MapDoc, player = false): Shape[] {
  return doc.shapes
    .filter((s) => !(player && (s.gm || (s.type === 'fog' && s.revealed))))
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

/** 床塗りの模様 */
export function fillPatterns(): SVGElement[] {
  const stroke = { stroke: '#555', 'stroke-width': 0.8 }
  return [
    el(
      'pattern',
      { id: 'pat-hatch', width: 6, height: 6, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' },
      el('line', { x1: 0, y1: 0, x2: 0, y2: 6, ...stroke }),
    ),
    el(
      'pattern',
      { id: 'pat-cross', width: 6, height: 6, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' },
      el('line', { x1: 0, y1: 0, x2: 0, y2: 6, ...stroke }),
      el('line', { x1: 0, y1: 0, x2: 6, y2: 0, ...stroke }),
    ),
    el(
      'pattern',
      { id: 'pat-dots', width: 5, height: 5, patternUnits: 'userSpaceOnUse' },
      el('circle', { cx: 2.5, cy: 2.5, r: 0.9, fill: '#555' }),
    ),
  ]
}

function fmt(n: number) {
  return String(Math.round(n * 100) / 100)
}

/** 縮尺バーと方位記号 */
export function renderDecor(doc: MapDoc): SVGGElement {
  const w = doc.cols * GRID
  const h = doc.rows * GRID
  const g = el('g', { 'pointer-events': 'none' })
  if (doc.scale.show) {
    const cells = doc.cols >= 15 ? 5 : 2
    const len = cells * GRID
    const x0 = w - len - 14
    const y0 = h - 14
    const label = (x: number, text: string) => {
      const t = el('text', {
        x,
        y: y0 - 7,
        'font-size': 10,
        'font-family': FONT,
        'text-anchor': 'middle',
        fill: INK,
      })
      t.textContent = text
      return t
    }
    g.append(
      el('rect', { x: x0 - 10, y: y0 - 20, width: len + 22, height: 28, fill: PAPER, opacity: 0.85 }),
      el('rect', { x: x0, y: y0 - 2, width: len / 2, height: 4, fill: INK }),
      el('rect', { x: x0 + len / 2, y: y0 - 2, width: len / 2, height: 4, fill: PAPER, stroke: INK, 'stroke-width': 1 }),
      label(x0, '0'),
      label(x0 + len, `${fmt(doc.scale.value * cells)}${doc.scale.unit}`),
    )
  }
  if (doc.compass) {
    const cx = w - 26
    const cy = 30
    const n = el('text', {
      x: cx,
      y: cy - 12,
      'font-size': 11,
      'font-weight': 700,
      'font-family': FONT,
      'text-anchor': 'middle',
      fill: INK,
    })
    n.textContent = 'N'
    g.append(
      el('circle', { cx, cy: cy + 4, r: 12, fill: PAPER, stroke: INK, 'stroke-width': 1 }),
      el('polygon', { points: `${cx},${cy - 8} ${cx + 5},${cy + 12} ${cx},${cy + 8} ${cx - 5},${cy + 12}`, fill: INK }),
      n,
    )
  }
  return g
}

export interface ExportOptions {
  grid: boolean
  player: boolean
}

/** 書き出し用の SVG 文字列を作る */
export function buildExportSvg(doc: MapDoc, opt: ExportOptions): { svg: string; w: number; h: number } {
  const w = doc.cols * GRID
  const h = doc.rows * GRID
  const svg = el('svg', { xmlns: SVG_NS, viewBox: `0 0 ${w} ${h}`, width: w, height: h })
  svg.append(el('defs', {}, gridPattern('export-grid'), ...fillPatterns()))
  svg.append(el('rect', { x: 0, y: 0, width: w, height: h, fill: PAPER }))
  if (opt.grid) svg.append(el('rect', { x: 0, y: 0, width: w, height: h, fill: 'url(#export-grid)' }))
  for (const s of sortedShapes(doc, opt.player)) {
    if (s.type === 'fog' && !opt.player) continue
    const g = renderShape(s, opt.player)
    g.removeAttribute('data-id')
    g.removeAttribute('class')
    svg.append(g)
  }
  svg.append(renderDecor(doc))
  return { svg: new XMLSerializer().serializeToString(svg), w, h }
}
