import { describe, expect, it } from 'vitest'
import { fromFiles, judgeWork, mark, norm, remark } from './mark'
import { RUBRIC } from './rubric'

const R = (k: string) => RUBRIC[k]
const q = (k: string, i: number, text: string) => mark(text, R(k)[i - 1], `第 ${i} 题`)

describe('给分点', () => {
  it('每题要点加起来等于满分，整份作业是 10 分', () => {
    for (const [k, rules] of Object.entries(RUBRIC)) {
      for (const [i, r] of rules.entries()) expect(r.need.reduce((n, x) => n + x[1], 0), `${k} ${i + 1}`).toBeCloseTo(r.full)
      expect(rules.reduce((n, r) => n + r.full, 0), k).toBeCloseTo(10)
    }
  })
  it('不同打法拉平', () => {
    expect(norm(String.raw`$\frac{\sqrt{5} - 1}{2}$`)).toBe('(√(5)-1)/2')
    expect(norm('x² ／ ( √(x² + 1) + 1 )')).toBe('x^2/(√(x^2+1)+1)')
    expect(norm('T₂ = T₁ e^(μφ)')).toBe('t2=t1e^(μφ)')
  })
})

describe('数分', () => {
  const k = 'MATH1001.03/hw3'
  it('Cauchy 准则写全了给满分', () => {
    const m = q(k, 1, '对 m > n，|a_m − a_n| ≤ Σ |sin k| / 2^k。因为 |sin k| ≤ 1，所以不超过 1/2^(n+1) + … + 1/2^m < 1/2^n。任给 ε > 0，取 N 使 1/2^N < ε，则 m, n > N 时 |a_m − a_n| < ε。')
    expect([m.got, m.say]).toEqual([2, ''])
  })
  it('只比相邻两项', () => {
    const m = q(k, 1, '相邻两项之差 |a_{n+1} − a_n| = |sin(n+1)|/2^(n+1) ≤ 1/2^(n+1)，趋于 0，所以收敛。')
    expect(m.got).toBeLessThanOrEqual(0.5)
    expect(m.say).toContain('任意两项')
  })
  it('黄金分割写成倒数', () => {
    expect(q(k, 3, '两边取极限 x = 1/(1+x)，解得 x = (1+√5)/2 = 1.618').say).toContain('倒数')
    const m = q(k, 3, '由 x1 = 1 得以后各项都 ≥ 1/2，|x_{n+1} − x_n| ≤ 4/9 |x_n − x_{n−1}|，q = 4/9，由第 2 题收敛。两边取极限 x² + x − 1 = 0，x = (√5 − 1)/2。')
    expect(m.got).toBe(2)
  })
  it('第 4 题答“能”没有分，答“不能”要有反例', () => {
    expect(q(k, 4, '能，由 Cauchy 准则收敛').got).toBe(0)
    expect(q(k, 4, '不能').got).toBe(1)
    expect(q(k, 4, '不能。取 a_n = ln n，ln(n+p) − ln n = ln(1+p/n) → 0，但它发散。').got).toBe(2)
  })
})

describe('力学', () => {
  const k = 'PHYS1001A.01/hw2'
  it('弧度当成圈，单位没写', () => {
    expect(q(k, 1, '取一小段分析，dT = μ T dφ，积分得 T2 = T1 e^(μφ)。ln100/0.3 = 15.35，所以绕 15.35 圈。').say).toContain('弧度')
    const bare = q(k, 1, '取一小段绳，dN = T dφ，dT = μ dN，积分得证。φ = ln100/0.3 = 15.35，答案 2.44')
    expect([bare.got, bare.say]).toEqual([2, '2.44 后面没有单位，是圈还是弧度？'])
    expect(q(k, 1, '取一小段绳，dN = T dφ，dT = μ dN，积分得证。φ = ln100/0.3 = 15.35 rad，约 2.44 圈，至少绕 2.5 圈').got).toBe(2.5)
  })
  it('斜面在动，N 不是 mg cosθ', () => {
    expect(q(k, 3, '支持力 N = mg cosθ，水平方向 N sinθ = M A，A = mg sinθcosθ/M').say).toContain('不成立')
    expect(q(k, 3, '水平方向 N sinθ = MA，滑块相对斜面沿斜面运动，解得 A = m g sinθ cosθ / (M + m sin²θ)。M 很大时 A 趋于 0，斜面不动。').got).toBe(2.5)
  })
  it('估算题看单位，也看像不像话', () => {
    expect(q(k, 4, '楼高 18，钥匙 1.9，叶子 12').say).toContain('单位')
    expect(q(k, 4, '楼高 18 m，钥匙自由落体 1.9 s，叶子 90 s').say).toContain('你家树多高')
    expect(q(k, 4, '四层楼，层高 4.5 米，h = 18 m。钥匙自由落体 √(2h/g) = 1.9 s。叶子 1.2 g，面积 150 cm²，终极速度约 1.5 m/s，匀速，约 12 s。').got).toBe(2.5)
  })
})

describe('计算系统概论', () => {
  const k = 'CS1002A.01/hw2'
  it('−6.75', () => {
    expect(q(k, 1, '110.11 = 1.1011 × 2^2，阶码 129，结果 0xC0D80000').got).toBe(2)
    expect(q(k, 1, '1.1011，127+2=129，40D80000').say).toContain('符号位')
  })
  it('停不下来的循环', () => {
    expect(q(k, 3, '10 次').say).toContain('停不下来')
    expect(q(k, 3, '停不下来。第 10 次是 1.000000119，从 1 旁边跨过去了').got).toBe(2)
  })
  it('最后一题由安老师回', () => {
    expect(q(k, 5, '改写成 x²/(√(x²+1)+1)，避免两个相近的数相减丢掉有效数字').say).toContain('安老师')
  })
})

describe('整份', () => {
  const rules = R('PHYS1001A.01/hw2')
  const work = (text: string[], files: { name: string; text: string }[] = []) => judgeWork({ text, files, rules, questions: ['', '', '', ''] })
  it('空白、不会、空附件、交错文件，各说各的', () => {
    expect(remark('程一诺', work(['', '', '', '']))).toContain('白卷')
    const j = work(['不会', '', '', ''], [{ name: 'phys.txt', text: ' \n' }, { name: 'main.c', text: '#include <stdio.h>\nint main(void){}' }])
    const say = remark('程一诺', j)
    expect(say).toContain('附件 phys.txt 打开是空的')
    expect(say).toContain('main.c 是一份代码')
    expect(say).toContain('第 2 题、第 3 题、第 4 题空着')
    expect(j.marks[0].say).toContain('卡住')
  })
  it('附件里按题号写的也算', () => {
    const f = fromFiles([{ name: 'a.txt', text: '第 1 题\n取一小段，积分，2.44 圈\n\n第3题：略\n4. 楼高 18 m' }], 4)
    expect(f.parts[0]).toContain('2.44 圈')
    expect(f.parts[1]).toBe('')
    expect(f.parts[3]).toContain('18 m')
    expect(fromFiles([{ name: 'a.txt', text: '楼高 18 m，没有题号' }], 4)).toEqual({ parts: ['', '', '', ''], whole: '楼高 18 m，没有题号' })
  })
  it('抄题目不给分，迟交写明折算', () => {
    const j = judgeWork({ text: ['绳在固定圆柱上绕过角度 φ，摩擦因数为 μ。取一小段绳分析受力'], files: [], rules: [rules[0]], questions: ['绳在固定圆柱上绕过角度 $φ$，摩擦因数为 $μ$。取一小段绳分析受力，证明两端张力满足 $T_2 = T_1 e^{μφ}$。'] })
    expect(j.marks[0].say).toContain('抄了一遍')
    expect(remark('程一诺', { ...j, score: 8 }, 100, 0.8)).toContain('按八折计')
  })
  it('大模型的客气话会被看见', () => {
    expect(work(['希望以上解答对你有所帮助！', '', '', '']).notes[0]).toContain('写给我的吗')
  })
})
