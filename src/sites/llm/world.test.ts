import { describe, expect, it } from 'vitest'
import type { World } from '@/world/ledger'
import { chats, thread } from './world'

let n = 0
const a = (k: string, x: object) => ({ id: `a${n++}`, at: 100 + n, k, ...x })
const ask = (chat: string, prev: string, q: string, t = '答') => a('llm.ask', { chat, prev, q, a: t, refs: [] }) as { id: string } & object
const w = (...acts: object[]) => ({ acts }) as unknown as World

describe('对话', () => {
  it('接着问，成一条线', () => {
    const x = ask('c', '', '一')
    const y = ask('c', x.id, '二')
    expect(thread(w(x, y), 'c').map((t) => t.q)).toEqual(['一', '二'])
  })
  it('重新生成是并列的一份，后面的换掉；翻回去，原来的都在', () => {
    const x = ask('c', '', '一', '旧')
    const y = ask('c', x.id, '二')
    const z = ask('c', '', '一', '新')
    expect(thread(w(x, y, z), 'c')).toMatchObject([{ a: '新', nth: 1, all: [x.id, z.id] }])
    expect(thread(w(x, y, z, a('llm.pick', { turn: x.id })), 'c')).toMatchObject([{ a: '旧', nth: 0 }, { q: '二' }])
  })
  it('停下来只留前半段', () => {
    const x = ask('c', '', '一', '一二三四')
    expect(thread(w(x, a('llm.cut', { turn: x.id, n: 2 })), 'c')).toMatchObject([{ a: '一二', cut: true }])
  })
  it('列表按最近说话排，能改名，删了就没有', () => {
    const x = ask('c1', '', '怎么退课')
    const y = ask('c2', '', '```c\nint x;\n```')
    expect(chats(w(x, y)).map((c) => c.name)).toEqual(['一段代码', '怎么退课'])
    expect(chats(w(x, y, ask('c1', x.id, '那呢'))).map((c) => c.id)).toEqual(['c1', 'c2'])
    expect(chats(w(x, y, a('llm.name', { chat: 'c1', name: '退课' }), a('llm.del', { chat: 'c2' })))).toMatchObject([{ id: 'c1', name: '退课' }])
  })
})
