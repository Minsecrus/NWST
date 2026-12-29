import { describe, expect, it } from 'vitest'
import { LAB } from '@/kernel/facts'
import { game } from '@/kernel/store'
import type { Io } from '@/kernel/term'
import { attach, session, type Seen } from './machine'

/** 依次敲入 lines，敲完就关掉页面。返回屏幕文字和报告过的命令 */
async function play(lines: string[]) {
  let out = ''
  const seen: Seen[] = []
  const where: string[] = []
  const typed = [...lines]
  let closed = false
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
      if (typed.length) {
        out += typed[0] + '\n'
        return Promise.resolve(typed.shift()!)
      }
      closed = true
      done()
      return new Promise(() => {})
    },
  }
  let done = () => {}
  const detach = attach()
  await new Promise<void>((r) => {
    done = r
    void session({ report: (s) => seen.push(s), moved: (w) => where.push(w), cols: () => 80 })(io)
  })
  detach()
  return { out: out.replace(/\x1b\[[0-9;]*m/g, ''), seen, where }
}

describe('freeshell', () => {
  it('登录后家目录里有该有的东西', async () => {
    const { out, where, seen } = await play(['ls -a', 'cd cs1002a-lab', 'git status'])
    expect(out).toContain('.  ..  .bashrc  README  cs1002a-lab  notes\n')
    expect(out).toContain('On branch main')
    expect(out).not.toMatch(/command not found|undefined/)
    expect(where.at(-1)).toBe('~/cs1002a-lab')
    expect(seen[0]).toEqual({ title: '$ ls -a', output: '.  ..  .bashrc  README  cs1002a-lab  notes\n' })
  })
  it('改动和历史留得住，reset-home 能还原', async () => {
    await play(['echo hi > keep.txt', "echo \"alias hey='echo hey'\" >> .bashrc", 'rm -rf cs1002a-lab'])
    game().set({ flags: JSON.parse(JSON.stringify(game().flags)) })
    const a = await play(['cat keep.txt; hey; ls', 'history 3'])
    expect(a.out).toContain('hi\nhey\nREADME  keep.txt  notes\n')
    expect(a.out).toContain('rm -rf cs1002a-lab')
    const b = await play(['reset-home', 'y', 'ls'])
    expect(b.out).toContain('README  cs1002a-lab  notes\n')
  })
  it('退出后可以重新登录', async () => {
    const { out } = await play(['exit', '', 'pwd'])
    expect(out).toContain('/home/xz_lu\n')
  })
  it('ssh 解析与退路', async () => {
    const { out } = await play(['ssh nope.example', 'ssh -p 22 a@10.4.0.12', `ssh ${LAB.user}@${LAB.host} -p ${LAB.port}`, 'exit', 'ssh', 'ssh -p x h'])
    expect(out).toContain('ssh: Could not resolve hostname nope.example: Name or service not known')
    expect(out).toContain('ssh: connect to host 10.4.0.12 port 22: Connection timed out')
    expect(out).toContain(`login: exit\nConnection to ${LAB.host} closed.\n`)
    expect(out).toContain('usage: ssh')
    expect(out).toContain("Bad port 'x'")
  })
})
