import type { SymbolKind } from './types'
import { el } from './svg'

/**
 * 記号は 30×30 の座標系（中心が原点）で描き、size/30 倍に拡大して配置する。
 * 建具（inWall）は y=0 が壁の中心線、x=-15〜15 が開口幅。
 */
export interface DrawCtx {
  ink: string
  paper: string
  /** 画面上の 1px に当たる長さ（線の太さをサイズによらず一定にするため） */
  px: number
}

export interface SymbolDef {
  name: string
  group: string
  /** 壁に重ねる建具（壁より手前に描く） */
  inWall: boolean
  size: number
  gm?: boolean
  /** 当たり判定とアイコン表示の範囲 [x, y, w, h] */
  box: [number, number, number, number]
  draw: (c: DrawCtx) => SVGElement[]
}

const line = (c: DrawCtx, x1: number, y1: number, x2: number, y2: number, w = 1.5, extra = {}) =>
  el('line', { x1, y1, x2, y2, stroke: c.ink, 'stroke-width': w * c.px, ...extra })

const rect = (c: DrawCtx, x: number, y: number, w: number, h: number, extra: Record<string, string | number> = {}) =>
  el('rect', { x, y, width: w, height: h, fill: c.paper, stroke: c.ink, 'stroke-width': 1.5 * c.px, ...extra })

/** 壁を消す白い帯 */
const erase = (c: DrawCtx) =>
  el('rect', { x: -15, y: -4.5 * c.px, width: 30, height: 9 * c.px, fill: c.paper, stroke: 'none' })

const jambs = (c: DrawCtx) => [line(c, -15, -4 * c.px, -15, 4 * c.px, 1.2), line(c, 15, -4 * c.px, 15, 4 * c.px, 1.2)]


const text = (c: DrawCtx, x: number, y: number, size: number, str: string, fill = c.ink) => {
  const t = el('text', {
    x,
    y,
    'font-size': size,
    'font-weight': 700,
    'font-family': 'sans-serif',
    'text-anchor': 'middle',
    fill,
  })
  t.textContent = str
  return t
}

const doorLeaf = (c: DrawCtx) => [
  erase(c),
  ...jambs(c),
  line(c, -15, 0, -15, -30, 1.8),
  el('path', { d: 'M -15 -30 A 30 30 0 0 1 15 0', fill: 'none', stroke: c.ink, 'stroke-width': 1 * c.px }),
]

const token = (c: DrawCtx, fill: string, label: string, labelFill: string, size: number) => [
  el('circle', { cx: 0, cy: 0, r: 12, fill, stroke: c.ink, 'stroke-width': 2 * c.px }),
  text(c, 0, size * 0.36, size, label, labelFill),
]

export const SYMBOLS: Record<SymbolKind, SymbolDef> = {
  door: {
    name: '開き戸',
    group: '建具',
    inWall: true,
    size: 40,
    box: [-17, -32, 34, 36],
    draw: (c) => doorLeaf(c),
  },
  doubledoor: {
    name: '両開き戸',
    group: '建具',
    inWall: true,
    size: 60,
    box: [-17, -17, 34, 21],
    draw: (c) => [
      erase(c),
      ...jambs(c),
      line(c, -15, 0, -15, -15, 1.8),
      line(c, 15, 0, 15, -15, 1.8),
      el('path', {
        d: 'M -15 -15 A 15 15 0 0 1 0 0 M 15 -15 A 15 15 0 0 0 0 0',
        fill: 'none',
        stroke: c.ink,
        'stroke-width': 1 * c.px,
      }),
    ],
  },
  slidingdoor: {
    name: '引き戸',
    group: '建具',
    inWall: true,
    size: 40,
    box: [-17, -6, 34, 12],
    draw: (c) => [
      erase(c),
      ...jambs(c),
      line(c, -15, -2 * c.px, 2, -2 * c.px, 2),
      line(c, -2, 2 * c.px, 15, 2 * c.px, 2),
    ],
  },
  foldingdoor: {
    name: '折れ戸',
    group: '建具',
    inWall: true,
    size: 40,
    box: [-17, -12, 34, 16],
    draw: (c) => [
      erase(c),
      ...jambs(c),
      el('polyline', {
        points: '-15,0 -7.5,-9 0,0 7.5,-9 15,0',
        fill: 'none',
        stroke: c.ink,
        'stroke-width': 1.5 * c.px,
        'stroke-linejoin': 'round',
      }),
    ],
  },
  window: {
    name: '窓',
    group: '建具',
    inWall: true,
    size: 40,
    box: [-17, -6, 34, 12],
    draw: (c) => [
      erase(c),
      ...jambs(c),
      line(c, -15, -4 * c.px, 15, -4 * c.px, 1),
      line(c, -15, 4 * c.px, 15, 4 * c.px, 1),
      line(c, -15, -1 * c.px, 2, -1 * c.px, 1.5),
      line(c, -2, 1 * c.px, 15, 1 * c.px, 1.5),
    ],
  },
  fixwindow: {
    name: 'はめ殺し窓',
    group: '建具',
    inWall: true,
    size: 40,
    box: [-17, -6, 34, 12],
    draw: (c) => [
      erase(c),
      ...jambs(c),
      line(c, -15, -4 * c.px, 15, -4 * c.px, 1),
      line(c, -15, 4 * c.px, 15, 4 * c.px, 1),
      line(c, -15, 0, 15, 0, 1.5),
    ],
  },
  stairs: {
    name: '階段',
    group: '設備・家具',
    inWall: false,
    size: 40,
    box: [-13, -16, 26, 32],
    draw: (c) => [
      rect(c, -12, -15, 24, 30),
      ...[-10, -5, 0, 5, 10].map((y) => line(c, -12, y, 12, y, 1)),
      line(c, 0, 12, 0, -12, 1.2),
      el('polyline', {
        points: '-3,-8 0,-12 3,-8',
        fill: 'none',
        stroke: c.ink,
        'stroke-width': 1.2 * c.px,
      }),
    ],
  },
  pillar: {
    name: '柱',
    group: '設備・家具',
    inWall: false,
    size: 20,
    box: [-12, -12, 24, 24],
    draw: (c) => [el('rect', { x: -10, y: -10, width: 20, height: 20, fill: c.ink, stroke: 'none' })],
  },
  elevator: {
    name: 'エレベーター',
    group: '設備・家具',
    inWall: false,
    size: 40,
    box: [-15, -15, 30, 30],
    draw: (c) => [rect(c, -13, -13, 26, 26), line(c, -13, -13, 13, 13, 1), line(c, 13, -13, -13, 13, 1)],
  },
  toilet: {
    name: 'トイレ',
    group: '設備・家具',
    inWall: false,
    size: 30,
    box: [-11, -16, 22, 28],
    draw: (c) => [
      rect(c, -9, -15, 18, 7, { rx: 1.5 }),
      el('ellipse', { cx: 0, cy: 2, rx: 7, ry: 9, fill: c.paper, stroke: c.ink, 'stroke-width': 1.5 * c.px }),
    ],
  },
  sink: {
    name: '洗面台',
    group: '設備・家具',
    inWall: false,
    size: 30,
    box: [-14, -11, 28, 22],
    draw: (c) => [
      rect(c, -13, -10, 26, 20),
      el('ellipse', { cx: 0, cy: 1, rx: 8, ry: 6, fill: c.paper, stroke: c.ink, 'stroke-width': 1.2 * c.px }),
    ],
  },
  bathtub: {
    name: '浴槽',
    group: '設備・家具',
    inWall: false,
    size: 50,
    box: [-16, -11, 32, 22],
    draw: (c) => [rect(c, -15, -10, 30, 20, { rx: 2 }), rect(c, -12, -7, 24, 14, { rx: 6, 'stroke-width': 1 * c.px })],
  },
  bed: {
    name: 'ベッド',
    group: '設備・家具',
    inWall: false,
    size: 40,
    box: [-11, -16, 22, 32],
    draw: (c) => [
      rect(c, -10, -15, 20, 30),
      rect(c, -7, -13, 14, 6, { rx: 1.5, 'stroke-width': 1 * c.px }),
      line(c, -10, -4, 10, -4, 1),
    ],
  },
  table: {
    name: 'テーブル',
    group: '設備・家具',
    inWall: false,
    size: 40,
    box: [-15, -12, 30, 24],
    draw: (c) => [
      rect(c, -5, -11, 10, 4, { 'stroke-width': 1 * c.px }),
      rect(c, -5, 7, 10, 4, { 'stroke-width': 1 * c.px }),
      rect(c, -14, -3, 4, 6, { 'stroke-width': 1 * c.px }),
      rect(c, 10, -3, 4, 6, { 'stroke-width': 1 * c.px }),
      rect(c, -9, -6, 18, 12),
    ],
  },
  chest: {
    name: '宝箱',
    group: 'TRPG',
    inWall: false,
    size: 30,
    box: [-13, -10, 26, 20],
    draw: (c) => [
      rect(c, -12, -8, 24, 16, { rx: 1.5 }),
      line(c, -12, -2, 12, -2, 1.2),
      el('rect', { x: -2, y: -4, width: 4, height: 5, fill: c.ink }),
    ],
  },
  trap: {
    name: '罠',
    group: 'TRPG',
    inWall: false,
    size: 30,
    gm: true,
    box: [-14, -14, 28, 28],
    draw: (c) => [
      rect(c, -12, -12, 24, 24, { 'stroke-dasharray': `${3 * c.px} ${2 * c.px}` }),
      line(c, -8, -8, 8, 8, 1.5),
      line(c, 8, -8, -8, 8, 1.5),
    ],
  },
  secretdoor: {
    name: '隠し扉',
    group: 'TRPG',
    inWall: true,
    size: 40,
    gm: true,
    box: [-17, -16, 34, 20],
    draw: (c) => {
      const t = el('text', {
        x: 0,
        y: -5 * c.px,
        'font-size': 14 * c.px,
        'font-weight': 700,
        'font-family': 'sans-serif',
        'text-anchor': 'middle',
        fill: c.ink,
      })
      t.textContent = 'S'
      return [line(c, -15, 0, 15, 0, 1, { 'stroke-dasharray': `${3 * c.px} ${2 * c.px}`, stroke: c.paper }), t]
    },
  },
  lockeddoor: {
    name: '施錠扉',
    group: 'TRPG',
    inWall: true,
    size: 40,
    box: [-17, -32, 34, 46],
    draw: (c) => [
      ...doorLeaf(c),
      el('path', { d: 'M -3 7 V 4 A 3 3 0 0 1 3 4 V 7', fill: 'none', stroke: c.ink, 'stroke-width': 1.5 * c.px }),
      el('rect', { x: -4.5, y: 7, width: 9, height: 7, rx: 1, fill: c.ink }),
    ],
  },
  ladder: {
    name: '梯子',
    group: 'TRPG',
    inWall: false,
    size: 40,
    box: [-9, -16, 18, 32],
    draw: (c) => [
      line(c, -6, -15, -6, 15, 1.8),
      line(c, 6, -15, 6, 15, 1.8),
      ...[-10, -5, 0, 5, 10].map((y) => line(c, -6, y, 6, y, 1.2)),
    ],
  },
  pit: {
    name: '落とし穴',
    group: 'TRPG',
    inWall: false,
    size: 30,
    box: [-14, -14, 28, 28],
    draw: (c) => [
      el('circle', { cx: 0, cy: 0, r: 13, fill: c.paper, stroke: c.ink, 'stroke-width': 1.5 * c.px }),
      el('circle', { cx: 0, cy: 0, r: 8, fill: c.ink }),
    ],
  },
  rubble: {
    name: '瓦礫',
    group: 'TRPG',
    inWall: false,
    size: 40,
    box: [-15, -13, 30, 26],
    draw: (c) =>
      [
        '-13,-4 -7,-11 -2,-6 -5,1',
        '1,-9 9,-11 13,-3 6,0',
        '-10,4 -3,2 0,10 -8,12',
        '3,4 11,3 13,10 5,12',
      ].map((points) =>
        el('polygon', { points, fill: c.paper, stroke: c.ink, 'stroke-width': 1.2 * c.px, 'stroke-linejoin': 'round' }),
      ),
  },
  altar: {
    name: '祭壇',
    group: 'TRPG',
    inWall: false,
    size: 40,
    box: [-16, -10, 32, 20],
    draw: (c) => [
      rect(c, -15, -9, 30, 18),
      rect(c, -11, -5, 22, 10, { 'stroke-width': 1 * c.px }),
      el('circle', { cx: -7, cy: 0, r: 1.8, fill: c.ink }),
      el('circle', { cx: 7, cy: 0, r: 1.8, fill: c.ink }),
      line(c, 0, -3, 0, 3, 1.2),
      line(c, -2.5, -1, 2.5, -1, 1.2),
    ],
  },
  statue: {
    name: '像',
    group: 'TRPG',
    inWall: false,
    size: 30,
    box: [-14, -14, 28, 28],
    draw: (c) => [rect(c, -13, -13, 26, 26), el('circle', { cx: 0, cy: 0, r: 8, fill: c.paper, stroke: c.ink, 'stroke-width': 1.5 * c.px }), el('circle', { cx: 0, cy: 0, r: 3, fill: c.ink })],
  },
  barrel: {
    name: '樽',
    group: 'TRPG',
    inWall: false,
    size: 20,
    box: [-13, -13, 26, 26],
    draw: (c) => [
      el('circle', { cx: 0, cy: 0, r: 12, fill: c.paper, stroke: c.ink, 'stroke-width': 1.5 * c.px }),
      el('circle', { cx: 0, cy: 0, r: 7, fill: 'none', stroke: c.ink, 'stroke-width': 1 * c.px }),
    ],
  },
  crate: {
    name: '木箱',
    group: 'TRPG',
    inWall: false,
    size: 20,
    box: [-13, -13, 26, 26],
    draw: (c) => [
      rect(c, -12, -12, 24, 24),
      rect(c, -9, -9, 18, 18, { fill: 'none', 'stroke-width': 1 * c.px }),
      line(c, -9, -9, 9, 9, 1),
      line(c, 9, -9, -9, 9, 1),
    ],
  },
  'token-pc': {
    name: '味方',
    group: 'コマ',
    inWall: false,
    size: 20,
    box: [-14, -14, 28, 28],
    draw: (c) => token(c, c.paper, 'PC', c.ink, 10),
  },
  'token-npc': {
    name: 'NPC',
    group: 'コマ',
    inWall: false,
    size: 20,
    box: [-14, -14, 28, 28],
    draw: (c) => token(c, '#bdbdbd', 'N', c.ink, 13),
  },
  'token-enemy': {
    name: '敵',
    group: 'コマ',
    inWall: false,
    size: 20,
    box: [-14, -14, 28, 28],
    draw: (c) => token(c, c.ink, '敵', c.paper, 13),
  },
  warning: {
    name: '警告',
    group: 'TRPG',
    inWall: false,
    size: 30,
    box: [-17, -16, 34, 30],
    draw: (c) => {
      const t = el('text', {
        x: 0,
        y: 10,
        'font-size': 14,
        'font-weight': 700,
        'font-family': 'sans-serif',
        'text-anchor': 'middle',
        fill: c.ink,
      })
      t.textContent = '!'
      return [
        el('polygon', {
          points: '0,-15 16,13 -16,13',
          fill: c.paper,
          stroke: c.ink,
          'stroke-width': 1.5 * c.px,
          'stroke-linejoin': 'round',
        }),
        t,
      ]
    },
  },
  crosswalk: {
    name: '横断歩道',
    group: '屋外・設備',
    inWall: false,
    size: 30,
    box: [-19, -15, 38, 30],
    draw: (c) => [rect(c, -18, -14, 36, 28), ...[-9, 0, 9].map((x) => line(c, x, -14, x, 14))],
  },
  valve: {
    name: 'バルブ',
    group: '屋外・設備',
    inWall: false,
    size: 30,
    box: [-10, -10, 20, 20],
    draw: (c) => [
      el('circle', { cx: 0, cy: 0, r: 8, fill: c.paper, stroke: c.ink, 'stroke-width': 1.5 * c.px }),
      line(c, -8, 0, 8, 0),
      line(c, 0, -8, 0, 8),
    ],
  },
  breakline: {
    name: '引込線',
    group: '屋外・設備',
    inWall: false,
    size: 30,
    box: [-11, -11, 22, 22],
    draw: (c) => [line(c, -9, 10, -1, -10), line(c, 1, 10, 9, -10)],
  },
}

/** ツールボタン用アイコン（記号そのものを縮小表示） */
export function symbolIcon(kind: SymbolKind): string {
  const d = SYMBOLS[kind]
  const [x, y, w, h] = d.box
  const s = Math.max(w, h)
  const vx = x - (s - w) / 2
  const vy = y - (s - h) / 2
  // アイコンは 24px 表示なので 1px は s/24
  const ctx: DrawCtx = { ink: 'currentColor', paper: 'var(--btn-bg, #fff)', px: (s / 24) * 0.9 }
  const g = el('g', {})
  if (d.inWall) {
    g.append(el('line', { x1: vx, y1: 0, x2: vx + s, y2: 0, stroke: 'currentColor', 'stroke-width': 3 * ctx.px }))
  }
  g.append(...d.draw(ctx))
  return `<svg class="icon" viewBox="${vx} ${vy} ${s} ${s}" width="24" height="24" aria-hidden="true">${g.outerHTML}</svg>`
}
