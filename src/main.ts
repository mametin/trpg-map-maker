import './style.css'

const GRID = 20 // 1マスのピクセル数
const COLS = 40
const ROWS = 28

const SVG_NS = 'http://www.w3.org/2000/svg'

type Tool = { id: string; label: string; ready: boolean }

const tools: Tool[] = [
  { id: 'select', label: '選択', ready: false },
  { id: 'wall', label: '壁', ready: false },
  { id: 'door', label: '開口', ready: false },
  { id: 'label', label: '文字', ready: false },
  { id: 'rect', label: '四角', ready: false },
  { id: 'circle', label: '円', ready: false },
]

function el<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number>,
): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG_NS, tag)
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v))
  return node
}

function buildCanvas(): SVGSVGElement {
  const w = COLS * GRID
  const h = ROWS * GRID
  const svg = el('svg', {
    id: 'canvas',
    viewBox: `0 0 ${w} ${h}`,
    width: w,
    height: h,
  })

  const defs = el('defs', {})
  const pattern = el('pattern', {
    id: 'grid',
    width: GRID,
    height: GRID,
    patternUnits: 'userSpaceOnUse',
  })
  pattern.append(el('path', { d: `M ${GRID} 0 L 0 0 0 ${GRID}`, class: 'grid-line' }))
  defs.append(pattern)
  svg.append(defs)

  svg.append(el('rect', { x: 0, y: 0, width: w, height: h, fill: '#fff' }))
  svg.append(el('rect', { x: 0, y: 0, width: w, height: h, fill: 'url(#grid)', class: 'grid' }))
  svg.append(el('g', { id: 'layer-shapes' }))

  // カーソル位置のマス目を表示
  const cursor = el('circle', { r: 3, class: 'cursor', visibility: 'hidden' })
  svg.append(cursor)
  svg.addEventListener('pointermove', (e) => {
    const pt = toGrid(svg, e)
    cursor.setAttribute('cx', String(pt.x * GRID))
    cursor.setAttribute('cy', String(pt.y * GRID))
    cursor.setAttribute('visibility', 'visible')
    status.textContent = `X ${pt.x} / Y ${pt.y}`
  })
  svg.addEventListener('pointerleave', () => cursor.setAttribute('visibility', 'hidden'))
  return svg
}

function toGrid(svg: SVGSVGElement, e: PointerEvent) {
  const rect = svg.getBoundingClientRect()
  const sx = (e.clientX - rect.left) * ((COLS * GRID) / rect.width)
  const sy = (e.clientY - rect.top) * ((ROWS * GRID) / rect.height)
  return { x: Math.round(sx / GRID), y: Math.round(sy / GRID) }
}

const app = document.querySelector<HTMLDivElement>('#app')!
app.innerHTML = `
  <header class="topbar">
    <h1>TRPG マップメーカー</h1>
    <span class="version">v0.1（土台）</span>
  </header>
  <div class="body">
    <nav class="toolbar" aria-label="ツール"></nav>
    <main class="stage"></main>
  </div>
  <footer class="statusbar"><span id="status">X - / Y -</span></footer>
`

const toolbar = app.querySelector<HTMLElement>('.toolbar')!
for (const t of tools) {
  const b = document.createElement('button')
  b.textContent = t.label
  b.disabled = !t.ready
  b.title = t.ready ? t.label : `${t.label}（準備中）`
  toolbar.append(b)
}

const status = app.querySelector<HTMLSpanElement>('#status')!
app.querySelector('.stage')!.append(buildCanvas())
