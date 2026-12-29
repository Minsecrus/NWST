import { MINGCHE, PLAYER, QINGHE, SHENNIAN } from '@/kernel/facts'
import type { ChatId } from '@/kernel/types'

export const NAMES: Record<string, string> = {
  me: PLAYER.name,
  mingche: MINGCHE.name,
  shennian: SHENNIAN.name,
  qinghe: QINGHE.name,
  counselor: '方老师',
  office: '钱老师',
}
export const TINT: Record<string, string> = {
  me: '#21604a',
  mingche: '#a5622a',
  shennian: '#4a5a8c',
  qinghe: '#8a5470',
  counselor: '#5a6661',
  office: '#5a6661',
}
export const CHATS: Record<ChatId, string> = {
  group: '4102 退课群',
  three: '三个人',
  room: '',
  square: '2026 级新生广场群',
  mingche: '周明彻',
  shennian: '沈念',
  qinghe: '许清和',
  counselor: '方老师（辅导员）',
  office: '钱老师（学院教务）',
}
export const ORDER: ChatId[] = ['group', 'three', 'shennian', 'mingche', 'qinghe', 'office', 'counselor', 'square']
