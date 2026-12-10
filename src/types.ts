export const GRID = 20 // 1マスのピクセル数
export const SNAP = 10 // 吸着の間隔（半マス）

export type LineStyle = 'solid' | 'dashed'
export type OpeningStyle = 'gap' | 'dashed' | 'double'
export type SymbolKind = 'warning' | 'crosswalk' | 'valve' | 'breakline'
export type Fill = 'white' | 'gray'

export interface Seg {
  x1: number
  y1: number
  x2: number
  y2: number
}

export interface Wall extends Seg {
  id: string
  type: 'wall'
}

export interface Opening extends Seg {
  id: string
  type: 'opening'
  style: OpeningStyle
}

export interface Line extends Seg {
  id: string
  type: 'line'
  style: LineStyle
  width: number
}

export interface Rect {
  id: string
  type: 'rect'
  x: number
  y: number
  w: number
  h: number
  fill: Fill
  rounded: boolean
}

export interface Circle {
  id: string
  type: 'circle'
  cx: number
  cy: number
  r: number
  style: LineStyle
}

export interface Label {
  id: string
  type: 'label'
  x: number
  y: number
  text: string
  size: number
}

export interface Sym {
  id: string
  type: 'symbol'
  kind: SymbolKind
  x: number
  y: number
  size: number
  rotation: number
}

export type Shape = Wall | Opening | Line | Rect | Circle | Label | Sym

export interface MapDoc {
  version: 1
  cols: number
  rows: number
  shapes: Shape[]
}

export const SHAPE_NAMES: Record<Shape['type'], string> = {
  wall: '壁',
  opening: '開口',
  line: '線',
  rect: '四角',
  circle: '円',
  label: '文字',
  symbol: '記号',
}

export const SYMBOL_NAMES: Record<SymbolKind, string> = {
  warning: '警告',
  crosswalk: '横断歩道',
  valve: 'バルブ',
  breakline: '引込線',
}

export const OPENING_NAMES: Record<OpeningStyle, string> = {
  gap: '空き（出入口）',
  dashed: '点線（シャッター）',
  double: '二重線（窓・引戸）',
}

export const LINE_STYLE_NAMES: Record<LineStyle, string> = {
  solid: '実線',
  dashed: '点線',
}

export function newId(): string {
  return Math.random().toString(36).slice(2, 10)
}
