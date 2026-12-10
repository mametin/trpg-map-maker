import './style.css'
import {
  GRID,
  SNAP,
  LINE_STYLE_NAMES,
  OPENING_NAMES,
  SHAPE_NAMES,
  SYMBOL_NAMES,
  newId,
} from './types'
import type { Fill, LineStyle, MapDoc, OpeningStyle, Shape, SymbolKind } from './types'
import { applyHandle, constrainOrtho, handlesOf, isDegenerate, moveShape, normRect } from './geometry'
import { buildExportSvg, el, gridPattern, renderShape, sortedShapes } from './render'
import { sampleDoc } from './sample'
import { toolIcon } from './icons'

// ───────────────────────── ツール定義 ─────────────────────────

type ToolId =
  | 'select'
  | 'wall'
  | 'room'
  | 'opening'
  | 'label'
  | 'rect'
  | 'circle'
  | 'line'
  | `sym-${SymbolKind}`

interface ToolDef {
  id: ToolId
  label: string
  key?: string
  hint: string
}

const TOOL_GROUPS: { title: string; tools: ToolDef[] }[] = [
  {
    title: '基本',
    tools: [
      { id: 'select', label: '選択', key: 'v', hint: 'クリックで選択、ドラッグで移動。青い丸をドラッグで変形。Delete で削除。' },
    ],
  },
  {
    title: '間取り',
    tools: [
      { id: 'wall', label: '壁', key: 'w', hint: 'ドラッグで壁を引きます（Shift で斜めも可）。' },
      { id: 'room', label: '部屋', key: 'r', hint: 'ドラッグで四角い部屋（壁4本）を作ります。' },
      { id: 'opening', label: '開口', key: 'd', hint: '壁の上をドラッグして出入口・シャッター・窓を作ります。' },
      { id: 'label', label: '文字', key: 't', hint: 'クリックした位置に部屋名などの文字を置きます。' },
    ],
  },
  {
    title: '部品',
    tools: [
      { id: 'rect', label: '四角', key: 'b', hint: 'ドラッグで机・機材などの四角を描きます。' },
      { id: 'circle', label: '円', key: 'c', hint: '中心からドラッグして円を描きます。' },
      { id: 'line', label: '線', key: 'l', hint: 'ドラッグで線を引きます（道路・配管など）。Shift で斜めも可。' },
    ],
  },
  {
    title: '記号',
    tools: (Object.keys(SYMBOL_NAMES) as SymbolKind[]).map((k) => ({
      id: `sym-${k}` as ToolId,
      label: SYMBOL_NAMES[k],
      hint: `クリックした位置に「${SYMBOL_NAMES[k]}」記号を置きます。`,
    })),
  },
]
const ALL_TOOLS = TOOL_GROUPS.flatMap((g) => g.tools)

// ───────────────────────── 状態 ─────────────────────────

const STORAGE_KEY = 'trpg-map-maker:doc'
const PREF_KEY = 'trpg-map-maker:prefs'
const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3]

const defaults = {
  openingStyle: 'gap' as OpeningStyle,
  rectFill: 'white' as Fill,
  rectRounded: false,
  circleStyle: 'solid' as LineStyle,
  lineStyle: 'solid' as LineStyle,
  lineWidth: 1.5,
  labelSize: 13,
  symbolSize: 30,
}

const prefs = loadPrefs()
let doc: MapDoc = loadDoc()
let selectedId: string | null = null
let tool: ToolId = 'select'
let draft: Shape[] = []

type Pt = { x: number; y: number }
type Drag =
  | { kind: 'move'; id: string; start: Pt; orig: Shape }
  | { kind: 'handle'; id: string; key: string; orig: Shape }
  | { kind: 'draw'; start: Pt }
let drag: Drag | null = null

function emptyDoc(cols = 40, rows = 28): MapDoc {
  return { version: 1, cols, rows, shapes: [] }
}

function validateDoc(raw: unknown): MapDoc | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Partial<MapDoc>
  if (!Array.isArray(o.shapes)) return null
  const known = Object.keys(SHAPE_NAMES)
  const shapes = o.shapes
    .filter((s): s is Shape => !!s && typeof s === 'object' && known.includes((s as Shape).type))
    .map((s) => ({ ...s, id: typeof s.id === 'string' ? s.id : newId() }))
  const clamp = (v: unknown, d: number) => (typeof v === 'number' && v >= 5 && v <= 200 ? Math.round(v) : d)
  return { version: 1, cols: clamp(o.cols, 40), rows: clamp(o.rows, 28), shapes }
}

function loadDoc(): MapDoc {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved) return validateDoc(JSON.parse(saved)) ?? sampleDoc()
  } catch {
    /* 壊れたデータは無視 */
  }
  return sampleDoc()
}

function loadPrefs(): { zoom: number; showGrid: boolean; exportGrid: boolean } {
  const d = { zoom: 1, showGrid: true, exportGrid: false }
  try {
    return { ...d, ...JSON.parse(localStorage.getItem(PREF_KEY) ?? '{}') }
  } catch {
    return d
  }
}

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(doc))
    localStorage.setItem(PREF_KEY, JSON.stringify(prefs))
    savedAt.textContent = `自動保存 ${new Date().toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' })}`
  } catch {
    savedAt.textContent = '自動保存できませんでした'
  }
}

// ───────────────────────── 履歴（元に戻す） ─────────────────────────

const undoStack: string[] = []
const redoStack: string[] = []
let pending: string | null = null

function begin() {
  pending = JSON.stringify(doc)
}

function end() {
  if (pending !== null && pending !== JSON.stringify(doc)) {
    undoStack.push(pending)
    if (undoStack.length > 300) undoStack.shift()
    redoStack.length = 0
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
  if (selectedId && !findShape(selectedId)) selectedId = null
  persist()
  updateHistoryButtons()
  refresh()
}

// ───────────────────────── 図形操作 ─────────────────────────

function findShape(id: string | null): Shape | undefined {
  return id ? doc.shapes.find((s) => s.id === id) : undefined
}

function replaceShape(s: Shape) {
  doc.shapes = doc.shapes.map((x) => (x.id === s.id ? s : x))
}

function updateSelected(patch: Partial<Shape>) {
  const s = findShape(selectedId)
  if (!s) return
  commit(() => replaceShape({ ...s, ...patch } as Shape))
}

function deleteSelected() {
  if (!selectedId) return
  const id = selectedId
  selectedId = null
  commit(() => (doc.shapes = doc.shapes.filter((s) => s.id !== id)))
}

function duplicateSelected() {
  const s = findShape(selectedId)
  if (!s) return
  const copy = { ...moveShape(s, GRID, GRID), id: newId() }
  selectedId = copy.id
  commit(() => doc.shapes.push(copy))
}

function reorderSelected(toFront: boolean) {
  const s = findShape(selectedId)
  if (!s) return
  commit(() => {
    const rest = doc.shapes.filter((x) => x.id !== s.id)
    doc.shapes = toFront ? [...rest, s] : [s, ...rest]
  })
}

function makeDraft(a: Pt, b: Pt, free: boolean): Shape[] {
  const end = free ? b : constrainOrtho(a.x, a.y, b.x, b.y)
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
      const r = normRect({ x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y })
      if (r.w === 0 || r.h === 0) return []
      const [x1, y1, x2, y2] = [r.x, r.y, r.x + r.w, r.y + r.h]
      return [
        [x1, y1, x2, y1],
        [x2, y1, x2, y2],
        [x2, y2, x1, y2],
        [x1, y2, x1, y1],
      ].map(([p, q, r2, s]) => ({ id: newId(), type: 'wall', x1: p, y1: q, x2: r2, y2: s }))
    }
    case 'rect':
      return [
        {
          id: newId(),
          type: 'rect',
          ...normRect({ x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y }),
          fill: defaults.rectFill,
          rounded: defaults.rectRounded,
        },
      ]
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
      <button data-act="new">新規</button>
      <button data-act="sample">サンプル</button>
      <button data-act="open">開く</button>
      <button data-act="save">保存</button>
      <span class="sep"></span>
      <button data-act="undo" title="Ctrl+Z">↶ 元に戻す</button>
      <button data-act="redo" title="Ctrl+Y">↷ やり直し</button>
      <span class="sep"></span>
      <label class="check"><input type="checkbox" id="export-grid"> マス目も出力</label>
      <button data-act="png" class="primary">PNG出力</button>
      <button data-act="svg">SVG出力</button>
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
`

const toolbar = app.querySelector<HTMLElement>('.toolbar')!
const stage = app.querySelector<HTMLElement>('.stage')!
const panel = app.querySelector<HTMLElement>('.panel')!
const statusEl = app.querySelector<HTMLElement>('#status')!
const hintEl = app.querySelector<HTMLElement>('#hint')!
const savedAt = app.querySelector<HTMLElement>('#saved')!
const zoomLabel = app.querySelector<HTMLElement>('#zoom-label')!
const fileInput = app.querySelector<HTMLInputElement>('#file')!
const exportGrid = app.querySelector<HTMLInputElement>('#export-grid')!

const svg = el('svg', { id: 'canvas' })
const bgRect = el('rect', { x: 0, y: 0, fill: '#fff' })
const gridRect = el('rect', { x: 0, y: 0, fill: 'url(#grid)', 'pointer-events': 'none' })
const shapesLayer = el('g', { id: 'layer-shapes' })
const overlay = el('g', { id: 'layer-overlay' })
const cursorDot = el('circle', { r: 3, fill: '#1e6fd9', 'pointer-events': 'none', visibility: 'hidden' })
svg.append(el('defs', {}, gridPattern()), bgRect, gridRect, shapesLayer, overlay, cursorDot)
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

function setTool(id: ToolId) {
  tool = id
  draft = []
  if (id !== 'select') selectedId = null
  refresh()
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
  zoomLabel.textContent = `${Math.round(prefs.zoom * 100)}%`
  shapesLayer.replaceChildren(...sortedShapes(doc).map(renderShape))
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
  const s = findShape(selectedId)
  if (!s) return
  const node = shapesLayer.querySelector<SVGGElement>(`[data-id="${s.id}"]`)
  if (!node) return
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
  for (const hd of handlesOf(s)) {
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

function checkInput(value: boolean, onCommit: (v: boolean) => void) {
  const i = document.createElement('input')
  i.type = 'checkbox'
  i.checked = value
  i.addEventListener('change', () => onCommit(i.checked))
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

const SIZE = { min: 10, max: 2000, step: SNAP }
const ROTATIONS = { '0': '0°', '45': '45°', '90': '90°', '135': '135°', '180': '180°', '225': '225°', '270': '270°', '315': '315°' }

function renderPanel() {
  panel.replaceChildren()
  const s = findShape(selectedId)
  if (s) {
    panel.append(selectedPanel(s))
    return
  }
  const t = toolDefaultsPanel()
  if (t) panel.append(t)
  panel.append(
    section(
      'マップ設定',
      field(
        '幅（マス）',
        numInput(doc.cols, { min: 5, max: 200, step: 1 }, (v) => commit(() => (doc.cols = Math.round(v)))),
      ),
      field(
        '高さ（マス）',
        numInput(doc.rows, { min: 5, max: 200, step: 1 }, (v) => commit(() => (doc.rows = Math.round(v)))),
      ),
      field(
        'マス目を表示',
        checkInput(prefs.showGrid, (v) => {
          prefs.showGrid = v
          persist()
          render()
        }),
      ),
    ),
    section(
      '操作のヒント',
      note('V 選択 / W 壁 / R 部屋 / D 開口 / T 文字 / B 四角 / C 円 / L 線'),
      note('Ctrl+Z 元に戻す、Ctrl+Y やり直し、Ctrl+D 複製、Delete 削除、矢印キーで微調整、Esc で選択ツールへ。'),
      note('Ctrl+ホイールで拡大縮小。内容はこのブラウザに自動保存されます。'),
    ),
  )
}

function toolDefaultsPanel(): HTMLElement | null {
  switch (tool) {
    case 'opening':
      return section(
        '開口の種類',
        field(
          '種類',
          selectInput(OPENING_NAMES, defaults.openingStyle, (v) => (defaults.openingStyle = v)),
        ),
        note('壁の上をなぞるように引くと、その部分が出入口になります。'),
      )
    case 'rect':
      return section(
        '四角の設定',
        field('塗り', selectInput({ white: '白', gray: 'グレー' }, defaults.rectFill, (v) => (defaults.rectFill = v))),
        field('角を丸く', checkInput(defaults.rectRounded, (v) => (defaults.rectRounded = v))),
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
        field(
          '太さ',
          numInput(defaults.lineWidth, { min: 0.5, max: 10, step: 0.5 }, (v) => (defaults.lineWidth = v)),
        ),
      )
    case 'label':
      return section(
        '文字の設定',
        field('大きさ', numInput(defaults.labelSize, { min: 8, max: 72, step: 1 }, (v) => (defaults.labelSize = v))),
      )
    default:
      if (tool.startsWith('sym-')) {
        return section(
          '記号の設定',
          field(
            '大きさ',
            numInput(defaults.symbolSize, { min: 10, max: 200, step: 5 }, (v) => (defaults.symbolSize = v)),
          ),
        )
      }
      return null
  }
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
    case 'circle':
      fields.push(
        field('線', selectInput(LINE_STYLE_NAMES, s.style, (v) => updateSelected({ style: v }))),
        field('半径（px）', numInput(s.r, { min: 5, max: 2000, step: 5 }, (v) => updateSelected({ r: v }))),
      )
      break
    case 'label': {
      const i = document.createElement('input')
      i.type = 'text'
      i.id = 'label-text'
      i.value = s.text
      i.addEventListener('focus', begin)
      i.addEventListener('input', () => {
        const cur = findShape(s.id)
        if (cur?.type !== 'label') return
        replaceShape({ ...cur, text: i.value })
        render()
      })
      i.addEventListener('blur', end)
      i.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') i.blur()
      })
      fields.push(
        field('文字', i),
        field('大きさ', numInput(s.size, { min: 8, max: 72, step: 1 }, (v) => updateSelected({ size: v }))),
      )
      break
    }
    case 'symbol':
      fields.push(
        field('種類', selectInput(SYMBOL_NAMES, s.kind, (v) => updateSelected({ kind: v }))),
        field('大きさ', numInput(s.size, { min: 10, max: 200, step: 5 }, (v) => updateSelected({ size: v }))),
        field(
          '回転',
          selectInput(ROTATIONS, String(s.rotation) as keyof typeof ROTATIONS, (v) =>
            updateSelected({ rotation: Number(v) }),
          ),
        ),
      )
      break
  }
  return section(
    `選択中：${SHAPE_NAMES[s.type]}`,
    ...fields,
    row(button('複製', duplicateSelected), button('最前面', () => reorderSelected(true)), button('最背面', () => reorderSelected(false))),
    row(button('削除', deleteSelected, 'danger')),
  )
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
  const p = snap(svgPoint(e))
  const target = e.target as Element

  if (tool === 'select') {
    const handle = target.closest('[data-handle]')
    const s = findShape(selectedId)
    if (handle && s) {
      begin()
      drag = { kind: 'handle', id: s.id, key: handle.getAttribute('data-handle')!, orig: s }
    } else {
      const node = target.closest('#layer-shapes [data-id]')
      const hit = findShape(node?.getAttribute('data-id') ?? null)
      selectedId = hit?.id ?? null
      if (hit) {
        begin()
        drag = { kind: 'move', id: hit.id, start: p, orig: hit }
      }
      refresh()
    }
  } else if (tool === 'label') {
    const s: Shape = { id: newId(), type: 'label', x: p.x, y: p.y, text: '部屋名', size: defaults.labelSize }
    commit(() => doc.shapes.push(s))
    selectedId = s.id
    setTool('select')
    const input = panel.querySelector<HTMLInputElement>('#label-text')
    input?.focus()
    input?.select()
    return
  } else if (tool.startsWith('sym-')) {
    const s: Shape = {
      id: newId(),
      type: 'symbol',
      kind: tool.slice(4) as SymbolKind,
      x: p.x,
      y: p.y,
      size: defaults.symbolSize,
      rotation: 0,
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
    replaceShape(moveShape(drag.orig, p.x - drag.start.x, p.y - drag.start.y))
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
  } else {
    draft = makeDraft(drag.start, p, e.shiftKey)
    renderOverlay()
  }
})

function finishDrag() {
  if (!drag) return
  if (drag.kind === 'draw') {
    const made = draft.filter((d) => !isDegenerate(d))
    draft = []
    if (made.length) commit(() => doc.shapes.push(...made))
    else renderOverlay()
  } else {
    const s = findShape(drag.id)
    if (s && isDegenerate(s)) replaceShape(drag.orig)
    end()
    refresh()
  }
  drag = null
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
  persist()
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
  } else if (e.key === 'Delete' || e.key === 'Backspace') {
    if (selectedId) {
      e.preventDefault()
      deleteSelected()
    }
  } else if (e.key.startsWith('Arrow') && selectedId) {
    e.preventDefault()
    const step = e.shiftKey ? GRID : SNAP
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key]
    const s = findShape(selectedId)
    if (d && s) commit(() => replaceShape(moveShape(s, d[0], d[1])))
  } else if (e.key === 'Escape') {
    if (drag?.kind === 'draw') {
      drag = null
      draft = []
    }
    selectedId = null
    setTool('select')
  } else if (!mod && !e.altKey) {
    const t = ALL_TOOLS.find((t) => t.key === k)
    if (t) setTool(t.id)
  }
})

// ───────────────────────── ファイル・書き出し ─────────────────────────

function download(blob: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

function stamp() {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`
}

function exportPng() {
  const { svg: text, w, h } = buildExportSvg(doc, prefs.exportGrid)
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
    canvas.toBlob((b) => b && download(b, `map-${stamp()}.png`), 'image/png')
  }
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(text)
}

function exportSvg() {
  const { svg: text } = buildExportSvg(doc, prefs.exportGrid)
  download(new Blob([text], { type: 'image/svg+xml' }), `map-${stamp()}.svg`)
}

fileInput.addEventListener('change', async () => {
  const f = fileInput.files?.[0]
  fileInput.value = ''
  if (!f) return
  try {
    const next = validateDoc(JSON.parse(await f.text()))
    if (!next) throw new Error('形式が違います')
    selectedId = null
    commit(() => (doc = next))
  } catch {
    alert('マップファイルを読み込めませんでした。このアプリで保存した .json ファイルを選んでください。')
  }
})

const actions: Record<string, () => void> = {
  new: () => {
    if (doc.shapes.length && !confirm('今のマップを消して新しく始めますか？（「元に戻す」で戻せます）')) return
    selectedId = null
    commit(() => (doc = emptyDoc(doc.cols, doc.rows)))
  },
  sample: () => {
    if (doc.shapes.length && !confirm('サンプルを読み込みますか？（「元に戻す」で今のマップに戻せます）')) return
    selectedId = null
    commit(() => (doc = sampleDoc()))
  },
  open: () => fileInput.click(),
  save: () => download(new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' }), `map-${stamp()}.json`),
  undo,
  redo,
  png: exportPng,
  svg: exportSvg,
  'zoom-in': () => setZoom(1),
  'zoom-out': () => setZoom(-1),
}

app.addEventListener('click', (e) => {
  const b = (e.target as Element).closest<HTMLElement>('[data-act]')
  if (b) actions[b.dataset.act!]?.()
})

exportGrid.checked = prefs.exportGrid
exportGrid.addEventListener('change', () => {
  prefs.exportGrid = exportGrid.checked
  persist()
})

updateHistoryButtons()
refresh()
