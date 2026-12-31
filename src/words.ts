import type { Why } from './reader.ts'
import type { Hand, Kind } from './rules.ts'

/** Why the keys are there instead of the camera. */
export const NO_CAMERA: Record<Why, string> = {
  refused: 'ยังไม่อนุญาต',
  none: 'ไม่พบกล้อง',
  failed: 'อ่านไพ่ไม่ได้',
  ended: 'กล้องไม่ว่าง',
}

const KIND: Record<Exclude<Kind, 'pok' | 'points'>, string> = {
  trips: 'ตอง',
  straightFlush: 'สเตรทฟลัช',
  straight: 'เรียง',
  faces: 'สามเหลือง',
}

/** The hand's own name, or null when only its points count. */
export const specialName = (h: Hand) => (h.kind === 'pok' || h.kind === 'points' ? null : KIND[h.kind])

export function handName(h: Hand) {
  const name = h.kind === 'pok' ? `ป๊อก ${h.points}` : specialName(h) ?? `${h.points} แต้ม`
  return h.deng > 1 ? `${name} ${h.deng} เด้ง` : name
}

/** +3, −1, 0, −2½ */
export function signed(n: number) {
  const whole = Math.floor(Math.abs(n)), half = Math.abs(n) % 1 ? '½' : ''
  return `${n > 0 ? '+' : n < 0 ? '−' : ''}${whole || !half ? whole : ''}${half}`
}

/** 100% only when it is certain. */
export const percent = (p: number) => `${Math.min(Math.round(p * 100), p < 1 - 1e-9 ? 99 : 100)}%`
