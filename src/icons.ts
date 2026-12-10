/** ツールボタン用のアイコン（24×24、線色は文字色に追従） */
const ICON_BODY: Record<string, string> = {
  select: '<path d="M6 3 L6 19 L10 15 L13 21 L15.5 20 L12.5 14 L18 14 Z" fill="currentColor" stroke="none"/>',
  wall: '<line x1="3" y1="12" x2="21" y2="12" stroke-width="4"/>',
  room: '<rect x="4" y="5" width="16" height="14" stroke-width="3"/>',
  opening:
    '<path d="M2 12 H8 M16 12 H22" stroke-width="4"/><path d="M8 7 V17 M16 7 V17" stroke-width="1"/><path d="M9 12 H15" stroke-width="1.2" stroke-dasharray="2 1.5"/>',
  label: '<text x="12" y="18" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor" stroke="none">あ</text>',
  rect: '<rect x="4" y="7" width="16" height="10"/>',
  circle: '<circle cx="12" cy="12" r="8"/>',
  line: '<line x1="4" y1="20" x2="20" y2="4"/>',
  'sym-warning':
    '<path d="M12 3 L21.5 20 H2.5 Z" stroke-linejoin="round"/><line x1="12" y1="9.5" x2="12" y2="14.5" stroke-width="2"/><circle cx="12" cy="17.2" r="1.1" fill="currentColor" stroke="none"/>',
  'sym-crosswalk': '<rect x="3" y="5" width="18" height="14"/><path d="M7.5 5 V19 M12 5 V19 M16.5 5 V19"/>',
  'sym-valve': '<path d="M2 12 H22"/><circle cx="12" cy="12" r="6" fill="var(--btn-bg, #fff)"/><path d="M6 12 H18 M12 6 V18"/>',
  'sym-breakline': '<path d="M2 12 H22"/><path d="M8 18 L12 6 M12 18 L16 6"/>',
}

export function toolIcon(id: string): string {
  const body = ICON_BODY[id] ?? ''
  return `<svg class="icon" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="butt" aria-hidden="true">${body}</svg>`
}
