import { SHAPE_NAMES, SYMBOL_KINDS, defaultScale, newId } from './types'
import type { MapDoc, Shape } from './types'
import { sampleDoc } from './sample'

const P = 'trpg-map-maker:'
const INDEX_KEY = P + 'maps'
const CURRENT_KEY = P + 'current'
const LEGACY_KEY = P + 'doc'
const mapKey = (id: string) => `${P}map:${id}`
const underlayKey = (id: string) => `${P}underlay:${id}`

export interface MapMeta {
  id: string
  title: string
  folder?: string
  updated: number
}

export interface Underlay {
  data: string
  x: number
  y: number
  w: number
  h: number
  opacity: number
  visible: boolean
}

export function emptyDoc(title = '無題のマップ', cols = 40, rows = 28): MapDoc {
  return { version: 1, title, folder: '', cols, rows, scale: defaultScale(), compass: false, shapes: [] }
}

/** 読み込んだデータを検証し、古い形式も今の形式にそろえる */
export function validateDoc(raw: unknown): MapDoc | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Partial<MapDoc>
  if (!Array.isArray(o.shapes)) return null
  const known = Object.keys(SHAPE_NAMES)
  const shapes = o.shapes
    .filter((s): s is Shape => !!s && typeof s === 'object' && known.includes((s as Shape).type))
    .filter((s) => s.type !== 'symbol' || (SYMBOL_KINDS as readonly string[]).includes(s.kind))
    .map((s) => ({ ...s, id: typeof s.id === 'string' ? s.id : newId() }))
  const clamp = (v: unknown, d: number) => (typeof v === 'number' && v >= 5 && v <= 200 ? Math.round(v) : d)
  const sc = o.scale
  return {
    version: 1,
    title: typeof o.title === 'string' && o.title.trim() ? o.title : '無題のマップ',
    folder: typeof o.folder === 'string' ? o.folder : '',
    cols: clamp(o.cols, 40),
    rows: clamp(o.rows, 28),
    scale:
      sc && typeof sc.value === 'number' && typeof sc.unit === 'string'
        ? { value: sc.value, unit: sc.unit, show: !!sc.show }
        : defaultScale(),
    compass: !!o.compass,
    shapes,
  }
}

function readJson<T>(key: string): T | null {
  try {
    const v = localStorage.getItem(key)
    return v ? (JSON.parse(v) as T) : null
  } catch {
    return null
  }
}

export function listMaps(): MapMeta[] {
  const list = readJson<MapMeta[]>(INDEX_KEY)
  return Array.isArray(list) ? list : []
}

function writeIndex(list: MapMeta[]) {
  localStorage.setItem(INDEX_KEY, JSON.stringify(list))
}

export function loadMap(id: string): MapDoc | null {
  return validateDoc(readJson(mapKey(id)))
}

/** 保存。失敗（容量不足など）したら false */
export function saveMap(id: string, doc: MapDoc): boolean {
  try {
    localStorage.setItem(mapKey(id), JSON.stringify(doc))
    const list = listMaps()
    const meta = { id, title: doc.title, folder: doc.folder, updated: Date.now() }
    const i = list.findIndex((m) => m.id === id)
    if (i >= 0) list[i] = meta
    else list.push(meta)
    writeIndex(list)
    return true
  } catch {
    return false
  }
}

export function createMap(doc: MapDoc): string {
  const id = newId()
  saveMap(id, doc)
  return id
}

export function deleteMap(id: string) {
  localStorage.removeItem(mapKey(id))
  localStorage.removeItem(underlayKey(id))
  writeIndex(listMaps().filter((m) => m.id !== id))
}

export function getCurrentId(): string | null {
  return localStorage.getItem(CURRENT_KEY)
}

export function setCurrentId(id: string) {
  localStorage.setItem(CURRENT_KEY, id)
}

/** 起動時：旧形式（1枚だけ保存）からの移行と、最初のマップの用意 */
export function initStorage(): string {
  const legacy = readJson(LEGACY_KEY)
  if (legacy) {
    const doc = validateDoc(legacy)
    if (doc) setCurrentId(createMap(doc))
    localStorage.removeItem(LEGACY_KEY)
  }
  const list = listMaps()
  if (list.length === 0) {
    const id = createMap(sampleDoc())
    setCurrentId(id)
    return id
  }
  const cur = getCurrentId()
  return cur && list.some((m) => m.id === cur) ? cur : list[0].id
}

export function loadUnderlay(id: string): Underlay | null {
  return readJson<Underlay>(underlayKey(id))
}

export function saveUnderlay(id: string, u: Underlay | null): boolean {
  try {
    if (u) localStorage.setItem(underlayKey(id), JSON.stringify(u))
    else localStorage.removeItem(underlayKey(id))
    return true
  } catch {
    return false
  }
}

const CLIP_KEY = P + 'clipboard'

export function saveClipboard(shapes: Shape[]) {
  try {
    localStorage.setItem(CLIP_KEY, JSON.stringify(shapes))
  } catch {
    /* 容量不足時は無視 */
  }
}

export function loadClipboard(): Shape[] {
  const v = readJson<Shape[]>(CLIP_KEY)
  return Array.isArray(v) ? v : []
}

// ───────── マイ記号 ─────────

const STAMP_KEY = P + 'stamps'

export interface Stamp {
  id: string
  name: string
  folder: string
  /** 中心を原点にそろえた図形 */
  shapes: Shape[]
  w: number
  h: number
}

export function loadStamps(): Stamp[] {
  const v = readJson<Stamp[]>(STAMP_KEY)
  return Array.isArray(v) ? v.filter((s) => s && Array.isArray(s.shapes)) : []
}

export function saveStamps(list: Stamp[]): boolean {
  try {
    localStorage.setItem(STAMP_KEY, JSON.stringify(list))
    return true
  } catch {
    return false
  }
}
