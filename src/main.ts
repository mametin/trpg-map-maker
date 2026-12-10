import './style.css'
import {
  AREA_NAMES,
  GRID,
  LINE_STYLE_NAMES,
  OPENING_NAMES,
  SHAPE_NAMES,
  SNAP,
  SYMBOL_KINDS,
  newId,
} from './types'
import type { AreaPattern, Fill, LineStyle, MapDoc, OpeningStyle, Shape, SymbolKind } from './types'
import { applyHandle, constrainOrtho, handlesOf, isDegenerate, moveShape, normRect } from './geometry'
import {
  buildExportSvg,
  el,
  fillPatterns,
  gridPattern,
  renderDecor,
  renderShape,
  sortedShapes,
} from './render'
import { SYMBOLS } from './symbols'
import { sampleDoc } from './sample'
import { toolIcon } from './icons'
import {
  createMap,
  deleteMap,
  emptyDoc,
  initStorage,
  listMaps,
  loadClipboard,
  loadMap,
  loadUnderlay,
  saveClipboard,
  saveMap,
  saveUnderlay,
  setCurrentId,
  validateDoc,
} from './storage'
import type { Underlay } from './storage'

// ───────────────────────── ツール定義 ─────────────────────────

type ToolId =
  | 'select'
  | 'wall'
  | 'room'
  | 'opening'
  | 'label'
  | 'area'
  | 'rect'
  | 'circle'
  | 'line'
  | 'marker'
  | `sym-${SymbolKind}`

interface ToolDef {
  id: ToolId
  label: string
  key?: string
  hint: string
}

const symbolTools = (group: string): ToolDef[] =>
  SYMBOL_KINDS.filter((k) => SYMBOLS[k].group === group).map((k) => ({
    id: `sym-${k}` as ToolId,
    label: SYMBOLS[k].name,
    hint: SYMBOLS[k].inWall
      ? `壁の上をクリックして「${SYMBOLS[k].name}」を置きます。縦の壁には右のパネルで回転を 90° に。`
      : `クリックした位置に「${SYMBOLS[k].name}」を置きます。`,
  }))

const TOOL_GROUPS: { title: string; tools: ToolDef[] }[] = [
  {
    title: '基本',
    tools: [
      {
        id: 'select',
        label: '選択',
        key: 'v',
        hint: 'クリックで選択、Shift+クリックで追加選択、空き地をドラッグで範囲選択。ドラッグで移動、青い丸で変形。',
      },
    ],
  },
  {
    title: '間取り',
    tools: [
      { id: 'wall', label: '壁', key: 'w', hint: 'ドラッグで壁を引きます（Shift で斜めも可）。' },
      { id: 'room', label: '部屋', key: 'r', hint: 'ドラッグで四角い部屋（壁4本）を作ります。' },
      { id: 'opening', label: '開口', key: 'd', hint: '壁の上をドラッグして出入口・シャッター・窓を作ります。' },
      { id: 'label', label: '文字', key: 't', hint: 'クリックした位置に部屋名などの文字を置きます。' },
      { id: 'area', label: '床塗り', key: 'f', hint: 'ドラッグした範囲の床をグレーや斜線で塗ります。' },
    ],
  },
  {
    title: '部品',
    tools: [
      { id: 'rect', label: '四角', key: 'b', hint: 'ドラッグで机・機材などの四角を描きます。' },
      { id: 'circle', label: '円', key: 'c', hint: '中心からドラッグして円を描きます。' },
      { id: 'line', label: '線', key: 'l', hint: 'ドラッグで線を引きます（道路・配管など）。Shift で斜めも可。' },
      { id: 'marker', label: '番号', key: 'n', hint: 'クリックするたびに 1, 2, 3… と番号マーカーを置きます。' },
    ],
  },
  { title: '建具', tools: symbolTools('建具') },
  { title: '設備・家具', tools: symbolTools('設備・家具') },
  { title: 'TRPG', tools: symbolTools('TRPG') },
  { title: '屋外・設備', tools: symbolTools('屋外・設備') },
]
const ALL_TOOLS = TOOL_GROUPS.flatMap((g) => g.tools)

// ───────────────────────── 状態 ─────────────────────────

const PREF_KEY = 'trpg-map-maker:prefs'
const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3]

const defaults = {
  openingStyle: 'gap' as OpeningStyle,
  rectFill: 'white' as Fill,
  rectRounded: false,
  areaPattern: 'gray' as AreaPattern,
  areaBorder: false,
  circleStyle: 'solid' as LineStyle,
  lineStyle: 'solid' as LineStyle,
  lineWidth: 1.5,
  labelSize: 13,
  markerSize: 22,
  symbolScale: 1,
  symbolRotation: 0,
  symbolFlip: false,
}

const prefs = loadPrefs()
let mapId = initStorage()
setCurrentId(mapId)
let doc: MapDoc = loadMap(mapId) ?? sampleDoc()
let underlay: Underlay | null = loadUnderlay(mapId)
let selected: string[] = []
let tool: ToolId = 'select'
let draft: Shape[] = []

type Pt = { x: number; y: number }
type Drag =
  | { kind: 'move'; start: Pt; origs: Shape[] }
  | { kind: 'handle'; id: string; key: string; orig: Shape }
  | { kind: 'draw'; start: Pt }
  | { kind: 'marquee'; start: Pt; cur: Pt; base: string[] }
let drag: Drag | null = null

function loadPrefs(): { zoom: number; showGrid: boolean; exportGrid: boolean; player: boolean } {
  const d = { zoom: 1, showGrid: true, exportGrid: false, player: false }
  try {
    return { ...d, ...JSON.parse(localStorage.getItem(PREF_KEY) ?? '{}') }
  } catch {
    return d
  }
}

function savePrefs() {
  try {
    localStorage.setItem(PREF_KEY, JSON.stringify(prefs))
  } catch {
    /* 無視 */
  }
}

function persist() {
  const ok = saveMap(mapId, doc)
  savedAt.textContent = ok
    ? `自動保存 ${new Date().toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' })}`
    : '⚠ 保存できませんでした（ブラウザの容量不足）'
  renderMapSelect()
}

// ───────────────────────── 履歴（元に戻す） ─────────────────────────

let undoStack: string[] = []
let redoStack: string[] = []
let pending: string | null = null

function begin() {
  pending = JSON.stringify(doc)
}

function end() {
  if (pending !== null && pending !== JSON.stringify(doc)) {
    undoStack.push(pending)
    if (undoStack.length > 300) undoStack.shift()
    redoStack = []
    persist()
  }
  pending = null
  updateHistoryButtons()
}

function commit(fn: () => void) {
  begin()
  fn()
  end()
  refresh()
}

function undo() {
  const prev = undoStack.pop()
  if (prev === undefined) return
  redoStack.push(JSON.stringify(doc))
  doc = JSON.parse(prev)
  afterHistoryJump()
}

function redo() {
  const next = redoStack.pop()
  if (next === undefined) return
  undoStack.push(JSON.stringify(doc))
  doc = JSON.parse(next)
  afterHistoryJump()
}

function afterHistoryJump() {
  selected = selected.filter((id) => findShape(id))
  persist()
  updateHistoryButtons()
  refresh()
}

// ───────────────────────── 図形操作 ─────────────────────────

function findShape(id: string | null | undefined): Shape | undefined {
  return id ? doc.shapes.find((s) => s.id === id) : undefined
}

function selectedShapes(): Shape[] {
  return doc.shapes.filter((s) => selected.includes(s.id))
}

function replaceShape(s: Shape) {
  doc.shapes = doc.shapes.map((x) => (x.id === s.id ? s : x))
}

function updateSelected(patch: Partial<Shape>) {
  const targets = selectedShapes()
  if (!targets.length) return
  commit(() => targets.forEach((s) => replaceShape({ ...s, ...patch } as Shape)))
}

function deleteSelected() {
  if (!selected.length) return
  const ids = selected
  selected = []
  commit(() => (doc.shapes = doc.shapes.filter((s) => !ids.includes(s.id))))
}

function cloneShifted(shapes: Shape[], d: number): Shape[] {
  return shapes.map((s) => ({ ...moveShape(s, d, d), id: newId() }))
}

function duplicateSelected() {
  const copies = cloneShifted(selectedShapes(), GRID)
  if (!copies.length) return
  selected = copies.map((s) => s.id)
  commit(() => doc.shapes.push(...copies))
}

function copySelected() {
  const s = selectedShapes()
  if (s.length) saveClipboard(s)
}

function paste() {
  const clip = loadClipboard()
  if (!clip.length) return
  const copies = cloneShifted(clip, GRID)
  saveClipboard(copies)
  selected = copies.map((s) => s.id)
  setToolOnly('select')
  commit(() => doc.shapes.push(...copies))
}

function reorderSelected(toFront: boolean) {
  const sel = selectedShapes()
  if (!sel.length) return
  commit(() => {
    const rest = doc.shapes.filter((x) => !selected.includes(x.id))
    doc.shapes = toFront ? [...rest, ...sel] : [...sel, ...rest]
  })
}

function nextMarkerNum(): string {
  const nums = doc.shapes.flatMap((s) => (s.type === 'marker' && /^\d+$/.test(s.num) ? [Number(s.num)] : []))
  return String(nums.length ? Math.max(...nums) + 1 : 1)
}

function makeDraft(a: Pt, b: Pt, free: boolean): Shape[] {
  const end = free ? b : constrainOrtho(a.x, a.y, b.x, b.y)
  const box = normRect({ x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y })
  switch (tool) {
    case 'wall':
      return [{ id: newId(), type: 'wall', x1: a.x, y1: a.y, x2: end.x, y2: end.y }]
    case 'opening':
      return [{ id: newId(), type: 'opening', x1: a.x, y1: a.y, x2: end.x, y2: end.y, style: defaults.openingStyle }]
    case 'line':
      return [
        {
          id: newId(),
          type: 'line',
          x1: a.x,
          y1: a.y,
          x2: end.x,
          y2: end.y,
          style: defaults.lineStyle,
          width: defaults.lineWidth,
        },
      ]
    case 'room': {
      if (box.w === 0 || box.h === 0) return []
      const [x1, y1, x2, y2] = [box.x, box.y, box.x + box.w, box.y + box.h]
      return [
        [x1, y1, x2, y1],
        [x2, y1, x2, y2],
        [x2, y2, x1, y2],
        [x1, y2, x1, y1],
      ].map(([p, q, r, s]) => ({ id: newId(), type: 'wall', x1: p, y1: q, x2: r, y2: s }))
    }
    case 'rect':
      return [{ id: newId(), type: 'rect', ...box, fill: defaults.rectFill, rounded: defaults.rectRounded }]
    case 'area':
      return [{ id: newId(), type: 'area', ...box, pattern: defaults.areaPattern, border: defaults.areaBorder }]
    case 'circle':
      return [
        {
          id: newId(),
          type: 'circle',
          cx: a.x,
          cy: a.y,
          r: Math.round(Math.hypot(b.x - a.x, b.y - a.y)),
          style: defaults.circleStyle,
        },
      ]
    default:
      return []
  }
}

// ───────────────────────── 画面の組み立て ─────────────────────────

const app = document.querySelector<HTMLDivElement>('#app')!
app.innerHTML = `
  <header class="topbar">
    <h1>TRPG マップメーカー</h1>
    <div class="actions">
      <select id="map-select" title="マップの切り替え"></select>
      <button data-act="new-map" title="新しいマップを作る">＋ 新規</button>
      <button data-act="open" title="保存した .json ファイルを新しいマップとして開く">開く</button>
      <button data-act="save" title=".json ファイルとして保存">保存</button>
      <span class="sep"></span>
      <button data-act="undo" title="Ctrl+Z">↶ 元に戻す</button>
      <button data-act="redo" title="Ctrl+Y">↷ やり直し</button>
      <span class="sep"></span>
      <label class="check" title="「GMのみ」にした図形を隠します（画面と出力の両方）"><input type="checkbox" id="player-view"> プレイヤー用</label>
      <label class="check"><input type="checkbox" id="export-grid"> マス目も出力</label>
      <button data-act="png" class="primary">PNG出力</button>
      <button data-act="svg">SVG出力</button>
      <button data-act="print">印刷</button>
    </div>
  </header>
  <div class="body">
    <nav class="toolbar" aria-label="ツール"></nav>
    <main class="stage"></main>
    <aside class="panel"></aside>
  </div>
  <footer class="statusbar">
    <span id="status">X - / Y -</span>
    <span id="hint"></span>
    <span id="saved"></span>
    <span class="zoom">
      <button data-act="zoom-out" title="縮小">−</button>
      <span id="zoom-label"></span>
      <button data-act="zoom-in" title="拡大">＋</button>
    </span>
  </footer>
  <input type="file" id="file" accept=".json,application/json" hidden />
  <input type="file" id="image-file" accept="image/*" hidden />
`

const toolbar = app.querySelector<HTMLElement>('.toolbar')!
const stage = app.querySelector<HTMLElement>('.stage')!
const panel = app.querySelector<HTMLElement>('.panel')!
const statusEl = app.querySelector<HTMLElement>('#status')!
const hintEl = app.querySelector<HTMLElement>('#hint')!
const savedAt = app.querySelector<HTMLElement>('#saved')!
const zoomLabel = app.querySelector<HTMLElement>('#zoom-label')!
const fileInput = app.querySelector<HTMLInputElement>('#file')!
const imageInput = app.querySelector<HTMLInputElement>('#image-file')!
const exportGrid = app.querySelector<HTMLInputElement>('#export-grid')!
const playerView = app.querySelector<HTMLInputElement>('#player-view')!
const mapSelect = app.querySelector<HTMLSelectElement>('#map-select')!

const svg = el('svg', { id: 'canvas' })
const bgRect = el('rect', { x: 0, y: 0, fill: '#fff' })
const underlayImg = el('image', { 'pointer-events': 'none', preserveAspectRatio: 'none' })
const gridRect = el('rect', { x: 0, y: 0, fill: 'url(#grid)', 'pointer-events': 'none' })
const shapesLayer = el('g', { id: 'layer-shapes' })
const decorLayer = el('g', { id: 'layer-decor' })
const overlay = el('g', { id: 'layer-overlay' })
const cursorDot = el('circle', { r: 3, fill: '#1e6fd9', 'pointer-events': 'none', visibility: 'hidden' })
svg.append(
  el('defs', {}, gridPattern(), ...fillPatterns()),
  bgRect,
  underlayImg,
  gridRect,
  shapesLayer,
  decorLayer,
  overlay,
  cursorDot,
)
stage.append(svg)

for (const group of TOOL_GROUPS) {
  const h = document.createElement('div')
  h.className = 'tool-group'
  h.textContent = group.title
  const grid = document.createElement('div')
  grid.className = 'tool-grid'
  for (const t of group.tools) {
    const b = document.createElement('button')
    b.dataset.tool = t.id
    b.innerHTML = `${toolIcon(t.id)}<span class="cap"></span>`
    b.querySelector('.cap')!.textContent = t.label
    b.title = t.key ? `${t.label}（${t.key.toUpperCase()}）` : t.label
    b.setAttribute('aria-label', t.label)
    b.addEventListener('click', () => setTool(t.id))
    grid.append(b)
  }
  toolbar.append(h, grid)
}

function setToolOnly(id: ToolId) {
  tool = id
  draft = []
}

function setTool(id: ToolId) {
  setToolOnly(id)
  if (id !== 'select') selected = []
  refresh()
}

function renderMapSelect() {
  const maps = listMaps()
  mapSelect.replaceChildren(
    ...maps.map((m) => {
      const o = document.createElement('option')
      o.value = m.id
      o.textContent = m.title
      o.selected = m.id === mapId
      return o
    }),
  )
}

function switchMap(id: string) {
  const next = loadMap(id)
  if (!next) return
  mapId = id
  setCurrentId(id)
  doc = next
  underlay = loadUnderlay(id)
  undoStack = []
  redoStack = []
  selected = []
  updateHistoryButtons()
  renderMapSelect()
  refresh()
}

function addMap(d: MapDoc) {
  switchMap(createMap(d))
}

// ───────────────────────── 描画 ─────────────────────────

function refresh() {
  render()
  renderPanel()
  for (const b of toolbar.querySelectorAll<HTMLButtonElement>('button')) {
    b.classList.toggle('active', b.dataset.tool === tool)
  }
  hintEl.textContent = ALL_TOOLS.find((t) => t.id === tool)?.hint ?? ''
  svg.classList.toggle('drawing', tool !== 'select')
}

function render() {
  const w = doc.cols * GRID
  const h = doc.rows * GRID
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`)
  svg.setAttribute('width', String(w * prefs.zoom))
  svg.setAttribute('height', String(h * prefs.zoom))
  for (const r of [bgRect, gridRect]) {
    r.setAttribute('width', String(w))
    r.setAttribute('height', String(h))
  }
  gridRect.setAttribute('visibility', prefs.showGrid ? 'visible' : 'hidden')
  if (underlay && underlay.visible) {
    underlayImg.setAttribute('href', underlay.data)
    for (const k of ['x', 'y', 'opacity'] as const) underlayImg.setAttribute(k, String(underlay[k]))
    underlayImg.setAttribute('width', String(underlay.w))
    underlayImg.setAttribute('height', String(underlay.h))
    underlayImg.setAttribute('visibility', 'visible')
  } else {
    underlayImg.setAttribute('visibility', 'hidden')
  }
  zoomLabel.textContent = `${Math.round(prefs.zoom * 100)}%`
  shapesLayer.replaceChildren(...sortedShapes(doc, prefs.player).map(renderShape))
  decorLayer.replaceChildren(renderDecor(doc))
  renderOverlay()
}

function renderOverlay() {
  overlay.replaceChildren()
  for (const d of draft) {
    const g = renderShape(d)
    g.setAttribute('opacity', '0.55')
    g.setAttribute('pointer-events', 'none')
    overlay.append(g)
  }
  if (drag?.kind === 'marquee') {
    const r = normRect({ x: drag.start.x, y: drag.start.y, w: drag.cur.x - drag.start.x, h: drag.cur.y - drag.start.y })
    overlay.append(
      el('rect', {
        x: r.x,
        y: r.y,
        width: r.w,
        height: r.h,
        fill: 'rgba(30,111,217,.08)',
        stroke: '#1e6fd9',
        'stroke-width': 1,
        'stroke-dasharray': '4 3',
        'pointer-events': 'none',
      }),
    )
  }
  const sel = selectedShapes()
  for (const s of sel) {
    const node = shapesLayer.querySelector<SVGGElement>(`[data-id="${s.id}"]`)
    if (!node) continue
    const b = node.getBBox()
    const pad = 4
    overlay.append(
      el('rect', {
        x: b.x - pad,
        y: b.y - pad,
        width: b.width + pad * 2,
        height: b.height + pad * 2,
        fill: 'none',
        stroke: '#1e6fd9',
        'stroke-width': 1,
        'stroke-dasharray': '4 3',
        'pointer-events': 'none',
      }),
    )
  }
  if (sel.length === 1) {
    for (const hd of handlesOf(sel[0])) {
      overlay.append(
        el('circle', {
          cx: hd.x,
          cy: hd.y,
          r: 5 / Math.max(prefs.zoom, 0.5),
          fill: '#fff',
          stroke: '#1e6fd9',
          'stroke-width': 1.5,
          'data-handle': hd.key,
          class: 'handle',
        }),
      )
    }
  }
}

function updateHistoryButtons() {
  app.querySelector<HTMLButtonElement>('[data-act="undo"]')!.disabled = undoStack.length === 0
  app.querySelector<HTMLButtonElement>('[data-act="redo"]')!.disabled = redoStack.length === 0
}

// ───────────────────────── 右パネル ─────────────────────────

function section(title: string, ...children: HTMLElement[]) {
  const s = document.createElement('section')
  const h = document.createElement('h2')
  h.textContent = title
  s.append(h, ...children)
  return s
}

function field(label: string, input: HTMLElement) {
  const l = document.createElement('label')
  l.className = 'field'
  const span = document.createElement('span')
  span.textContent = label
  l.append(span, input)
  return l
}

function numInput(value: number, opts: { min: number; max: number; step: number }, onCommit: (v: number) => void) {
  const i = document.createElement('input')
  i.type = 'number'
  i.value = String(value)
  i.min = String(opts.min)
  i.max = String(opts.max)
  i.step = String(opts.step)
  i.addEventListener('change', () => {
    const v = Number(i.value)
    if (Number.isFinite(v)) onCommit(Math.min(opts.max, Math.max(opts.min, v)))
  })
  return i
}

function textInput(value: string, onCommit: (v: string) => void, id?: string) {
  const i = document.createElement('input')
  i.type = 'text'
  i.value = value
  if (id) i.id = id
  i.addEventListener('change', () => onCommit(i.value))
  i.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') i.blur()
  })
  return i
}

function selectInput<T extends string>(options: Record<T, string>, value: T, onCommit: (v: T) => void) {
  const s = document.createElement('select')
  for (const [k, label] of Object.entries(options) as [T, string][]) {
    const o = document.createElement('option')
    o.value = k
    o.textContent = label
    o.selected = k === value
    s.append(o)
  }
  s.addEventListener('change', () => onCommit(s.value as T))
  return s
}

function checkInput(value: boolean, onCommit: (v: boolean) => void, indeterminate = false) {
  const i = document.createElement('input')
  i.type = 'checkbox'
  i.checked = value
  i.indeterminate = indeterminate
  i.addEventListener('change', () => onCommit(i.checked))
  return i
}

function rangeInput(value: number, onInput: (v: number) => void) {
  const i = document.createElement('input')
  i.type = 'range'
  i.min = '0.1'
  i.max = '1'
  i.step = '0.05'
  i.value = String(value)
  i.addEventListener('input', () => onInput(Number(i.value)))
  return i
}

function button(label: string, onClick: () => void, cls = '') {
  const b = document.createElement('button')
  b.textContent = label
  if (cls) b.className = cls
  b.addEventListener('click', onClick)
  return b
}

function row(...children: HTMLElement[]) {
  const d = document.createElement('div')
  d.className = 'row'
  d.append(...children)
  return d
}

function note(text: string) {
  const p = document.createElement('p')
  p.className = 'note'
  p.textContent = text
  return p
}

const SIZE = { min: 10, max: 4000, step: SNAP }
const ROTATIONS = { '0': '0°', '45': '45°', '90': '90°', '135': '135°', '180': '180°', '225': '225°', '270': '270°', '315': '315°' }
const SYMBOL_NAMES = Object.fromEntries(SYMBOL_KINDS.map((k) => [k, SYMBOLS[k].name])) as Record<SymbolKind, string>

function renderPanel() {
  panel.replaceChildren()
  const sel = selectedShapes()
  if (sel.length === 1) {
    panel.append(selectedPanel(sel[0]))
    return
  }
  if (sel.length > 1) {
    panel.append(multiPanel(sel))
    return
  }
  const t = toolDefaultsPanel()
  if (t) panel.append(t)
  panel.append(mapPanel(), underlayPanel(), helpPanel())
}

function gmField(shapes: Shape[]) {
  const all = shapes.every((s) => s.gm)
  const some = shapes.some((s) => s.gm)
  return field('GMのみ', checkInput(all, (v) => updateSelected({ gm: v }), some && !all))
}

function actionRows() {
  return [
    row(
      button('複製', duplicateSelected),
      button('コピー', copySelected),
      button('最前面', () => reorderSelected(true)),
      button('最背面', () => reorderSelected(false)),
    ),
    row(button('削除', deleteSelected, 'danger')),
  ]
}

function multiPanel(sel: Shape[]): HTMLElement {
  return section(
    `${sel.length}個を選択中`,
    gmField(sel),
    note('ドラッグや矢印キーでまとめて動かせます。'),
    ...actionRows(),
  )
}

function toolDefaultsPanel(): HTMLElement | null {
  switch (tool) {
    case 'opening':
      return section(
        '開口の種類',
        field('種類', selectInput(OPENING_NAMES, defaults.openingStyle, (v) => (defaults.openingStyle = v))),
        note('壁の上をなぞるように引くと、その部分が出入口になります。'),
      )
    case 'rect':
      return section(
        '四角の設定',
        field('塗り', selectInput({ white: '白', gray: 'グレー' }, defaults.rectFill, (v) => (defaults.rectFill = v))),
        field('角を丸く', checkInput(defaults.rectRounded, (v) => (defaults.rectRounded = v))),
      )
    case 'area':
      return section(
        '床塗りの設定',
        field('模様', selectInput(AREA_NAMES, defaults.areaPattern, (v) => (defaults.areaPattern = v))),
        field('枠線', checkInput(defaults.areaBorder, (v) => (defaults.areaBorder = v))),
        note('床塗りは常に一番下に描かれるので、壁や家具の上から塗っても隠れません。'),
      )
    case 'circle':
      return section(
        '円の設定',
        field('線', selectInput(LINE_STYLE_NAMES, defaults.circleStyle, (v) => (defaults.circleStyle = v))),
      )
    case 'line':
      return section(
        '線の設定',
        field('線', selectInput(LINE_STYLE_NAMES, defaults.lineStyle, (v) => (defaults.lineStyle = v))),
        field('太さ', numInput(defaults.lineWidth, { min: 0.5, max: 10, step: 0.5 }, (v) => (defaults.lineWidth = v))),
      )
    case 'label':
      return section(
        '文字の設定',
        field('大きさ', numInput(defaults.labelSize, { min: 8, max: 72, step: 1 }, (v) => (defaults.labelSize = v))),
      )
    case 'marker':
      return section(
        '番号の設定',
        field('大きさ', numInput(defaults.markerSize, { min: 12, max: 80, step: 2 }, (v) => (defaults.markerSize = v))),
        note(`次に置く番号：${nextMarkerNum()}（置いた後に右のパネルで変更できます）`),
      )
    default:
      if (tool.startsWith('sym-')) {
        const def = SYMBOLS[tool.slice(4) as SymbolKind]
        return section(
          `${def.name}の設定`,
          field(
            '回転',
            selectInput(ROTATIONS, String(defaults.symbolRotation) as keyof typeof ROTATIONS, (v) => {
              defaults.symbolRotation = Number(v)
            }),
          ),
          field('左右反転', checkInput(defaults.symbolFlip, (v) => (defaults.symbolFlip = v))),
          field(
            '大きさ（倍）',
            numInput(defaults.symbolScale, { min: 0.25, max: 5, step: 0.25 }, (v) => (defaults.symbolScale = v)),
          ),
          note(
            def.inWall
              ? '壁の線の上をクリックして置きます。縦の壁には回転 90°。開く向きは回転と左右反転で変えられます。'
              : 'クリックした位置に置きます。',
          ),
        )
      }
      return null
  }
}

function mapPanel(): HTMLElement {
  return section(
    'マップ設定',
    field('名前', textInput(doc.title, (v) => commit(() => (doc.title = v.trim() || '無題のマップ')))),
    field('幅（マス）', numInput(doc.cols, { min: 5, max: 200, step: 1 }, (v) => commit(() => (doc.cols = Math.round(v))))),
    field('高さ（マス）', numInput(doc.rows, { min: 5, max: 200, step: 1 }, (v) => commit(() => (doc.rows = Math.round(v))))),
    field(
      'マス目を表示',
      checkInput(prefs.showGrid, (v) => {
        prefs.showGrid = v
        savePrefs()
        render()
      }),
    ),
    field(
      '1マスの長さ',
      numInput(doc.scale.value, { min: 0.01, max: 10000, step: 0.5 }, (v) => commit(() => (doc.scale = { ...doc.scale, value: v }))),
    ),
    field('単位', textInput(doc.scale.unit, (v) => commit(() => (doc.scale = { ...doc.scale, unit: v.trim() || 'm' })))),
    field('縮尺を表示', checkInput(doc.scale.show, (v) => commit(() => (doc.scale = { ...doc.scale, show: v })))),
    field('方位（N）を表示', checkInput(doc.compass, (v) => commit(() => (doc.compass = v)))),
    row(
      button('このマップを複製', () => addMap({ ...structuredClone(doc), title: `${doc.title} のコピー` })),
      button('サンプルを追加', () => addMap(sampleDoc())),
    ),
    row(button('このマップを削除', deleteCurrentMap, 'danger')),
  )
}

function deleteCurrentMap() {
  if (!confirm(`「${doc.title}」を削除しますか？この操作は元に戻せません。`)) return
  deleteMap(mapId)
  const rest = listMaps()
  if (rest.length) switchMap(rest[0].id)
  else addMap(emptyDoc('マップ 1'))
}

function setUnderlay(u: Underlay | null) {
  if (!saveUnderlay(mapId, u)) {
    alert('下絵が大きすぎて保存できませんでした。小さめの画像を使ってください。（表示はこのまま使えます）')
  }
  underlay = u
}

function underlayPanel(): HTMLElement {
  if (!underlay) {
    return section(
      '下絵',
      note('画像を半透明で敷いて、なぞって描けます。下絵は画面にだけ表示され、出力には含まれません。'),
      row(button('画像を読み込む', () => imageInput.click())),
    )
  }
  const u = underlay
  const ratio = u.h / u.w
  const upd = (patch: Partial<Underlay>, rerender = true) => {
    setUnderlay({ ...u, ...patch })
    render()
    if (rerender) renderPanel()
  }
  return section(
    '下絵',
    field('表示', checkInput(u.visible, (v) => upd({ visible: v }))),
    field('濃さ', rangeInput(u.opacity, (v) => upd({ opacity: v }, false))),
    field('幅（px）', numInput(Math.round(u.w), { min: 20, max: 8000, step: 10 }, (v) => upd({ w: v, h: v * ratio }))),
    field('X（px）', numInput(Math.round(u.x), { min: -8000, max: 8000, step: 10 }, (v) => upd({ x: v }))),
    field('Y（px）', numInput(Math.round(u.y), { min: -8000, max: 8000, step: 10 }, (v) => upd({ y: v }))),
    row(
      button('差し替え', () => imageInput.click()),
      button('下絵を外す', () => {
        setUnderlay(null)
        refresh()
      }, 'danger'),
    ),
  )
}

function helpPanel(): HTMLElement {
  return section(
    '操作のヒント',
    note('V 選択 / W 壁 / R 部屋 / D 開口 / T 文字 / F 床塗り / B 四角 / C 円 / L 線 / N 番号'),
    note('Ctrl+Z 元に戻す、Ctrl+Y やり直し、Ctrl+C/X/V コピー・切り取り・貼り付け、Ctrl+D 複製、Ctrl+A 全選択、Delete 削除、矢印キーで微調整、Esc で選択ツールへ。'),
    note('「GMのみ」にした図形は、上の「プレイヤー用」をオンにすると画面と出力から隠れます。'),
    note('Ctrl+ホイールで拡大縮小。マップはこのブラウザに自動保存されます。'),
  )
}

function selectedPanel(s: Shape): HTMLElement {
  const fields: HTMLElement[] = []
  switch (s.type) {
    case 'wall': {
      const len = Math.hypot(s.x2 - s.x1, s.y2 - s.y1) / GRID
      fields.push(note(`長さ ${Math.round(len * 10) / 10} マス。両端の青い丸で伸び縮みできます。`))
      break
    }
    case 'opening':
      fields.push(field('種類', selectInput(OPENING_NAMES, s.style, (v) => updateSelected({ style: v }))))
      break
    case 'line':
      fields.push(
        field('線', selectInput(LINE_STYLE_NAMES, s.style, (v) => updateSelected({ style: v }))),
        field('太さ', numInput(s.width, { min: 0.5, max: 10, step: 0.5 }, (v) => updateSelected({ width: v }))),
      )
      break
    case 'rect':
      fields.push(
        field('塗り', selectInput({ white: '白', gray: 'グレー' }, s.fill, (v) => updateSelected({ fill: v }))),
        field('角を丸く', checkInput(s.rounded, (v) => updateSelected({ rounded: v }))),
        field('幅（px）', numInput(s.w, SIZE, (v) => updateSelected({ w: v }))),
        field('高さ（px）', numInput(s.h, SIZE, (v) => updateSelected({ h: v }))),
      )
      break
    case 'area':
      fields.push(
        field('模様', selectInput(AREA_NAMES, s.pattern, (v) => updateSelected({ pattern: v }))),
        field('枠線', checkInput(s.border, (v) => updateSelected({ border: v }))),
        field('幅（px）', numInput(s.w, SIZE, (v) => updateSelected({ w: v }))),
        field('高さ（px）', numInput(s.h, SIZE, (v) => updateSelected({ h: v }))),
      )
      break
    case 'circle':
      fields.push(
        field('線', selectInput(LINE_STYLE_NAMES, s.style, (v) => updateSelected({ style: v }))),
        field('半径（px）', numInput(s.r, { min: 5, max: 4000, step: 5 }, (v) => updateSelected({ r: v }))),
      )
      break
    case 'label':
      fields.push(
        field('文字', textInput(s.text, (v) => updateSelected({ text: v }), 'label-text')),
        field('大きさ', numInput(s.size, { min: 8, max: 72, step: 1 }, (v) => updateSelected({ size: v }))),
      )
      break
    case 'marker':
      fields.push(
        field('番号', textInput(s.num, (v) => updateSelected({ num: v.trim().slice(0, 4) || '?' }))),
        field('大きさ', numInput(s.size, { min: 12, max: 80, step: 2 }, (v) => updateSelected({ size: v }))),
      )
      break
    case 'symbol':
      fields.push(
        field('種類', selectInput(SYMBOL_NAMES, s.kind, (v) => updateSelected({ kind: v }))),
        field('大きさ（px）', numInput(s.size, { min: 10, max: 400, step: 5 }, (v) => updateSelected({ size: v }))),
        field(
          '回転',
          selectInput(ROTATIONS, String(((s.rotation % 360) + 360) % 360) as keyof typeof ROTATIONS, (v) =>
            updateSelected({ rotation: Number(v) }),
          ),
        ),
        field('左右反転', checkInput(!!s.flip, (v) => updateSelected({ flip: v }))),
        row(button('90° 回転', () => updateSelected({ rotation: (s.rotation + 90) % 360 }))),
      )
      break
  }
  return section(`選択中：${SHAPE_NAMES[s.type]}`, ...fields, gmField([s]), ...actionRows())
}

// ───────────────────────── マウス操作 ─────────────────────────

function svgPoint(e: PointerEvent | MouseEvent): Pt {
  const pt = svg.createSVGPoint()
  pt.x = e.clientX
  pt.y = e.clientY
  const p = pt.matrixTransform(svg.getScreenCTM()!.inverse())
  return { x: p.x, y: p.y }
}

function snap(p: Pt): Pt {
  return { x: Math.round(p.x / SNAP) * SNAP, y: Math.round(p.y / SNAP) * SNAP }
}

svg.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return
  const raw = svgPoint(e)
  const p = snap(raw)
  const target = e.target as Element

  if (tool === 'select') {
    const handle = target.closest('[data-handle]')
    const single = selected.length === 1 ? findShape(selected[0]) : undefined
    if (handle && single) {
      begin()
      drag = { kind: 'handle', id: single.id, key: handle.getAttribute('data-handle')!, orig: single }
    } else {
      const node = target.closest('#layer-shapes [data-id]')
      const hit = findShape(node?.getAttribute('data-id'))
      if (hit && e.shiftKey) {
        selected = selected.includes(hit.id) ? selected.filter((id) => id !== hit.id) : [...selected, hit.id]
        refresh()
        return
      }
      if (hit) {
        if (!selected.includes(hit.id)) selected = [hit.id]
        begin()
        drag = { kind: 'move', start: p, origs: selectedShapes() }
      } else {
        drag = { kind: 'marquee', start: raw, cur: raw, base: e.shiftKey ? selected : [] }
        if (!e.shiftKey) selected = []
      }
      refresh()
    }
  } else if (tool === 'label') {
    const s: Shape = { id: newId(), type: 'label', x: p.x, y: p.y, text: '部屋名', size: defaults.labelSize }
    selected = [s.id]
    setToolOnly('select')
    commit(() => doc.shapes.push(s))
    const input = panel.querySelector<HTMLInputElement>('#label-text')
    input?.focus()
    input?.select()
    return
  } else if (tool === 'marker') {
    const s: Shape = { id: newId(), type: 'marker', x: p.x, y: p.y, num: nextMarkerNum(), size: defaults.markerSize }
    commit(() => doc.shapes.push(s))
    return
  } else if (tool.startsWith('sym-')) {
    const kind = tool.slice(4) as SymbolKind
    const def = SYMBOLS[kind]
    const s: Shape = {
      id: newId(),
      type: 'symbol',
      kind,
      x: p.x,
      y: p.y,
      size: Math.round(def.size * defaults.symbolScale),
      rotation: defaults.symbolRotation,
      flip: defaults.symbolFlip,
      ...(def.gm ? { gm: true } : {}),
    }
    commit(() => doc.shapes.push(s))
    return
  } else {
    drag = { kind: 'draw', start: p }
    draft = makeDraft(p, p, e.shiftKey)
    renderOverlay()
  }
  svg.setPointerCapture(e.pointerId)
})

svg.addEventListener('pointermove', (e) => {
  const raw = svgPoint(e)
  const p = snap(raw)
  cursorDot.setAttribute('cx', String(p.x))
  cursorDot.setAttribute('cy', String(p.y))
  cursorDot.setAttribute('visibility', tool === 'select' && !drag ? 'hidden' : 'visible')
  statusEl.textContent = `X ${p.x / GRID} / Y ${p.y / GRID}（マス）`
  if (!drag) return

  if (drag.kind === 'move') {
    const dx = p.x - drag.start.x
    const dy = p.y - drag.start.y
    for (const o of drag.origs) replaceShape(moveShape(o, dx, dy))
    render()
  } else if (drag.kind === 'handle') {
    const o = drag.orig
    let q = p
    if (!e.shiftKey && (o.type === 'wall' || o.type === 'opening' || o.type === 'line')) {
      const [ax, ay] = drag.key === 'p1' ? [o.x2, o.y2] : [o.x1, o.y1]
      q = constrainOrtho(ax, ay, p.x, p.y)
    }
    replaceShape(applyHandle(o, drag.key, q.x, q.y))
    render()
  } else if (drag.kind === 'marquee') {
    drag.cur = raw
    renderOverlay()
  } else {
    draft = makeDraft(drag.start, p, e.shiftKey)
    renderOverlay()
  }
})

function shapesInRect(r: { x: number; y: number; w: number; h: number }): string[] {
  const ids: string[] = []
  for (const node of shapesLayer.querySelectorAll<SVGGElement>(':scope > [data-id]')) {
    const b = node.getBBox()
    if (b.x >= r.x && b.y >= r.y && b.x + b.width <= r.x + r.w && b.y + b.height <= r.y + r.h) {
      ids.push(node.getAttribute('data-id')!)
    }
  }
  return ids
}

function finishDrag() {
  if (!drag) return
  const d = drag
  drag = null
  if (d.kind === 'draw') {
    const made = draft.filter((s) => !isDegenerate(s))
    draft = []
    if (made.length) commit(() => doc.shapes.push(...made))
    else renderOverlay()
  } else if (d.kind === 'marquee') {
    const r = normRect({ x: d.start.x, y: d.start.y, w: d.cur.x - d.start.x, h: d.cur.y - d.start.y })
    const hits = r.w > 2 || r.h > 2 ? shapesInRect(r) : []
    selected = [...new Set([...d.base, ...hits])]
    refresh()
  } else {
    if (d.kind === 'handle') {
      const s = findShape(d.id)
      if (s && isDegenerate(s)) replaceShape(d.orig)
    }
    end()
    refresh()
  }
}

svg.addEventListener('pointerup', finishDrag)
svg.addEventListener('pointercancel', finishDrag)
svg.addEventListener('pointerleave', () => {
  if (!drag) cursorDot.setAttribute('visibility', 'hidden')
})

stage.addEventListener(
  'wheel',
  (e) => {
    if (!e.ctrlKey && !e.metaKey) return
    e.preventDefault()
    setZoom(e.deltaY < 0 ? 1 : -1)
  },
  { passive: false },
)

function setZoom(dir: number) {
  const i = ZOOMS.findIndex((z) => z >= prefs.zoom)
  const idx = Math.min(ZOOMS.length - 1, Math.max(0, (i < 0 ? ZOOMS.length - 1 : i) + dir))
  prefs.zoom = ZOOMS[idx]
  savePrefs()
  render()
}

// ───────────────────────── キーボード ─────────────────────────

window.addEventListener('keydown', (e) => {
  const inField = (e.target as Element).closest('input, select, textarea')
  if (inField) {
    if (e.key === 'Escape') (e.target as HTMLElement).blur()
    return
  }
  const mod = e.ctrlKey || e.metaKey
  const k = e.key.toLowerCase()
  if (mod && k === 'z') {
    e.preventDefault()
    if (e.shiftKey) redo()
    else undo()
  } else if (mod && k === 'y') {
    e.preventDefault()
    redo()
  } else if (mod && k === 'd') {
    e.preventDefault()
    duplicateSelected()
  } else if (mod && k === 'c') {
    copySelected()
  } else if (mod && k === 'x') {
    copySelected()
    deleteSelected()
  } else if (mod && k === 'v') {
    e.preventDefault()
    paste()
  } else if (mod && k === 'a') {
    e.preventDefault()
    setToolOnly('select')
    selected = sortedShapes(doc, prefs.player).map((s) => s.id)
    refresh()
  } else if (e.key === 'Delete' || e.key === 'Backspace') {
    if (selected.length) {
      e.preventDefault()
      deleteSelected()
    }
  } else if (e.key.startsWith('Arrow') && selected.length) {
    e.preventDefault()
    const step = e.shiftKey ? GRID : SNAP
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key]
    const sel = selectedShapes()
    if (d) commit(() => sel.forEach((s) => replaceShape(moveShape(s, d[0], d[1]))))
  } else if (e.key === 'Escape') {
    drag = null
    selected = []
    setTool('select')
  } else if (!mod && !e.altKey) {
    const t = ALL_TOOLS.find((t) => t.key === k)
    if (t) setTool(t.id)
  }
})

// ───────────────────────── ファイル・書き出し・印刷 ─────────────────────────

function download(blob: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

function fileBase() {
  const safe = doc.title.replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 40) || 'map'
  return prefs.player ? `${safe}_プレイヤー用` : safe
}

function exportOptions() {
  return { grid: prefs.exportGrid, player: prefs.player }
}

function exportPng() {
  const { svg: text, w, h } = buildExportSvg(doc, exportOptions())
  const scale = 2
  const img = new Image()
  img.onload = () => {
    const canvas = document.createElement('canvas')
    canvas.width = w * scale
    canvas.height = h * scale
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    canvas.toBlob((b) => b && download(b, `${fileBase()}.png`), 'image/png')
  }
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(text)
}

function exportSvg() {
  const { svg: text } = buildExportSvg(doc, exportOptions())
  download(new Blob([text], { type: 'image/svg+xml' }), `${fileBase()}.svg`)
}

function printMap() {
  const { svg: text, w, h } = buildExportSvg(doc, exportOptions())
  const landscape = w >= h
  const frame = document.createElement('iframe')
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'
  document.body.append(frame)
  const d = frame.contentDocument!
  d.open()
  d.write(`<!doctype html><html><head><meta charset="utf-8"><title>${doc.title.replace(/</g, '&lt;')}</title>
<style>
@page { size: A4 ${landscape ? 'landscape' : 'portrait'}; margin: 10mm; }
html, body { margin: 0; height: 100%; }
body { display: flex; align-items: center; justify-content: center; }
svg { max-width: 100%; max-height: 100%; width: auto; height: auto; }
</style></head><body>${text}</body></html>`)
  d.close()
  const svgEl = d.querySelector('svg')
  if (svgEl) {
    svgEl.removeAttribute('width')
    svgEl.removeAttribute('height')
    svgEl.style.width = landscape ? '100%' : 'auto'
    svgEl.style.height = landscape ? 'auto' : '100%'
  }
  setTimeout(() => {
    frame.contentWindow?.focus()
    frame.contentWindow?.print()
    setTimeout(() => frame.remove(), 1000)
  }, 100)
}

fileInput.addEventListener('change', async () => {
  const f = fileInput.files?.[0]
  fileInput.value = ''
  if (!f) return
  try {
    const next = validateDoc(JSON.parse(await f.text()))
    if (!next) throw new Error('形式が違います')
    if (next.title === '無題のマップ') next.title = f.name.replace(/\.json$/i, '')
    addMap(next)
  } catch {
    alert('マップファイルを読み込めませんでした。このアプリで保存した .json ファイルを選んでください。')
  }
})

imageInput.addEventListener('change', () => {
  const f = imageInput.files?.[0]
  imageInput.value = ''
  if (!f) return
  const url = URL.createObjectURL(f)
  const img = new Image()
  img.onload = () => {
    URL.revokeObjectURL(url)
    // 保存容量を抑えるため長辺 1600px の JPEG に縮小する
    const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight))
    const c = document.createElement('canvas')
    c.width = Math.round(img.naturalWidth * k)
    c.height = Math.round(img.naturalHeight * k)
    const ctx = c.getContext('2d')!
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, c.width, c.height)
    ctx.drawImage(img, 0, 0, c.width, c.height)
    const mapW = doc.cols * GRID
    const mapH = doc.rows * GRID
    const fit = Math.min(mapW / c.width, mapH / c.height)
    setUnderlay({
      data: c.toDataURL('image/jpeg', 0.85),
      x: 0,
      y: 0,
      w: Math.round(c.width * fit),
      h: Math.round(c.height * fit),
      opacity: 0.4,
      visible: true,
    })
    refresh()
  }
  img.onerror = () => {
    URL.revokeObjectURL(url)
    alert('画像を読み込めませんでした。')
  }
  img.src = url
})

const actions: Record<string, () => void> = {
  'new-map': () => addMap(emptyDoc(`マップ ${listMaps().length + 1}`, doc.cols, doc.rows)),
  open: () => fileInput.click(),
  save: () => download(new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' }), `${fileBase()}.json`),
  undo,
  redo,
  png: exportPng,
  svg: exportSvg,
  print: printMap,
  'zoom-in': () => setZoom(1),
  'zoom-out': () => setZoom(-1),
}

app.addEventListener('click', (e) => {
  const b = (e.target as Element).closest<HTMLElement>('[data-act]')
  if (b) actions[b.dataset.act!]?.()
})

mapSelect.addEventListener('change', () => switchMap(mapSelect.value))

exportGrid.checked = prefs.exportGrid
exportGrid.addEventListener('change', () => {
  prefs.exportGrid = exportGrid.checked
  savePrefs()
})

playerView.checked = prefs.player
playerView.addEventListener('change', () => {
  prefs.player = playerView.checked
  savePrefs()
  selected = selected.filter((id) => !(prefs.player && findShape(id)?.gm))
  refresh()
})

// 別のタブでマップ一覧が変わったときに追従
window.addEventListener('storage', (e) => {
  if (e.key?.endsWith(':maps')) renderMapSelect()
  if (e.key === `trpg-map-maker:map:${mapId}` && !pending && !drag) {
    const next = loadMap(mapId)
    if (next) {
      doc = next
      refresh()
    }
  }
})

renderMapSelect()
updateHistoryButtons()
refresh()
