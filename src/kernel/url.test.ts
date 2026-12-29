import { expect, test } from 'vitest'
import { parseUrl, prettyUrl, resolveUrl, typed } from './url'

test('不带 www、多打 www、短写法都到得了', () => {
  expect(prettyUrl('nwst.edu.cn')).toBe('www.nwst.edu.cn')
  expect(prettyUrl('https://NWST.edu.cn/notice/1')).toBe('www.nwst.edu.cn/notice/1')
  expect(prettyUrl('www.jw.nwst.edu.cn/timetable')).toBe('jw.nwst.edu.cn/timetable')
  expect(prettyUrl('www.nwst.edu.cn')).toBe('www.nwst.edu.cn')
  expect(prettyUrl('108.nwst.edu.cn')).toBe('next.108.nwst.edu.cn')
  expect(prettyUrl('10.4.0.2:4102/letter')).toBe('10.4.0.2:4102/letter')
})
test('地址栏里像网址的当网址，不像的拿去搜', () => {
  for (const [a, b] of [
    ['jw.nwst.edu.cn', 'jw.nwst.edu.cn'],
    ['10.4.0.2:4102', '10.4.0.2:4102'],
    ['10.4.0.2：4102', '10.4.0.2:4102'],
    ['lug。nwst。edu。cn／101', 'lug.nwst.edu.cn/101'],
    ['http://nwst-mail.com/upgrade', 'http://nwst-mail.com/upgrade'],
    ['历史记录', '历史记录'],
  ])
    expect(typed(a), a).toBe(b)
  for (const s of ['图书馆', '4102', 'zero_index', 'lab3.asm', '011400', '怎么退课？']) expect(typed(s), s).toBe('so.nwst.edu.cn/?q=' + encodeURIComponent(s))
})
test('相对链接', () => {
  expect(resolveUrl('jw.nwst.edu.cn/course/A', '/timetable')).toBe('jw.nwst.edu.cn/timetable')
  expect(resolveUrl('10.4.0.2:4102/files/srv', '/files')).toBe('10.4.0.2:4102/files')
  expect(resolveUrl('so.nwst.edu.cn/?q=a', '?q=b')).toBe('so.nwst.edu.cn/?q=b')
  expect(parseUrl('so.nwst.edu.cn/?q=' + encodeURIComponent('图书')).query.get('q')).toBe('图书')
})
