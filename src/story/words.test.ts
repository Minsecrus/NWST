import { expect, test } from 'vitest'
import { cellIn, isHere, isYes } from './words'

test('格号的各种说法都认得', () => {
  for (const s of ['M04', 'm-4', 'GRID-M04', 'grid m04', 'M列04行', 'M列第4行', 'M，4', '4M', 'M 四', '应该是 M 四', 'Ｍ０４', '是 M04 吗', '252 71', '坐标 252,71', '在 M04 那格'])
    expect(cellIn(s), s).toBe('M04')
  expect(cellIn('是M05吗')).toBe('M05')
  expect(cellIn('在 N04 那格')).toBe('N04')
})
test('种子、旧单位、课号、教室不会被当成格号', () => {
  for (const s of ['0114-M04-7C8E', '末四位 7C8E', 'D04 是什么', '011400', 'CS1000A.00', '4102', '我也不知道', 'ok', '7C3E'])
    expect(cellIn(s), s).toBe(null)
})
test('“到了”和“先别”分得清', () => {
  for (const s of ['到了', '我到啦', '来了来了', '在门口了', '走吧', '出发', '到', '我下来了']) expect(isHere(s), s).toBe(true)
  for (const s of ['先别下去，我再查点东西', '等等我', '还没到', '不想去', '带什么', '再查一下', '谢谢']) expect(isHere(s), s).toBe(false)
  for (const s of ['对', '嗯', '没错', '对的', '就是', 'OK']) expect(isYes(s), s).toBe(true)
  expect(isYes('对不对')).toBe(false)
})
