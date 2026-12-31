import type { Why } from './reader.ts'
import type { Hand } from './rules.ts'

/** Why the keys are there instead of the camera. */
export const NO_CAMERA: Record<Why, string> = {
  refused: 'ยังไม่อนุญาต',
  none: 'ไม่พบกล้อง',
  failed: 'อ่านไพ่ไม่ได้',
  ended: 'กล้องไม่ว่าง',
}

/** ป๊อก 9, or the points. */
export const handName = (h: Hand) => (h.kind === 'pok' ? `ป๊อก ${h.points}` : `${h.points} แต้ม`)

/** +3, −1, 0, −2½ */
export function signed(n: number) {
  const whole = Math.floor(Math.abs(n)), half = Math.abs(n) % 1 ? '½' : ''
  return `${n > 0 ? '+' : n < 0 ? '−' : ''}${whole || !half ? whole : ''}${half}`
}

/** 100% only when it is certain. */
export const percent = (p: number) => `${Math.min(Math.round(p * 100), p < 1 - 1e-9 ? 99 : 100)}%`
