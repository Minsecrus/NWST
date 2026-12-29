import { expect, test } from 'vitest'
import { rank } from '.'

const P = (title: string, url: string, text = '') => ({ title, url, text })

test('标题里有的排在正文里有的前面，网站首页再往前', () => {
  const r = rank([P('馆藏说明', 'lib.nwst.edu.cn/help', '图书馆几点开门'), P('图书馆闭馆通知', 'www.nwst.edu.cn/notice/3'), P('图书馆', 'lib.nwst.edu.cn')], '图书馆')
  expect(r.map((x) => x.url)).toEqual(['lib.nwst.edu.cn', 'www.nwst.edu.cn/notice/3', 'lib.nwst.edu.cn/help'])
})
test('几个词都要有，大小写不论，搜不到就是没有', () => {
  const all = [P('Slurm 排队说明', 'a', 'GPU 分区要申请'), P('GPU 价目', 'b', '')]
  expect(rank(all, 'gpu slurm').map((x) => x.url)).toEqual(['a'])
  expect(rank(all, 'GPU').map((x) => x.url)).toEqual(['b', 'a'])
  expect(rank(all, '4102')).toEqual([])
})
