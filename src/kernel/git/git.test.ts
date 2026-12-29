import { readFileSync } from 'node:fs'
import { beforeEach, describe as group, expect, test } from 'vitest'
import { LAB } from '../facts'
import { plain } from '../sh/fmt'
import type { CmdCtx, Vfs } from '../sh/types'
import { createVfs } from '../sh/vfs'
import { cloneInto, gitCmd } from './cmd'
import { diffText } from './diff'
import { blame, describe, diffTrees, findRepo, loadRepos, log, resolveRef } from './index'
import { buildTrees, commitText, hashObject, tagText } from './object'

const repos = await loadRepos()
const lab = findRepo(repos, 'cy_ops/cs1002a-lab')!
const by = (message: string) => Object.values(lab.commits).find((c) => c.message === message)!

group('对象格式', () => {
  test('空 blob 与空树是 Git 里那两个众所周知的哈希', () => {
    expect(hashObject('blob', '')).toBe('e69de29bb2d1d6434b8b29ae775ad8c2e48c5391')
    expect(buildTrees({}).root).toBe('4b825dc642cb6eb9a060e54bf8d69288fbee4904')
  })
  test('repos.json 里每个哈希都能重新算出来', () => {
    expect(repos.length).toBeGreaterThan(5)
    for (const r of repos) {
      for (const [h, text] of Object.entries(r.blobs)) expect(hashObject('blob', text)).toBe(h)
      for (const c of Object.values(r.commits)) expect(hashObject('commit', commitText(c, buildTrees(c.tree).root))).toBe(c.hash)
      for (const [name, t] of Object.entries(r.annotated ?? {})) expect(hashObject('tag', tagText(name, t))).toBe(t.hash)
    }
  })
})

group('剧情要用到的历史', () => {
  const slip = by('lab3: update handout')
  const undo = Object.values(lab.commits).find((c) => c.message.startsWith('Revert '))!
  const again = by('lab3: update handout (this time without my own stuff)')
  test('误推、撤回、重推依次相接', () => {
    expect([slip.date, undo.date, again.date].map((d) => d.slice(0, 16))).toEqual(['2014-11-12T23:41', '2014-11-12T23:44', '2014-11-12T23:52'])
    expect(undo.parents).toEqual([slip.hash])
    expect(again.parents).toEqual([undo.hash])
    expect(undo.message).toBe(`Revert "lab3: update handout"\n\nThis reverts commit ${slip.hash}.`)
    expect(undo.tree).toEqual(lab.commits[slip.parents[0]].tree)
    expect(diffTrees(lab, slip.tree, again.tree).map((f) => f.path)).toEqual(['ops/b4-notes.md'])
  })
  test('备忘内容', () => {
    const memo = lab.blobs[slip.tree['ops/b4-notes.md']]
    for (const s of ['GRID-M04', LAB.user, LAB.opsKey, LAB.oldSeed, 'token = HMAC(ops_key, host|port|vlan|seed)']) expect(memo).toContain(s)
    expect(memo).not.toContain(LAB.seed)
    expect(memo).not.toMatch(/agent|引导|代理|\bAI\b/i)
    expect(memo.trimEnd().split('\n').pop()).toBe('b4ctl --quorum-halt   # 仅本地控制台')
  })
  test('留信只在 eof-4102 和 grad-20160624 上', () => {
    const at = lab.branches['eof-4102']
    expect(lab.tags['grad-20160624']).toBe(at)
    expect(lab.annotated!['grad-20160624'].date).toMatch(/^2016-06-24T02:17/)
    expect(lab.blobs[lab.commits[at].tree['.override_letter.asc']]).toBe(readFileSync(new URL('../../data/override_letter.asc', import.meta.url), 'utf8').replace(/\r\n/g, '\n'))
    expect(lab.commits[lab.branches.main].tree['.override_letter.asc']).toBeUndefined()
  })
})

test('diff 的块头带上一行顶格的上下文，末尾缺换行也算改动', () => {
  const a = 'int main(void)\n{\n    a();\n    b();\n    c();\n    d();\n    e();\n    f();\n}\n'
  const [h] = diffText(a, a.replace('e();', 'x();'))
  expect(h).toMatchObject({ oldStart: 4, oldLines: 6, newStart: 4, newLines: 6, section: 'int main(void)' })
  expect(diffText('x\n', 'x')[0].lines).toEqual([{ op: '-', text: 'x' }, { op: '+', text: 'x', noeol: true }])
  expect(diffText('', 'x\n')[0]).toMatchObject({ oldStart: 0, oldLines: 0, newStart: 1, newLines: 1 })
})

test('blame、按路径 log、describe', () => {
  const rows = blame(lab, lab.branches.main, 'lab1/btest.c')
  expect(rows.find((l) => l.text.includes('(long long)x + y'))!.commit.message).toMatch(/^lab1: btest 在 32 位系统上判错/)
  expect(log(lab, lab.branches.main, { paths: ['lab2/tests/count.hex'] }).map((c) => c.message.split('\n')[0])).toEqual(['lab2: count.hex 的 BR 跳错了一格', 'lab2: LC-3 模拟器'])
  expect(describe(lab, lab.branches.main)).toMatch(/^2015fall-2-g[0-9a-f]{7}$/)
  expect(resolveRef(lab, lab.branches.main.slice(0, 6))).toBe(lab.branches.main)
})

group('git 命令', () => {
  let vfs: Vfs
  const DIR = '/home/u/lab'
  const git = async (line: string, cwd = DIR) => {
    let out = ''
    const put = (t: string) => void (out += t.replace(/\n$/, '') + '\n')
    const c = { sh: { vfs, cwd, opts: { vfs, user: 'u', host: 'leaf', home: '/home/u' } }, args: line.split(' '), stdin: '', piped: false, out: put, err: put, io: { sleep: async () => {} } }
    const code = (await gitCmd(c as unknown as CmdCtx)) ?? 0
    return { out: plain(out), code }
  }
  beforeEach(async () => {
    vfs = createVfs({ '/home/u/': '' }, { owner: 'u' })
    await cloneInto(vfs, lab.path, DIR, 'u')
  })

  test('克隆下来是干净的，默认看不到留信', async () => {
    expect((await git('status')).out).toBe("On branch main\nYour branch is up to date with 'origin/main'.\n\nnothing to commit, working tree clean\n")
    expect((await git('branch -a')).out).toBe('* main\n  remotes/origin/HEAD -> origin/main\n  remotes/origin/eof-4102\n  remotes/origin/main\n')
    expect((await git('tag')).out).toBe('2014fall\n2015fall\ngrad-20160624\n')
    expect(vfs.list(DIR)).not.toContain('.override_letter.asc')
  })
  test('切到标签再切回来，未跟踪的文件一直在', async () => {
    vfs.write(DIR + '/mine.txt', 'x\n')
    expect((await git('checkout grad-20160624')).out).toMatch(/HEAD is now at [0-9a-f]{7} eof\n$/)
    expect(vfs.list(DIR)).toEqual(expect.arrayContaining(['.override_letter.asc', 'mine.txt']))
    expect((await git('status')).out).toMatch(/^HEAD detached at grad-20160624\nUntracked files:/)
    await git('switch -')
    expect(vfs.list(DIR)).toContain('mine.txt')
    expect(vfs.list(DIR)).not.toContain('.override_letter.asc')
    expect((await git('reflog')).out.split('\n')[0]).toMatch(/HEAD@\{0\}: checkout: moving from [0-9a-f]{40} to main$/)
  })
  test('远端分支名可以直接切，会建立跟踪', async () => {
    expect((await git('checkout eof-4102')).out).toContain("branch 'eof-4102' set up to track 'origin/eof-4102'.")
    expect(vfs.stat(DIR + '/.override_letter.asc')).toBeTruthy()
  })
  test('本地改动会挡住切换', async () => {
    vfs.write(DIR + '/README.md', '改了\n')
    const r = await git('checkout 2014fall')
    expect(r.code).toBe(1)
    expect(r.out).toContain('would be overwritten by checkout:\n\tREADME.md\n')
    await git('checkout README.md')
    expect((await git('status -s')).out).toBe('')
  })
  test('被撤回的备忘仍然翻得到', async () => {
    expect((await git('log --oneline -S ops_key')).out.split('\n').map((l) => l.slice(8))).toEqual(['Revert "lab3: update handout"', 'lab3: update handout', ''])
    const id = by('lab3: update handout').hash.slice(0, 7)
    expect((await git(`show ${id}`)).out).toContain(`+- ops_key = ${LAB.opsKey}`)
    expect((await git(`show ${id}:ops/b4-notes.md`)).out).toContain(LAB.oldSeed)
  })
  test('--graph 画出合并', async () => {
    const lines = (await git('log --graph --format=%s 2014fall')).out.split('\n')
    const at = lines.findIndex((l) => l.includes('#1 from'))
    expect(lines.slice(at, at + 6)).toEqual([
      '*   Merge pull request #1 from hemu/typo',
      '|\\  ',
      '| * lab1: 补马 -> 补码，算数右移 -> 算术右移',
      '* | lab1: btest 在 32 位系统上判错 add_ok',
      '|/  ',
      '* 敲 make 看看环境装好没有',
    ])
  })
  test('报错和真的一样', async () => {
    expect(await git('log nosuch')).toEqual({ code: 128, out: "fatal: ambiguous argument 'nosuch': unknown revision or path not in the working tree.\nUse '--' to separate paths from revisions, like this:\n'git <command> [<revision>...] -- [<file>...]'\n" })
    expect(await git('status', '/home/u')).toEqual({ code: 128, out: 'fatal: not a git repository (or any of the parent directories): .git\n' })
    expect((await git('stauts')).out).toBe("git: 'stauts' is not a git command. See 'git --help'.\n\nThe most similar command is\n\tstatus\n")
    expect((await git('clone https://git.lug.nwst.edu.cn/cy_ops/nothing', '/home/u')).code).toBe(128)
  })
  test('clone 命令', async () => {
    const r = await git('clone git.lug.nwst.edu.cn/cs1001a/oj-template', '/home/u')
    expect(r.out).toMatch(/^Cloning into 'oj-template'\.\.\.\n/)
    expect(vfs.read('/home/u/oj-template/main.c')).toContain('scanf')
  })
})
