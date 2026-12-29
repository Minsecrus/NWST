import { half, type Judged } from './mark'
import type { Extra } from './extra'
import type { Doc } from './world'

// 通识课和英语、思政的第一次作业。没有标准答案，看切不切题、写没写够、具不具体。

const STALE = /随着[^，。]{0,14}(发展|进步|到来)|众所周知|综上所述|当今社会|具有重要(的)?意义|不可或缺|with the (rapid )?development of/i
const ROBOT = /作为(一个|一名)?\s*(ai|人工智能|大?语言模型|大模型)|as an ai|希望(这|以上|本)?.{0,10}有(所)?帮助/i
/** 写得好的时候说什么，按老师轮着来 */
const GOOD = ['写得具体，我看见了那个地方。', '这一段是你自己的话，保持住。', '好。第二段可以单独再写一篇。', '读完想多问你两句，下次课间来找我。', '不长，但是每句都有用。', '例子选得好，下次课我想念给大家听，不念名字。']

export function essay(hw: NonNullable<Extra['hw']>, teacher: string, course: string, text: string, files: Doc[]): Judged {
  const notes = files.filter((f) => !f.text.trim()).map((f) => `附件 ${f.name} 打开是空的。`)
  const all = [text, ...files.map((f) => f.text)].join('\n').trim()
  const english = course.startsWith('ENGL')
  const size = english ? all.split(/\s+/).filter((x) => /[a-z]/i.test(x)).length : [...all.replace(/\s/g, '')].length
  const out = (n: number, say: string): Judged => ({ marks: [{ n: hw.title, got: n, full: 10, say }], score: half(n), full: 10, notes })
  if (!all) return out(0, '没有写。')
  if (english && /[一-鿿]{6,}/.test(all)) return out(2, 'Please write it in English. 写错没有关系，用中文写就没法改了。')
  if (ROBOT.test(all)) return out(1, english ? 'This was not written by you. Come and see me after class.' : '这一段不是你写的。下次课后留一下，你给我讲讲每一句是什么意思。')
  const hits = hw.keys.filter((k) => all.toLowerCase().includes(k.toLowerCase())).length
  if (!hits) return out(size > hw.min / 2 ? 2 : 1, english ? 'I cannot find the place you are describing. Read the task again.' : '没有看出来和题目有什么关系，请再读一遍题目。')
  let n = Math.min(4, 1 + hits) + 4 * Math.min(1, size / hw.min)
  const say: string[] = []
  if (size < hw.min * 0.8) say.push(english ? `${hw.min} words at least, you wrote ${size}. Add what you saw, heard or smelled.` : `至少写 ${hw.min} 字，你写了 ${size} 字，话没有说完。`)
  const detail = /\d|[“"「].+?[”"」]|点钟|昨天|那天|上周/.test(all)
  if (detail || english) n += 2
  else say.push('再具体一点：哪一天，在哪里，原话是怎么说的。')
  if (STALE.test(all)) {
    n -= 1.5
    say.push(english ? 'I asked you not to start with “With the development of”.' : `“${STALE.exec(all)![0]}”这样的话删掉，文章不会少任何东西。`)
  }
  if (english && /(^|[^a-z])i([^a-z]|$)/.test(all)) (n -= 0.5), say.push('“I” is always a capital letter.')
  if (course.startsWith('PE') && /没(有)?(做|练|跑|动)/.test(all)) (n = Math.min(n, 6)), say.unshift('诚实。从今天开始补，一周三次，每次二十分钟。')
  n = Math.max(1, Math.min(10, n))
  return out(n, say.length ? say.slice(0, 2).join('') : english ? 'Clear and concrete. I could walk there with my eyes closed.' : GOOD[(teacher.charCodeAt(0) + teacher.charCodeAt(1)) % GOOD.length])
}
