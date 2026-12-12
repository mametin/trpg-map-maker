import type { Shape } from './types'

export type Handle = { key: string; x: number; y: number }

export function moveShape(s: Shape, dx: number, dy: number): Shape {
  switch (s.type) {
    case 'wall':
    case 'opening':
    case 'line':
      return { ...s, x1: s.x1 + dx, y1: s.y1 + dy, x2: s.x2 + dx, y2: s.y2 + dy }
    case 'rect':
    case 'area':
    case 'image':
    case 'fog':
    case 'label':
    case 'marker':
    case 'symbol':
      return { ...s, x: s.x + dx, y: s.y + dy }
    case 'circle':
      return { ...s, cx: s.cx + dx, cy: s.cy + dy }
  }
}

export function handlesOf(s: Shape): Handle[] {
  switch (s.type) {
    case 'wall':
    case 'opening':
    case 'line':
      return [
        { key: 'p1', x: s.x1, y: s.y1 },
        { key: 'p2', x: s.x2, y: s.y2 },
      ]
    case 'rect':
    case 'area':
    case 'image':
    case 'fog':
      return [
        { key: 'tl', x: s.x, y: s.y },
        { key: 'br', x: s.x + s.w, y: s.y + s.h },
      ]
    case 'circle':
      return [{ key: 'r', x: s.cx + s.r, y: s.cy }]
    default:
      return []
  }
}

export function applyHandle(s: Shape, key: string, x: number, y: number): Shape {
  switch (s.type) {
    case 'wall':
    case 'opening':
    case 'line':
      return key === 'p1' ? { ...s, x1: x, y1: y } : { ...s, x2: x, y2: y }
    case 'rect':
    case 'area':
    case 'image':
    case 'fog': {
      const x2 = s.x + s.w
      const y2 = s.y + s.h
      if (key === 'tl') return normRect({ ...s, x, y, w: x2 - x, h: y2 - y })
      return normRect({ ...s, w: x - s.x, h: y - s.y })
    }
    case 'circle':
      return { ...s, r: Math.max(5, Math.round(Math.hypot(x - s.cx, y - s.cy))) }
    default:
      return s
  }
}

export function normRect<T extends { x: number; y: number; w: number; h: number }>(r: T): T {
  const x = Math.min(r.x, r.x + r.w)
  const y = Math.min(r.y, r.y + r.h)
  return { ...r, x, y, w: Math.abs(r.w), h: Math.abs(r.h) }
}

export function isDegenerate(s: Shape): boolean {
  switch (s.type) {
    case 'wall':
    case 'opening':
    case 'line':
      return s.x1 === s.x2 && s.y1 === s.y2
    case 'rect':
    case 'area':
    case 'image':
    case 'fog':
      return s.w === 0 || s.h === 0
    case 'circle':
      return s.r < 5
    default:
      return false
  }
}

/** 水平・垂直に揃える（Shift を押していないとき） */
export function constrainOrtho(x1: number, y1: number, x2: number, y2: number) {
  return Math.abs(x2 - x1) >= Math.abs(y2 - y1) ? { x: x2, y: y1 } : { x: x1, y: y2 }
}

/** 点 (x, y) を中心 (cx, cy) のまわりに時計回り 90° 回す */
function rot(x: number, y: number, cx: number, cy: number) {
  return { x: cx - (y - cy), y: cy + (x - cx) }
}

/** 図形を中心 (cx, cy) のまわりに時計回り 90° 回す（文字は向きを保って位置だけ動く） */
export function rotateShape90(s: Shape, cx: number, cy: number): Shape {
  switch (s.type) {
    case 'wall':
    case 'opening':
    case 'line': {
      const a = rot(s.x1, s.y1, cx, cy)
      const b = rot(s.x2, s.y2, cx, cy)
      return { ...s, x1: a.x, y1: a.y, x2: b.x, y2: b.y }
    }
    case 'image': {
      // 画像は縦横比を保ったまま位置だけ回す
      const c = rot(s.x + s.w / 2, s.y + s.h / 2, cx, cy)
      return { ...s, x: c.x - s.w / 2, y: c.y - s.h / 2 }
    }
    case 'rect':
    case 'area':
    case 'fog': {
      const a = rot(s.x, s.y, cx, cy)
      const b = rot(s.x + s.w, s.y + s.h, cx, cy)
      return normRect({ ...s, x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y })
    }
    case 'circle': {
      const c = rot(s.cx, s.cy, cx, cy)
      return { ...s, cx: c.x, cy: c.y }
    }
    case 'label':
    case 'marker': {
      const c = rot(s.x, s.y, cx, cy)
      return { ...s, x: c.x, y: c.y }
    }
    case 'symbol': {
      const c = rot(s.x, s.y, cx, cy)
      return { ...s, x: c.x, y: c.y, rotation: (s.rotation + 90) % 360 }
    }
  }
}

/** 図形の端点（壁・線・開口の両端） */
export function endpointsOf(s: Shape): { x: number; y: number }[] {
  if (s.type === 'wall' || s.type === 'line' || s.type === 'opening') {
    return [
      { x: s.x1, y: s.y1 },
      { x: s.x2, y: s.y2 },
    ]
  }
  if (s.type === 'rect' || s.type === 'area') {
    return [
      { x: s.x, y: s.y },
      { x: s.x + s.w, y: s.y },
      { x: s.x, y: s.y + s.h },
      { x: s.x + s.w, y: s.y + s.h },
    ]
  }
  return []
}
