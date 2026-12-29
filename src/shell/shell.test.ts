import { beforeEach, expect, test } from 'vitest'
import { curUrl, game } from '@/kernel/store'
import { bookmarks } from '@/world/marks'
import { worldNow } from '@/world/ledger'
import { closeMany, closeTab, closed, duplicate, moveTab, toggleMark, togglePin } from './keys'

const urls = () => game().tabs.map(curUrl)
const id = (u: string) => game().tabs.find((t) => curUrl(t) === u)!.id
beforeEach(() => {
  game().reset()
  closed.length = 0
  game().tabs.slice(1).forEach((t) => game().closeTab(t.id))
  game().go('a.nwst.edu.cn')
  game().open('b.nwst.edu.cn')
  game().open('c.nwst.edu.cn')
})
test('拖动换位置；固定的留在最左边，两边不能互相越过', () => {
  moveTab(id('c.nwst.edu.cn'), 0)
  expect(urls()).toEqual(['c.nwst.edu.cn', 'a.nwst.edu.cn', 'b.nwst.edu.cn'])
  togglePin(id('b.nwst.edu.cn'))
  expect(urls()[0]).toBe('b.nwst.edu.cn')
  moveTab(id('a.nwst.edu.cn'), 0)
  moveTab(id('b.nwst.edu.cn'), 2)
  expect(urls()[0]).toBe('b.nwst.edu.cn')
})
test('关闭其他时放过固定的，关掉的能按顺序找回', () => {
  togglePin(id('a.nwst.edu.cn'))
  const keep = id('c.nwst.edu.cn')
  closeMany((x) => x === keep)
  expect(urls()).toEqual(['a.nwst.edu.cn', 'c.nwst.edu.cn'])
  closeTab(keep)
  expect(closed).toEqual(['b.nwst.edu.cn', 'c.nwst.edu.cn'])
})
test('复制标签页；收藏再点一次是取消', () => {
  duplicate(id('b.nwst.edu.cn'))
  expect(urls().filter((u) => u === 'b.nwst.edu.cn')).toHaveLength(2)
  const n = bookmarks(worldNow()).length
  toggleMark('b.nwst.edu.cn/x', '乙')
  expect(bookmarks(worldNow())).toHaveLength(n + 1)
  toggleMark('b.nwst.edu.cn/x', '乙')
  expect(bookmarks(worldNow())).toHaveLength(n)
})
