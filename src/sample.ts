import { defaultScale, newId } from './types'
import type { MapDoc, Shape } from './types'

type NoId<T> = T extends Shape ? Omit<T, 'id'> : never

/** 施設の見取り図サンプル */
export function sampleDoc(): MapDoc {
  const shapes: NoId<Shape>[] = [
    // 外壁
    { type: 'wall', x1: 80, y1: 40, x2: 680, y2: 40 },
    { type: 'wall', x1: 680, y1: 40, x2: 680, y2: 440 },
    { type: 'wall', x1: 680, y1: 440, x2: 80, y2: 440 },
    { type: 'wall', x1: 80, y1: 440, x2: 80, y2: 40 },
    // 内壁
    { type: 'wall', x1: 200, y1: 40, x2: 200, y2: 240 },
    { type: 'wall', x1: 340, y1: 40, x2: 340, y2: 240 },
    { type: 'wall', x1: 80, y1: 240, x2: 680, y2: 240 },
    { type: 'wall', x1: 80, y1: 300, x2: 680, y2: 300 },
    { type: 'wall', x1: 200, y1: 300, x2: 200, y2: 440 },
    { type: 'wall', x1: 400, y1: 300, x2: 400, y2: 440 },
    // 開口
    { type: 'opening', x1: 150, y1: 240, x2: 190, y2: 240, style: 'gap' },
    { type: 'opening', x1: 260, y1: 240, x2: 290, y2: 240, style: 'gap' },
    { type: 'opening', x1: 340, y1: 80, x2: 340, y2: 160, style: 'double' },
    { type: 'opening', x1: 340, y1: 180, x2: 340, y2: 210, style: 'gap' },
    { type: 'opening', x1: 290, y1: 300, x2: 320, y2: 300, style: 'gap' },
    { type: 'opening', x1: 460, y1: 300, x2: 620, y2: 300, style: 'gap' },
    { type: 'opening', x1: 290, y1: 440, x2: 320, y2: 440, style: 'gap' },
    { type: 'opening', x1: 500, y1: 440, x2: 620, y2: 440, style: 'dashed' },
    // 部屋名
    { type: 'label', x: 90, y: 48, text: '会議室', size: 13 },
    { type: 'label', x: 210, y: 48, text: '制御室', size: 13 },
    { type: 'label', x: 350, y: 48, text: '装置室', size: 13 },
    { type: 'label', x: 90, y: 248, text: '通路', size: 13 },
    { type: 'label', x: 90, y: 308, text: '受電設備', size: 13 },
    { type: 'label', x: 210, y: 308, text: '資材置き場', size: 13 },
    { type: 'label', x: 410, y: 308, text: '搬入口', size: 13 },
    // 家具・機材
    { type: 'rect', x: 100, y: 100, w: 30, h: 70, fill: 'white', rounded: true },
    { type: 'rect', x: 140, y: 110, w: 40, h: 40, fill: 'white', rounded: false },
    { type: 'rect', x: 220, y: 70, w: 110, h: 20, fill: 'white', rounded: false },
    { type: 'rect', x: 380, y: 240, w: 40, h: 10, fill: 'gray', rounded: false },
    { type: 'rect', x: 160, y: 280, w: 30, h: 10, fill: 'gray', rounded: false },
    { type: 'rect', x: 600, y: 280, w: 40, h: 10, fill: 'gray', rounded: false },
    { type: 'rect', x: 100, y: 340, w: 40, h: 30, fill: 'white', rounded: false },
    { type: 'rect', x: 150, y: 340, w: 40, h: 30, fill: 'white', rounded: false },
    { type: 'rect', x: 110, y: 390, w: 80, h: 20, fill: 'white', rounded: false },
    { type: 'rect', x: 220, y: 340, w: 50, h: 30, fill: 'gray', rounded: false },
    { type: 'rect', x: 220, y: 380, w: 50, h: 30, fill: 'gray', rounded: false },
    { type: 'rect', x: 330, y: 350, w: 50, h: 50, fill: 'gray', rounded: false },
    // 装置
    { type: 'circle', cx: 510, cy: 140, r: 70, style: 'solid' },
    { type: 'circle', cx: 510, cy: 140, r: 50, style: 'dashed' },
    { type: 'circle', cx: 510, cy: 140, r: 20, style: 'solid' },
    { type: 'line', x1: 580, y1: 190, x2: 700, y2: 190, style: 'solid', width: 3 },
    { type: 'symbol', kind: 'valve', x: 640, y: 190, size: 30, rotation: 0 },
    { type: 'symbol', kind: 'warning', x: 640, y: 340, size: 30, rotation: 0 },
    // 引込線
    { type: 'line', x1: 30, y1: 380, x2: 80, y2: 380, style: 'solid', width: 1.5 },
    { type: 'symbol', kind: 'breakline', x: 50, y: 380, size: 30, rotation: 0 },
    // 水路
    { type: 'line', x1: 700, y1: 40, x2: 700, y2: 440, style: 'solid', width: 1.5 },
    { type: 'line', x1: 730, y1: 40, x2: 730, y2: 440, style: 'solid', width: 1.5 },
    // 道路
    { type: 'line', x1: 40, y1: 470, x2: 700, y2: 470, style: 'solid', width: 1 },
    { type: 'line', x1: 40, y1: 500, x2: 700, y2: 500, style: 'dashed', width: 1.5 },
    { type: 'line', x1: 40, y1: 530, x2: 700, y2: 530, style: 'solid', width: 1 },
    { type: 'symbol', kind: 'crosswalk', x: 300, y: 490, size: 30, rotation: 0 },
  ]
  return {
    version: 1,
    title: '施設サンプル',
    folder: 'サンプル',
    cols: 40,
    rows: 28,
    scale: defaultScale(),
    compass: false,
    shapes: shapes.map((s) => ({ ...s, id: newId() }) as Shape),
  }
}
