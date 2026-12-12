export const GRID = 20 // 1マスのピクセル数
export const SNAP = 10 // 吸着の間隔（半マス）

export type LineStyle = 'solid' | 'dashed'
export type OpeningStyle = 'gap' | 'dashed' | 'double'
export type Fill = 'white' | 'gray'
export type AreaPattern = 'gray' | 'dark' | 'hatch' | 'cross' | 'dots'

export const SYMBOL_KINDS = [
  // 建具
  'door',
  'doubledoor',
  'slidingdoor',
  'foldingdoor',
  'window',
  'fixwindow',
  // 設備・家具
  'stairs',
  'pillar',
  'elevator',
  'toilet',
  'sink',
  'bathtub',
  'bed',
  'table',
  // TRPG
  'chest',
  'trap',
  'secretdoor',
  'lockeddoor',
  'ladder',
  'pit',
  'rubble',
  'altar',
  'statue',
  'barrel',
  'crate',
  'warning',
  // コマ
  'token-pc',
  'token-npc',
  'token-enemy',
  // 屋外・設備記号
  'crosswalk',
  'valve',
  'breakline',
] as const
export type SymbolKind = (typeof SYMBOL_KINDS)[number]

interface Base {
  id: string
  /** true のときプレイヤー用表示・出力では隠す */
  gm?: boolean
  /** 線・文字の色（未指定は黒） */
  color?: string
  /** 塗りの色（四角・記号。未指定は白） */
  fillColor?: string
}

export interface Seg {
  x1: number
  y1: number
  x2: number
  y2: number
}

export interface Wall extends Base, Seg {
  type: 'wall'
}

export interface Opening extends Base, Seg {
  type: 'opening'
  style: OpeningStyle
}

export interface Line extends Base, Seg {
  type: 'line'
  style: LineStyle
  width: number
}

export interface Rect extends Base {
  type: 'rect'
  x: number
  y: number
  w: number
  h: number
  fill: Fill
  rounded: boolean
}

export interface Area extends Base {
  type: 'area'
  x: number
  y: number
  w: number
  h: number
  pattern: AreaPattern
  border: boolean
}

export interface Circle extends Base {
  type: 'circle'
  cx: number
  cy: number
  r: number
  style: LineStyle
}

export interface Label extends Base {
  type: 'label'
  x: number
  y: number
  text: string
  size: number
}

export interface Marker extends Base {
  type: 'marker'
  x: number
  y: number
  num: string
  size: number
  /** 注記の見出し（例：倉庫） */
  title?: string
  /** 注記の本文（部屋の説明・出来事） */
  note?: string
}

/** 霧（未探索エリア）。プレイヤー用表示・出力でだけ黒く塗りつぶす */
export interface Fog extends Base {
  type: 'fog'
  x: number
  y: number
  w: number
  h: number
  revealed: boolean
}

export interface Sym extends Base {
  type: 'symbol'
  kind: SymbolKind
  x: number
  y: number
  size: number
  rotation: number
  flip?: boolean
}

/** 画像（マイ記号の画像など） */
export interface ImageShape extends Base {
  type: 'image'
  x: number
  y: number
  w: number
  h: number
  data: string
}

export type Shape = Wall | Opening | Line | Rect | Area | Circle | Label | Marker | Sym | Fog | ImageShape

export interface MapScale {
  /** 1マスあたりの長さ */
  value: number
  unit: string
  show: boolean
}

export interface MapDoc {
  version: 1
  title: string
  /** マップ一覧でのフォルダ名（空ならフォルダなし） */
  folder: string
  cols: number
  rows: number
  scale: MapScale
  compass: boolean
  shapes: Shape[]
}

export const SHAPE_NAMES: Record<Shape['type'], string> = {
  wall: '壁',
  opening: '開口',
  line: '線',
  rect: '四角',
  area: '床塗り',
  circle: '円',
  label: '文字',
  marker: '番号',
  symbol: '記号',
  fog: '霧',
  image: '画像',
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

export const AREA_NAMES: Record<AreaPattern, string> = {
  gray: 'グレー',
  dark: '濃いグレー',
  hatch: '斜線',
  cross: '格子',
  dots: '点々',
}

export function newId(): string {
  return Math.random().toString(36).slice(2, 10)
}

export function defaultScale(): MapScale {
  return { value: 1, unit: 'm', show: false }
}
