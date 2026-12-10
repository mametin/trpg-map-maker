import { symbolIcon } from './symbols'
import type { SymbolKind } from './types'

/** ツールボタン用のアイコン（24×24、線色は文字色に追従） */
const ICON_BODY: Record<string, string> = {
  select: '<path d="M6 3 L6 19 L10 15 L13 21 L15.5 20 L12.5 14 L18 14 Z" fill="currentColor" stroke="none"/>',
  wall: '<line x1="3" y1="12" x2="21" y2="12" stroke-width="4"/>',
  room: '<rect x="4" y="5" width="16" height="14" stroke-width="3"/>',
  opening:
    '<path d="M2 12 H8 M16 12 H22" stroke-width="4"/><path d="M8 7 V17 M16 7 V17" stroke-width="1"/><path d="M9 12 H15" stroke-width="1.2" stroke-dasharray="2 1.5"/>',
  label: '<text x="12" y="18" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor" stroke="none">あ</text>',
  area: '<rect x="4" y="5" width="16" height="14" stroke-width="1" stroke-dasharray="2 1.5"/><path d="M4 11 L10 5 M4 17 L16 5 M8 19 L20 7 M14 19 L20 13" stroke-width="1"/>',
  rect: '<rect x="4" y="7" width="16" height="10"/>',
  circle: '<circle cx="12" cy="12" r="8"/>',
  line: '<line x1="4" y1="20" x2="20" y2="4"/>',
  fog: '<rect x="3" y="5" width="18" height="14" fill="currentColor" fill-opacity=".45" stroke-dasharray="3 2"/><path d="M7 13 h4 M9 10 h8 M10 16 h6" stroke-width="1.4"/>',
  marker:
    '<circle cx="12" cy="12" r="9" fill="currentColor" stroke="none"/><text x="12" y="16.5" text-anchor="middle" font-size="12" font-weight="700" fill="var(--btn-bg, #fff)" stroke="none">1</text>',
}

export function toolIcon(id: string): string {
  if (id.startsWith('sym-')) return symbolIcon(id.slice(4) as SymbolKind)
  const body = ICON_BODY[id] ?? ''
  return `<svg class="icon" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="butt" aria-hidden="true">${body}</svg>`
}
