import { expect, test } from 'vitest'
import type { Io } from '@/kernel/term'
import { attach, session } from '@/sites/freeshell/machine'
import { EXERCISES } from './data/exercises'

/** 在 Freeshell 里照着敲一遍，返回屏幕上的字 */
async function play(lines: string[]) {
  let out = ''
  let closed = false
  let done = () => {}
  const typed = [...lines]
  const io: Io = {
    print: (t = '') => void (out += t.replace(/\n$/, '') + '\n'),
    write: (t) => void (out += t),
    clear: () => void (out = ''),
    sleep: async () => {},
    get closed() {
      return closed
    },
    ask(p) {
      out += p
      if (typed.length) return Promise.resolve(typed.shift()!)
      closed = true
      done()
      return new Promise(() => {})
    },
  }
  const detach = attach()
  await new Promise<void>((r) => {
    done = r
    void session({ report: () => {}, moved: () => {}, cols: () => 80 })(io)
  })
  detach()
  return out.replace(/\x1b\[[0-9;]*m/g, '')
}

for (const [slug, list] of Object.entries(EXERCISES))
  test(`${slug} 的练习照着敲能做出来`, async () => {
    for (const x of list) {
      if (x.keys) continue
      const out = await play(x.try)
      expect(out, x.try.join(' ; ')).toContain(x.see)
      expect(out, x.try.join(' ; ')).not.toMatch(/command not found|is not a git command|syntax error|invalid option|unimplemented/)
    }
  })
