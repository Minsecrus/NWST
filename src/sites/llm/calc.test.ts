import { describe, expect, it } from 'vitest'
import { arithmetic, bases, derivative, limit } from './calc'

describe('算', () => {
  it.each([
    ['1+1等于几', '2'], ['(1+2)*3', '9'], ['2^10', '1024'], ['0.1+0.2', '0.3'], ['1/0', '除数是零，没有结果。'], ['一加一等于几', '2'], ['17%5', '2'], ['根号2', '√2，约 1.4142136'], ['3的平方根', '√3，约 1.7320508'], ['sqrt(16)+1', '5'], ['100-37等于多少', '63'],
  ])('%s', (q, a) => expect(arithmetic(q)).toBe(a))
  it.each(['2026-09-24', '4102', '10.4.0.2', '你好', '3:3', 'CS1000A.00'])('%s 不是算式', (q) => expect(arithmetic(q)).toBeNull())
  it.each([
    ['255的二进制', '0b11111111'], ['0x1F是多少', '十进制 31'], ['-37的8位补码', '1101 1011'], ['100 的补码', '0110 0100'], ['200的8位补码', '放不下'], ['二进制1010等于十进制多少', '10'],
  ])('%s', (q, a) => expect(bases(q)).toContain(a))
  it.each([
    ['求导 x^2', '2x'], ['x^2 sin x 的导数', '2x·sin x + x^2·cos x'], ['ln(x^2+1)的导数', '2x / (x^2 + 1)'], ['求导：e^(2x)', '2e^(2x)'],
  ])('%s', (q, a) => expect(derivative(q)).toContain(a))
  it('不是求导题就不接', () => expect(derivative('导数怎么学')).toBeNull())
  it.each([
    ['lim x→0 sin x / x', '极限是 1', '0/0'], ['求极限 lim x->0 (1-cos x)/x^2', '1/2', '还是 0/0'], ['x趋于无穷时 (3x^2+x)/(2x^2-1) 的极限', '3/2', '∞/∞'], ['lim(x→2) x^2+1', '5', '直接代'], ['lim x→0 1/x', '不存在', '左边'],
    ['lim n→∞ (1+1/n)^n', '极限是 e', '取对数'], ['lim x→0+ ln x', '−∞', ''], ['lim x→1 (x^2-1)/(x-1)', '2', '0/0'], ['lim x→∞ sin x', '定不下来', ''], ['lim x→0 (sqrt(1+x)-1)/x', '1/2', '0/0'], ['lim x→∞ x/e^x', '→ 0。', '∞/∞'],
  ])('%s', (q, a, how) => {
    const r = limit(q)
    expect(r).toContain(a)
    expect(r).toContain(how)
  })
  it('没说趋于哪里就不接', () => expect(limit('极限的定义')).toBeNull())
})
