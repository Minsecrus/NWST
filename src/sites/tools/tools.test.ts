import { describe, expect, test } from 'vitest'
import { rssiToMeters, SURVEY } from '@/kernel/facts'
import { aligns, cells, render, tex } from './table'
import { binary, exact, float, run, signed, whole } from './bits'
import { check, toCsv } from './json'
import { contrast, hex, nudge, parseColor } from './contrast'
import { convert, guess } from './encode'
import { count, top } from './stats'
import { names, shuffle, split } from './group'
import { closer, num, parsePaste } from './coverage'
import { parseTime } from './time'
import { md5 } from './md5'
import { align, capacity, qr, svg } from './qr'
import { read, sum } from './gpa'
import { scan, why } from './regex'

const utc = (s: string) => {
  const p = parseTime(s)
  return p && typeof p === 'object' ? [new Date(p.ms).toISOString().slice(0, 19), p.off] : p
}

describe('时区换算', () => {
  test('日志整行、时间戳、date 和各家日志的写法', () => {
    expect(utc('2014-11-14 16:30:00Z    0.0 kW')).toEqual(['2014-11-14T16:30:00', 0])
    expect(utc('1415982600')).toEqual(['2014-11-14T16:30:00', 0])
    expect(utc('Mon Sep 21 09:12:44 CST 2026')).toEqual(['2026-09-21T09:12:44', 480])
    expect(utc('Wed Nov 12 23:41:07 2014 +0800')).toEqual(['2014-11-12T23:41:07', 480])
    expect(utc('Sun, 20 Sep 2026 17:05:00 +0000')).toEqual(['2026-09-20T17:05:00', 0])
    expect(utc('[01/Nov/2025:08:00:40 +0800] "GET /"')).toEqual(['2025-11-01T08:00:40', 480])
    expect(utc('Sep 21 09:12:44 leaf sshd[812]: Accepted')).toEqual(['2026-09-21T09:12:44', undefined])
    expect(utc('2026-09-20T17:05:00.123456Z')).toEqual(['2026-09-20T17:05:00', 0])
    expect(utc('2014 年 11 月 15 日 0:30')).toEqual(['2014-11-15T00:30:00', undefined])
    expect(utc('2014-11-15 01:10')).toEqual(['2014-11-15T01:10:00', undefined])
  })
  test('像时间但是不对，说哪里不对', () => {
    expect(utc('2026-02-30 10:00')).toBe('2026 年没有 2 月 30 日')
    expect(utc('2026-02-20 25:00')).toBe('没有 25:00 这个时刻')
    expect(utc('昨天晚上')).toBeNull()
  })
})
test('无线覆盖：单位、全角、负号都认，黑板报整段贴进来仍然认得', () => {
  expect([num('-62 dBm'), num('２５８'), num('−71'), num('49 m'), num('abc'), num('')]).toEqual([-62, 258, -71, 49, null, null])
  const got = parsePaste(`AP          E     N     RSSI\n${SURVEY.aps.map((a) => `${a.name}   ${a.x}  ${a.y}  ${a.rssi}`).join('\n')}\nP0 = -40 dBm，1 米处\nn = 2.8`)
  expect(got).toEqual({ p0: '-40', n: '2.8', aps: SURVEY.aps.map((a) => [String(a.x), String(a.y), String(a.rssi)]) })
})
test('点“+”朝画好的圆放大', () => {
  const aps = SURVEY.aps.map((p) => ({ x: p.x, y: p.y, r: rssiToMeters(p.rssi) }))
  const seen = (v: { x: number; y: number; z: number }, x: number, y: number, r = 0) => x - r >= v.x && x + r <= v.x + 400 / v.z && 300 - y - r >= v.y && 300 - y + r <= v.y + 300 / v.z
  let v = { x: 0, y: 0, z: 1 }
  for (let i = 0; i < 3; i++) {
    v = closer(v, 1.6, aps)
    expect(aps.every((a) => seen(v, a.x, a.y, a.r))).toBe(true)
  }
  for (let i = 0; i < 5; i++) v = closer(v, 1.6, aps)
  expect(v.z).toBe(12)
  expect(seen(v, SURVEY.entrance.x, SURVEY.entrance.y)).toBe(true)
  // 没画圆，或者正凑近看别处，就按正中放大
  expect(closer({ x: 0, y: 0, z: 1 }, 2, [])).toEqual({ x: 100, y: 75, z: 2 })
  expect(closer({ x: 0, y: 0, z: 4 }, 2, aps)).toEqual({ x: 25, y: 18.75, z: 8 })
})
test('MD5', () => {
  const h = (s: string) => md5(new TextEncoder().encode(s))
  expect(h('')).toBe('d41d8cd98f00b204e9800998ecf8427e')
  expect(h('The quick brown fox jumps over the lazy dog')).toBe('9e107d9d372bb6826bd81d3542a419d6')
  expect(h('a'.repeat(200))).toBe('887f30b43b2867f4a9accceee7d16e6c')
})

describe('正则', () => {
  test('分组带名字，没有 g 只匹配一次', () => {
    const r = scan('(?<y>\\d{4})-(\\d\\d)', 'g', '2026-09 和 2014-11', '$2/$1')
    expect(r.hits.map((h) => h.text)).toEqual(['2026-09', '2014-11'])
    expect(r.hits[1].groups).toEqual([['y', '2014'], ['2', '11']])
    expect(r.out).toBe('09/2026 和 11/2014')
    expect(scan('\\d+', '', '1 2 3', 'x')).toMatchObject({ hits: [{ text: '1' }], out: 'x 2 3' })
    expect(scan('^', 'gm', 'a\nb', '> ').out).toBe('> a\n> b')
  })
  test('报错是中文', () => {
    for (const [s, re] of [['(a', /左括号/], ['a)', /右括号/], ['[a', /方括号/], ['*a', /重复/], ['[z-a]', /写反/]] as const) {
      let msg = ''
      try {
        new RegExp(s)
      } catch (e) {
        msg = why((e as Error).message)
      }
      expect(msg, s).toMatch(re)
    }
  })
})

describe('JSON', () => {
  test('说得清错在哪', () => {
    const at = (s: string) => {
      const b = check(s)
      return b && `${b.line}:${b.col} ${b.what}`
    }
    expect(at('{"a": 1}')).toBeNull()
    expect(at('[1, 2.5e3, "\\u4e2d", null, true]')).toBeNull()
    expect(at('{\n  "a": 1,\n}')).toBe('3:1 最后一项后面不能有逗号')
    expect(at("{'a': 1}")).toBe('1:2 要用双引号，不能用单引号')
    expect(at('{"a": 1 "b": 2}')).toBe('1:9 两项之间少了逗号')
    expect(at('{“a”: 1}')).toBe('1:2 这是中文引号，换成英文的')
    expect(at('{"a"：1}')).toBe('1:5 这是中文冒号，换成英文的')
    expect(at('[1, 2')).toBe('1:1 这个 [ 没有关上')
    expect(at('{"a": True}')).toMatch(/Python/)
    expect(at('"C:\\Users"')).toMatch(/反斜杠要写两个/)
    expect(at('// 注释\n{}')).toMatch(/注释/)
    expect(at('{} {}')).toMatch(/已经结束了/)
  })
  test('和浏览器的判断一致', () => {
    for (const s of ['0', '-0.1', '01', '1.', '.5', '+1', '"\t"', '[,]', '{}', '[]', '[[]]', '{"a":{"b":[]}}', 'nul', '1e5', '1e', '"', '{"a"}', ' true ', '-', '"\\x"']) {
      let ok = true
      try {
        JSON.parse(s)
      } catch {
        ok = false
      }
      expect(check(s) === null, s).toBe(ok)
    }
  })
  test('转成 CSV', () => {
    expect(toCsv([{ a: 1, b: 'x,y' }, { b: null, c: [1] }])).toBe('a,b,c\n1,"x,y",\n,,[1]\n')
    expect(toCsv({ a: 1 })).toBeNull()
  })
})

describe('编码转换', () => {
  test('来回都对，中文不乱', () => {
    for (const k of ['base64', 'url', 'hex', 'unicode', 'html', 'rot13'] as const) for (const s of ['南梧 & <b>', 'a+b=c', '𠮷野家']) expect(convert(k, true, convert(k, false, s)), k).toBe(s)
    expect(convert('base64', false, '南梧')).toBe('5Y2X5qKn')
    expect(convert('base64', true, '5Y2X5qKn\n')).toBe('南梧')
    expect(convert('url', true, 'a%20b+c')).toBe('a b c')
    expect(convert('hex', true, '0x68 0x69')).toBe('hi')
  })
  test('解不了的说为什么', () => {
    expect(() => convert('base64', true, '5Y2X*')).toThrow('第 5 个字符“*”')
    expect(() => convert('hex', true, 'abc')).toThrow('少了一位')
    expect(() => convert('hex', true, 'ff fe 00')).toThrow('不是文字')
    expect(() => convert('url', true, '100%')).toThrow('%')
  })
  test('猜得出是哪一种', () => {
    expect([guess('%E5%8D%97'), guess('5957703561485237'), guess('5Y2X5qKn'), guess('\\u5357\\u68a7'), guess('你好呀，在吗')]).toEqual(['url', 'hex', 'base64', 'unicode', null])
  })
})

describe('进制与位运算', () => {
  test('讲义里的例子', () => {
    const v = whole('-37', 8) as bigint
    expect(binary(v, 8)).toBe('1101 1011')
    const r = run('+', whole('100', 8) as bigint, whole('100', 8) as bigint, 8)
    expect(signed(r.value, 8)).toBe(-56n)
    expect([r.overflow, r.carry]).toEqual([true, false])
    const one = run('+', whole('-1', 8) as bigint, 1n, 8)
    expect([one.value, one.overflow, one.carry]).toEqual([0n, false, true])
  })
  test('放不下、写错了都有话说', () => {
    expect(whole('300', 8)).toMatch(/8 位放不下/)
    expect(whole('-129', 8)).toMatch(/放不下/)
    expect(whole('ff', 8)).toMatch(/0x/)
    expect(whole('0b1010', 8)).toBe(10n)
    expect(signed(run('>>', whole('-8', 32) as bigint, 1n, 32).value, 32)).toBe(-4n)
    expect(run('<<', 1n, 40n, 32).note).toMatch(/没有规定/)
  })
  test('浮点', () => {
    expect(float('0.15625', 32)!.hex).toBe('0x3e200000')
    expect(exact(float('0.1', 32)!.kept)).toBe('0.100000001490116119384765625')
    expect(float('16777217', 32)!.kept).toBe(16777216)
    expect(float('1e999', 64)!.kind).toBe('无穷')
    expect(float('abc', 32)).toBeNull()
  })
})

test('二维码：容量和对齐图形照标准，放不下返回空', () => {
  expect((['L', 'M', 'Q', 'H'] as const).map(capacity)).toEqual([2953, 2331, 1663, 1273])
  expect([7, 14, 16, 22, 32, 36, 39, 40].map(align)).toEqual([[6, 22, 38], [6, 26, 46, 66], [6, 26, 50, 74], [6, 26, 50, 74, 98], [6, 34, 60, 86, 112, 138], [6, 24, 50, 76, 102, 128, 154], [6, 26, 54, 82, 110, 138, 166], [6, 30, 58, 86, 114, 142, 170]])
  expect(qr('hello', 'M')!.version).toBe(1)
  expect(qr('x'.repeat(2331), 'M')!.version).toBe(40)
  expect(qr('x'.repeat(2332), 'M')).toBeNull()
  expect(svg(qr('hi', 'L')!)).toContain('viewBox="0 0 29 29"')
})
test('随机分组：种子一样结果一样，人数最多差一个', () => {
  const l = names('甲、乙，丙\n丁\n\n戊 , 己,庚')
  expect(l).toHaveLength(7)
  expect(shuffle(l, 42)).toEqual(shuffle(l, 42))
  expect(shuffle(l, 42)).not.toEqual(shuffle(l, 43))
  expect([...shuffle(l, 7)].sort()).toEqual([...l].sort())
  expect(split(l, 3).map((g) => g.length)).toEqual([3, 2, 2])
})
test('LaTeX 表格：Excel 和带引号的 CSV，特殊字符转义，公式留着', () => {
  const rows = cells('次数\t长度 (cm)\n1\t99.42\n2\t100.1\n')
  expect(aligns(rows, true)).toEqual(['r', 'r'])
  expect(render(rows, 'latex', true, '')).toContain('    次数 & 长度 (cm) \\\\\n    \\midrule')
  expect(cells('a,"b,1\n2"\nc')).toEqual([['a', 'b,1\n2'], ['c', '']])
  expect(tex('50% & $x_1$ a_b')).toBe('50\\% \\& $x_1$ a\\_b')
  expect(render(rows, 'markdown', true, '')).toBe('| 次数 | 长度 (cm) |\n| ---: | ---: |\n| 1 | 99.42 |\n| 2 | 100.1 |\n')
})
test('绩点照管理办法第八条算', () => {
  const row = (credit: string, score: string) => ({ name: '', credit, score })
  expect(read(row('5', '95'))).toMatchObject({ point: 4.3 })
  expect(read(row('5', '94.5'))).toMatchObject({ point: 4 })
  expect(read(row('5', '60'))).toMatchObject({ point: 1 })
  expect(read(row('5', '59'))).toMatchObject({ point: 0 })
  expect(read(row('2', 'P'))).toBe('pass')
  expect(read(row('x', '90'))).toBe('学分不对')
  expect(read(row('2', '120'))).toMatch(/0 到 100/)
  expect(sum([row('5', '95'), row('5', '85'), row('2', 'P')])).toEqual({ credit: 10, gpa: 4, mean: 90 })
})
test('文本统计', () => {
  const c = count('今天看了 3 页 Linux 讲义，don\'t panic。\n\n第二段。')
  expect(c).toMatchObject({ han: 10, english: 3, paragraphs: 2, lines: 3 })
  expect(c.word).toBe(10 + 3 + 4)
  expect(top('了了的', 'han')).toEqual([['了', 2], ['的', 1]])
})
test('颜色对比', () => {
  expect(contrast(parseColor('#000')!, parseColor('white') ?? [255, 255, 255])).toBeCloseTo(21)
  expect(contrast(parseColor('#767676')!, [255, 255, 255])).toBeGreaterThan(4.5)
  expect(parseColor('rgb(27, 35, 32)')).toEqual([27, 35, 32])
  expect(parseColor('#12345')).toBeNull()
  const fix = nudge(parseColor('#aaaaaa')!, [255, 255, 255], 4.5)!
  expect(contrast(fix, [255, 255, 255])).toBeGreaterThanOrEqual(4.5)
  expect(hex(fix)).toMatch(/^#7/)
})
