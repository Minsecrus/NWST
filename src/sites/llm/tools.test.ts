import { describe, expect, it } from 'vitest'
import { T } from '@/kernel/clock'
import { codeIn, explain, PIECES, runC, runPy, write } from './code'
import { fixes, mend, toFix } from './fix'
import { draft } from './letter'
import { dayIn, daysIn } from './when'
import { translate } from './words'

const NOW = T(1, '09:40')
describe('看代码', () => {
  it('写出来的小程序都能跑', () => {
    for (const p of PIECES) {
      const [c, py] = [runC(p.c), runPy(p.py)]
      expect(c, p.name).toMatchObject({ ok: true, complaint: '', code: 0 })
      expect(c.output.trim(), p.name).not.toBe('')
      expect(py, p.name).toMatchObject({ ok: true, complaint: '' })
    }
  })
  it('解释并照着跑一遍', () => {
    const q = '帮我看看这段代码\n#include <stdio.h>\nint main(void) {\n    int s = 0;\n    for (int i = 1; i <= 10; i++)\n        s += i;\n    printf("%d\\n", s);\n    return 0;\n}'
    const c = codeIn(q)!
    expect(c).toMatchObject({ lang: 'c', rest: '帮我看看这段代码' })
    const a = explain(c.code, c.lang, c.rest)
    for (const s of ['55', '从 1 走到 10（包括它）', 's 加上 i']) expect(a).toContain(s)
  })
  it('编译不过、写错等号、Python 报错', () => {
    expect(explain('#include <stdio.h>\nint main(void) {\n    printf("hi\\n")\n    return 0;\n}', 'c', '')).toContain('少了分号')
    expect(explain('int main(void) {\n    int x = 1;\n    if (x = 0)\n        x = 2;\n    return x;\n}', 'c', '')).toContain('是赋值，不是比较')
    const p = codeIn('为什么报错\n```python\nprint("a" + 1)\n```')!
    expect(explain(p.code, p.lang, p.rest)).toContain('字符串和数字不能直接相加')
  })
  it('普通提问不当成代码', () => {
    for (const q of ['退课退不掉', '10.4.0.2 是什么', 'print 是什么意思', 'squeue 怎么用；急']) expect(codeIn(q)).toBeNull()
  })
  it('按要求写', () => {
    expect(write('用 python 写个冒泡排序')).toContain('a[j], a[j + 1] = a[j + 1], a[j]')
    expect(write('冒泡排序怎么写')).toContain('#include')
    expect(write('冒泡排序是什么')).toBeNull()
  })
})
describe('起草', () => {
  it.each([
    ['帮我写个请假条，明天发烧去不了', ['方晓岚老师', '发烧', '9 月 22 日', '陆行舟']],
    ['写一张假条 周四晚上家里有事', ['9 月 24 日晚上', '家中有事', '请事假']],
    ['帮我写请假条，数分课，后天头疼', ['顾怀谨老师', '9 月 23 日', '数学分析 A1课']],
    ['写封邮件给秦越老师，力学作业想晚交几天', ['秦越老师您好', '申请延期', 'PB26110204']],
    ['帮我写检讨书 迟到', ['上课迟到', '检讨书']],
    ['给钱老师写邮件说课表多了一门课', ['钱玉琴老师', '工单号']],
  ] as const)('%s', (q, want) => {
    const a = draft(q, NOW)
    for (const s of want) expect(a).toContain(s)
  })
  it('没说要写就不接', () => expect(draft('怎么请假', NOW)).toBeNull())
})
describe('日子', () => {
  it.each([['明天有课吗', 1, '明天'], ['那周五呢', 4, '周五'], ['下周一', 7, '下周一'], ['9月24日', 3, '9 月 24 日'], ['25号', 4, '9 月 25 日'], ['10月8日', 17, '10 月 8 日'], ['周日', 6, '周日'], ['国庆', 10, '国庆']])('%s', (q, day, name) => expect(dayIn(q, NOW)).toEqual({ day, name }))
  it('一段', () => {
    expect(daysIn('周三到周五', NOW)).toEqual([2, 3, 4])
    expect(daysIn('明天请三天假', NOW)).toEqual([1, 2, 3])
  })
})
describe('改句子', () => {
  it.each([
    ['通过这次实验，使我明白了误差的来源。', '通过这次实验，我明白了误差的来源。'], ['大约有二十个人左右', '大约有二十个人'], ['为了防止不再发生类似的错误', '为了防止发生类似的错误'], ['他跑的很快', '他跑得很快'], ['我们要认真的完成作业', '我们要认真地完成作业'], ['登陆教务系统', '登录教务系统'], ['我以经交了,谢谢', '我已经交了，谢谢'],
  ])('%s', (a, b) => expect(fixes(a).text).toBe(b))
  it('认得出要改哪一段', () => {
    expect(toFix('帮我改一下病句：通过学习，使我进步了')).toBe('通过学习，使我进步了')
    expect(toFix('这句话通顺吗 “他说的很好”')).toBe('他说的很好')
    expect(toFix('退课怎么退')).toBeNull()
  })
  it('没毛病就说没毛病', () => expect(mend('今天下午在五教自习。')).toContain('没有挑出毛病'))
})
describe('翻译', () => {
  it.each([['eigenvalue 是什么意思', '特征值'], ['收敛用英语怎么说', 'convergence'], ['Segmentation fault (core dumped)', '段错误'], ['quorum是什么意思', '法定人数'], ['undefined reference to `sqrt\' 怎么办', '-lm'], ['翻译 the sequence is bounded and monotone', '有界的']])('%s', (q, a) => expect(translate(q)).toContain(a))
  it('不是翻译就不接', () => { for (const q of ['权限是什么', '你是什么意思', 'squeue 怎么用']) expect(translate(q)).toBeNull() })
})
