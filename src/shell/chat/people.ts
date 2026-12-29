import { GROUP_NO, MINGCHE, PLAYER, QINGHE, SHENNIAN } from '@/kernel/facts'
import type { Save } from '@/kernel/store'
import type { ChatId } from '@/kernel/types'
import { ME } from '@/world/me'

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
/** 头像上的字，缺省取名字最后一个 */
export const FACE: Record<string, string> = { counselor: '方', office: '钱', '4102 退课群': '退', 三个人: '三', '2026 级新生广场群': '新' }
const HUES = ['#6a7f4e', '#7d5a86', '#3f7486', '#96663a', '#5b6b9a', '#8a5a5a', '#4d7a66']
export const tintOf = (id: string) => TINT[id] ?? HUES[[...id].reduce((n, c) => n + c.charCodeAt(0), 0) % HUES.length]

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
export const GROUPS: ChatId[] = ['group', 'three', 'square']

/** 名片。能私聊的写上会话 */
export interface Card {
  id: string
  name: string
  rows: [string, string][]
  chat?: ChatId
}
export function cardOf(id: string, s: Pick<Save, 'flags'>): Card {
  switch (id) {
    case 'me':
      return { id, name: PLAYER.name, rows: [['学号', PLAYER.id], ['院系', ME.college], ['班级', ME.class], ['邮箱', ME.mail]] }
    case 'mingche':
      return { id, name: MINGCHE.name, rows: [['昵称', MINGCHE.nick], ['学号', MINGCHE.id], ['院系', '物理学院']], chat: 'mingche' }
    case 'shennian':
      return { id, name: SHENNIAN.name, rows: [['昵称', SHENNIAN.nick], ['学号', SHENNIAN.id], ['院系', '数学科学学院']], chat: 'shennian' }
    case 'qinghe':
      return s.flags['closed:qinghe']
        ? { id, name: QINGHE.name, rows: [[s.flags.ending === 'HALT' ? '该账号已注销' : '引导节点，已归档', '']], chat: 'qinghe' }
        : { id, name: QINGHE.name, rows: [['昵称', QINGHE.nick], ['学号', '2616（转专业待编）']], chat: 'qinghe' }
    case 'counselor':
      return { id, name: '方晓岚', rows: [['职务', '计算机学院辅导员'], ['办公室', '五教 5208'], ['邮箱', 'xlfang@nwst.edu.cn']], chat: 'counselor' }
    case 'office':
      return { id, name: '钱玉琴', rows: [['职务', '计算机学院教学秘书'], ['办公室', '五教 5206'], ['邮箱', 'yqqian@nwst.edu.cn']], chat: 'office' }
    default:
      return { id, name: id, rows: [] }
  }
}

/** 群里此刻有谁 */
export function membersOf(chat: ChatId, s: Pick<Save, 'flags'>): string[] {
  if (chat === 'three') return ['me', 'mingche', 'shennian']
  if (chat !== 'group') return []
  return ['qinghe', 'mingche', 'me', ...(s.flags.nian ? ['shennian'] : [])].filter((x) => x !== 'qinghe' || s.flags.ending !== 'HALT' || !s.flags.done)
}
export const ABOUT: Partial<Record<ChatId, [string, string][]>> = {
  group: [['群号', GROUP_NO], ['群主', QINGHE.name]],
  three: [['群主', SHENNIAN.name]],
  square: [['群主', '方老师'], ['群公告', '群名片改成“姓名-学号”。校园卡、宿舍、选课的问题先搜再问。不要发广告，不要在群里要别人的手机号。']],
}
