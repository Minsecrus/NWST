import { beforeEach, describe, expect, test } from 'vitest'
import { findRepo, loadRepos, subject, type Repo } from '@/kernel/git'
import { makeCommit } from '@/kernel/git/hosted'
import { T } from '@/kernel/clock'
import { game } from '@/kernel/store'
import { act, worldNow } from '@/world/ledger'
import { arriving } from '@/world/mail'
import { ME } from '@/world/me'
import { PAST } from './data/past'
import { play, type Hub } from './state'
import { warm } from './world'

const base = await loadRepos()
beforeEach(() => {
  game().reset()
  game().set({ clock: T(1, '10:00'), cap: T(5, '23:59') })
})
const hub = (): Hub => play(worldNow(), base, PAST)
const repo = (p: string): Repo => findRepo(hub().repos, p)!
const go = (clock: number) => (game().set({ clock }), hub())
const file = (r: Repo, path: string, ref = r.head) => r.blobs[r.commits[r.branches[ref]].tree[path]]
const who = { name: ME.name, email: ME.mail }

/** 派生、改一个文件、提请求，像在网页上点的那样 */
function propose(target: string, path: string, edit: (old: string) => string | null, title: string, body = '') {
  const mine = `${ME.user}/${target.split('/')[1]}`
  if (!repo(mine)) act('git.repo', { path: mine, desc: '', from: target })
  const branch = 'patch-1'
  commit(mine, branch, { [path]: edit(file(repo(mine), path) ?? '') }, title)
  const n = Math.max(0, ...(hub().threads[target] ?? []).map((t) => t.n)) + 1
  act('git.pull', { repo: target, n, title, body, base: 'main', from: mine, ref: branch })
  return () => hub().threads[target].find((t) => t.n === n)!
}
function commit(path: string, branch: string, files: Record<string, string | null>, message: string) {
  const r = repo(path)
  const w = worldNow()
  const { commit: c, pack } = makeCommit(r, r.branches[branch] ?? r.branches[r.head] ?? null, { author: who, date: new Date(Date.UTC(2026, 8, 20, 16) + w.clock * 60000).toISOString().replace('.000Z', '+00:00'), message }, files)
  act('git.push', { repo: path, ref: 'refs/heads/' + branch, to: c.hash, ...pack })
  return c.hash
}

describe('自己的仓库', () => {
  test('新建、提交、改名、改默认分支、删除', () => {
    act('git.repo', { path: 'xz_lu/lab', desc: '作业' })
    expect(repo('xz_lu/lab').branches).toEqual({})
    const h = commit('xz_lu/lab', 'main', { 'a.md': '# a\n' }, '第一次')
    expect(file(repo('xz_lu/lab'), 'a.md')).toBe('# a\n')
    commit('xz_lu/lab', 'dev', { 'b.md': 'b\n' }, '第二次')
    act('git.set', { repo: 'xz_lu/lab', head: 'dev', desc: '改了' })
    act('git.move', { repo: 'xz_lu/lab', to: 'xz_lu/lab-1' })
    expect(repo('xz_lu/lab')).toBeUndefined()
    expect(repo('xz_lu/lab-1').head).toBe('dev')
    expect(repo('xz_lu/lab-1').desc).toBe('改了')
    // 终端里远端还是旧地址，照样推得进来
    act('git.push', { repo: 'xz_lu/lab', ref: 'refs/heads/old', to: h, commits: [], blobs: {} })
    expect(repo('xz_lu/lab-1').branches.old).toBe(h)
    act('git.drop', { repo: 'xz_lu/lab-1' })
    expect(repo('xz_lu/lab-1')).toBeUndefined()
    expect(hub().events.some((e) => e.repo === 'xz_lu/lab-1')).toBe(false)
  })
  test('终端直接推一个新名字，建好并且是私有的', () => {
    const { commit: c, pack } = makeCommit({ path: 'xz_lu/x', desc: '', head: 'main', branches: {}, tags: {}, commits: {}, blobs: {} }, null, { author: who, date: '2026-09-21T10:00:00+08:00', message: 'init' }, { 'main.c': 'int main(void) { return 0; }\n' })
    act('git.push', { repo: 'xz_lu/x', ref: 'refs/heads/main', to: c.hash, ...pack })
    expect(hub().meta['xz_lu/x'].vis).toBe('private')
    expect(repo('xz_lu/x').commits[c.hash].message).toBe('init')
  })
  test('别人的仓库推不进去', () => {
    const r = repo('cy_ops/cs1002a-lab')
    const { commit: c, pack } = makeCommit(r, r.branches.main, { author: who, date: '2026-09-21T10:00:00+08:00', message: 'x' }, { 'x': 'x' })
    act('git.push', { repo: r.path, ref: 'refs/heads/main', to: c.hash, ...pack })
    expect(repo(r.path)).toBe(r)
  })
  test('公开仓库里有密码，站长来开议题；删掉再推，提醒历史里还有', () => {
    act('git.repo', { path: 'xz_lu/bot', desc: '' })
    commit('xz_lu/bot', 'main', { 'conf.py': 'USER = "xz_lu"\nPASSWORD = "hunter2hunter2"\n' }, '能用了')
    const [t] = go(T(1, '12:00')).threads['xz_lu/bot']
    expect(t.title).toContain('conf.py')
    expect(t.body).toContain('第 2 行')
    commit('xz_lu/bot', 'main', { 'conf.py': null }, '删掉')
    const [u] = go(T(1, '14:00')).threads['xz_lu/bot']
    expect(u.state).toBe('closed')
    expect(u.items.at(-2)!.text).toContain('那次提交里还能看到')
    expect(hub().notes.map((n) => n.by)).toContain('shiyu')
  })
  test('私有的不管', () => {
    act('git.repo', { path: 'xz_lu/bot', desc: '', vis: 'private' })
    commit('xz_lu/bot', 'main', { '.env': 'TOKEN=abcdef123456\n' }, 'x')
    expect(go(T(2, '12:00')).threads['xz_lu/bot'] ?? []).toEqual([])
  })
})

describe('给别人提请求', () => {
  test('修好开着的议题：合进去，议题关掉，提交真的在 main 上', () => {
    const t = propose('zhangke7/kebiao-ics', 'kebiao.py', (s) => s.replace('# 提前几分钟响', 'SKIP = {"2026-09-25", "2026-09-26", "2026-09-27", "2026-10-01", "2026-10-02", "2026-10-03", "2026-10-04", "2026-10-05", "2026-10-06", "2026-10-07"}\n\n# 提前几分钟响').replace('            print("BEGIN:VEVENT")', '            if d.isoformat() in SKIP:\n                continue\n            print("BEGIN:VEVENT")'), '放假的日子不响')
    expect(t().state).toBe('open')
    go(T(2, '12:20'))
    expect(t().state).toBe('merged')
    const r = repo('zhangke7/kebiao-ics')
    expect(file(r, 'kebiao.py')).toContain('in SKIP')
    expect(subject(r.commits[r.branches.main])).toBe('Merge pull request #4 from xz_lu/patch-1')
    expect(hub().threads['zhangke7/kebiao-ics'].find((x) => x.n === 3)!.state).toBe('closed')
  })
  test('只写了一半：说清楚差什么，补上再推就合', () => {
    const t = propose('zhangke7/kebiao-ics', 'kebiao.py', (s) => s.replace('# 提前几分钟响', 'SKIP = {"2026-09-25"}\n# 提前几分钟响'), '中秋不响')
    go(T(1, '17:00'))
    expect(t().state).toBe('open')
    expect(t().items.at(-1)!.text).toContain('国庆')
    commit('xz_lu/kebiao-ics', 'patch-1', { 'kebiao.py': file(repo('xz_lu/kebiao-ics'), 'kebiao.py', 'patch-1').replace('"2026-09-25"', '"2026-09-25", "2026-10-01"').replace('            print("BEGIN:VEVENT")', '            if str(d) in SKIP:\n                continue\n            print("BEGIN:VEVENT")') }, '国庆也加上')
    go(T(2, '12:20'))
    expect(t().state).toBe('merged')
  })
  test('线代第四题：对的合，错的说错在哪', () => {
    const half = propose('yizhou/linear-b-exams', '2021.ans.md', (s) => s.replace('diag(4, 4, 1)', 'diag(1, 1, 4)'), '第四题 diag')
    go(T(2, '12:20'))
    expect(half().items.at(-1)!.text).toContain('特征值写的是 4、4、1')
    commit('xz_lu/linear-b-exams', 'patch-1', { '2021.ans.md': file(repo('xz_lu/linear-b-exams'), '2021.ans.md', 'patch-1').replace('特征值是 4、4、1', '特征值是 1、1、4').replace('λ = 1：', 'λ = X：').replace('λ = 4：', 'λ = 1：').replace('λ = X：', 'λ = 4：') }, '改全')
    go(T(3, '16:10'))
    expect(half().state).toBe('merged')
  })
  test('菜单：格式不对打回，没吃过不收，吃过才收', () => {
    const t = propose('jianghe/chi-shenme', 'canteen.txt', (s) => s + '西区 螺蛳粉 14元\n', '加螺蛳粉')
    go(T(1, '15:00'))
    expect(t().items.at(-1)!.text).toContain('不要带“元”')
    commit('xz_lu/chi-shenme', 'patch-1', { 'canteen.txt': file(repo('xz_lu/chi-shenme'), 'canteen.txt', 'patch-1').replace('14元', '14') }, '去掉元')
    go(T(1, '17:30'))
    expect(t().items.at(-1)!.text).toBe('你吃过吗？')
    act('git.say', { repo: 'jianghe/chi-shenme', n: t().n, text: '吃过，昨天中午' })
    go(T(2, '12:00'))
    expect(t().state).toBe('merged')
    // 别人周二也推了一次，两处都在
    go(T(2, '13:00'))
    expect(file(repo('jianghe/chi-shenme'), 'canteen.txt')).toMatch(/东区二楼 鲜肉月饼 4\.5[\s\S]*西区 螺蛳粉 14/)
  })
  test('C 代码先编译，编译不过不合', () => {
    const t = propose('xuanyi/2048-tty', '2048.c', (s) => s.replace('int stuck(void) {', 'int stuck(void) {\n    int k = 0'), '改一下 stuck')
    go(T(2, '12:20'))
    expect(t().state).toBe('open')
    expect(t().items.at(-1)!.text).toMatch(/编译不过[\s\S]*2048\.c:\d+/)
  })
  test('没人维护的讲义不合，main 不动', () => {
    const t = propose('cy_ops/cs1002a-lab', 'README.md', (s) => s + '\n补一句。\n', 'README 补一句')
    go(T(2, '12:20'))
    expect(t().state).toBe('closed')
    expect(repo('cy_ops/cs1002a-lab')).toBe(findRepo(base, 'cy_ops/cs1002a-lab'))
  })
  test('试按钮的、带密码的、只动空格的', () => {
    const a = propose('nwlug/wiki', 'wifi.md', (s) => s + 'test\n', 'test')
    go(T(1, '16:00'))
    expect(a().state).toBe('closed')
    const b = propose('huazimo/ics-notes', 'bits.md', (s) => s + 'password = "abcdefg123"\n', '加一行')
    go(T(1, '18:00'))
    expect(b().state).toBe('closed')
    expect(b().items.at(-2)!.text).toContain('作废')
  })
})

describe('议题', () => {
  test('加源要三件事，回信按时间到，也发邮件', async () => {
    await warm()
    act('git.issue', { repo: 'nwlug/services', n: 10, title: '能不能加一个 julia 的源', body: '谢谢' })
    const before = arriving(worldNow()).filter((m) => m.id.startsWith('git.'))
    expect(before).toHaveLength(0)
    const h = go(T(1, '15:00'))
    const t = h.threads['nwlug/services'].find((x) => x.n === 10)!
    expect(t.items[0]).toMatchObject({ by: 'zhuangx' })
    expect(t.items[0].text).toContain('上游地址')
    expect(arriving(worldNow()).filter((m) => m.id.startsWith('git.'))).toHaveLength(1)
    act('git.me', { mail: false })
    act('git.say', { repo: 'nwlug/services', n: 10, text: '镜像站今天下午还特别慢，打开目录要十几秒，用的是宿舍网线' })
    go(T(2, '12:20'))
    expect(hub().notes.length).toBeGreaterThan(1)
    expect(arriving(worldNow()).filter((m) => m.id.startsWith('git.'))).toHaveLength(1)
  })
  test('校园网的问题指到网信中心并关掉', () => {
    act('git.issue', { repo: 'nwlug/services', n: 10, title: '宿舍断网了', body: '9 号楼' })
    const t = go(T(1, '17:00')).threads['nwlug/services'].find((x) => x.n === 10)!
    expect(t.state).toBe('closed')
  })
  test('半夜提的，第二天醒了才回', () => {
    game().set({ clock: T(3, '01:30') })
    act('git.issue', { repo: 'nwlug/services', n: 14, title: 'freeshell 登不上', body: '' })
    expect(go(T(3, '09:00')).threads['nwlug/services'].find((x) => x.n === 14)!.items).toHaveLength(0)
    expect(go(T(3, '16:10')).threads['nwlug/services'].find((x) => x.n === 14)!.items.length).toBeGreaterThan(0)
  })
  test('这一周里别人开的议题按时间出现，编号接在我的后面', () => {
    act('git.issue', { repo: 'nwlug/services', n: 10, title: '工具箱的绩点算得不对', body: '' })
    const all = go(T(3, '23:59')).threads['nwlug/services']
    expect(all.map((t) => t.n)).toEqual(all.map((_, i) => i + 1))
    expect(all.at(-1)!.by).toBe('yuwb')
  })
})

test('历史里的合并请求都找得到对应的提交', () => {
  for (const t of PAST)
    for (const i of t.items)
      if (i.t === 'merge') expect(Object.values(findRepo(base, t.repo)!.commits).some((c) => subject(c) === i.text), `${t.repo}#${t.n}`).toBe(true)
})
test('同一段时间里反复推导，得到同一个对象', () => {
  const a = hub()
  game().tick()
  expect(hub()).toBe(a)
})
