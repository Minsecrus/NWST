import { beforeEach, expect, test } from 'vitest'
import { BOARD_LINE, LAB, PLAYER } from '@/kernel/facts'
import { curUrl, game } from '@/kernel/store'
import type { Io } from '@/kernel/term'
import { begin, boardShot } from '../story'
import { consoleShell, opsShell, session, syncClips } from './host'
import { decryptLetter } from './Letter'
import { tagsOf } from './tags'

/** 按顺序喂输入的假终端 */
const feed = (inputs: string[]) => {
  let out = ''
  let i = 0
  const io: Io = {
    print: (t = '') => void (out += t + '\n'),
    write: (t) => void (out += t),
    clear: () => void (out = ''),
    sleep: async () => {},
    ask: async (p) => {
      const a = inputs[i++]
      if (a === undefined) throw new Error('输入用完\n' + out.slice(-600))
      out += p + a + '\n'
      return a
    },
    closed: false,
  }
  return { io, text: () => out }
}
const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, '')

beforeEach(() => {
  game().reset()
  begin()
})

test('只看自己的屏幕登不进去，旧种子会提示过期，正确四元组可以', async () => {
  const t = feed([
    PLAYER.id, '404', '0114-M04-7C8E',
    LAB.user, 'VLAN-404', LAB.oldSeed, LAB.opsKey,
    LAB.user, 'VLAN-408', LAB.seed, LAB.opsKey,
  ])
  await session()(t.io).catch(() => {})
  expect(t.text()).toContain('token mismatch')
  expect(t.text()).toContain('seed expired')
  expect(game().flags.ops).toBeUndefined()

  const ok = feed([PLAYER.id, '404', LAB.seed.toLowerCase(), LAB.user, 'vlan-404', LAB.seed, LAB.opsKey, 'cat /srv/b4/roster.txt', 'exit'])
  // 前面错了三次，会先等 15 秒；假终端的 sleep 是空操作
  await session()(ok.io)
  expect(ok.text()).toContain('课前核验完成')
  expect(game().flags.ops).toBeTruthy()
  expect(plain(ok.text())).toContain('Guide_Node    agent0')
})

test('后台里的每份关键材料都认得出来，且远程不能仲裁', async () => {
  game().flag('ops', { key: LAB.opsKey, seed: LAB.seed })
  const sh = (await opsShell())!
  const { io } = feed([])
  const run = async (l: string) => plain((await sh.run(l, io)).output)
  const want: [string, string][] = [
    ['cat /srv/b4/roster.txt', 'roster'],
    ['b4ctl roster', 'roster'],
    ['cat /srv/b4/protocol-v2014.10.txt', 'protocol'],
    ['cat /srv/b4/queue/next_batch.txt', 'batch'],
    ['tail /var/log/d04/r3_watch.log', 'r3'],
    ['grep 550 /var/log/d04/r3_watch.log | head -3', 'r3'],
    ['cat /var/log/d04/ap_assoc.log', 'ap'],
    ['cd /srv/b4/archive/20141115 && cat ir_counter.txt', 'ir'],
    ['cat room-20141114.txt', 'room2014'],
    ['cat seal-order.txt', 'seal'],
    ['cat purge_audit.txt', 'purge'],
    ['diff report-public.txt report-raw.txt; cat report-raw.txt', 'report'],
    ['scontrol show job 184209', 'scontrol'],
    ['cat /srv/b4/4102/agent0_bridge.py', 'bridge'],
  ]
  for (const [cmd, tag] of want) expect(tagsOf(await run(cmd)).split(' '), cmd).toContain(tag)
  expect(await run('ls /srv/b4')).toContain('protocol-v2014.10.txt')
  expect((await sh.run('b4ctl --quorum-halt', io)).code).toBe(1)
  expect((await sh.run('cat /etc/4102/hw_priv.key', io)).code).not.toBe(0)
  expect((await sh.run('rm /srv/b4/roster.txt', io)).code).not.toBe(0)
})

test('现场：先被驳回，补录离场后仲裁成立', async () => {
  game().flag('ops', { key: LAB.opsKey, seed: LAB.seed })
  game().set({ net: 'lab' })
  game().set({ shots: [boardShot(), { id: '1', title: '名单', url: 'x', at: 0, lines: ['2012-01-01 10:00 zhiluo'] }] })
  const sh = (await consoleShell())!
  const t = feed([])
  const run = async (l: string) => (await sh.run(l, t.io)).code
  expect(await run('b4ctl --quorum-halt')).toBe(1)
  expect(t.text()).toContain('在场   4')
  expect(await run('b4ctl checkout')).toBe(0)
  expect(await run('b4ctl checkout --evidence /media/clips/clip-01.txt')).toBe(1)
  expect(await run('b4ctl checkout --evidence nope.txt')).toBe(1)
  expect(sh.complete('b4ctl checkout --evidence /media/clips/serv').line).toContain(BOARD_LINE.file)
  expect(await run('b4ctl checkout --evidence /media/clips/' + BOARD_LINE.file)).toBe(0)
  expect(await run('b4ctl --quorum-halt')).toBe(0)
  expect(t.text()).toContain('仲裁成立')
})

test('结课归档之后，名单、队列和日志都停在离场那一刻', async () => {
  game().flag('ops', { key: LAB.opsKey, seed: LAB.seed })
  const run = async (l: string) => plain((await (await opsShell())!.run(l, feed([]).io)).output)
  expect(await run('ls -a /')).not.toContain('.pass')
  expect(await run('cat /srv/b4/4102/slurm-184209.out')).toContain('resume as Guide_Node')
  game().set({ clock: 3 * 1440 + 19 * 60 + 30 })
  expect(await run('tail -1 /var/log/d04/r3_watch.log')).toMatch(/^2026-09-24 00:30:00  occupancy=1  call/)
  game().set({ clock: 5 * 1440 })
  game().flag('ending', 'PASS')
  expect(await run('tail -1 /srv/b4/roster.txt')).toBe('2026-09-24 结课，在场 0（进 7 / 出 7），A、B、C 联合签收：PB26110204 陆行舟、PB26020118 周明彻、PB26010073 沈念\n')
  expect(await run('tail -2 /var/log/d04/r3_watch.log')).toMatch(/^2026-09-24 00:30:00 .*\n2026-09-24 21:08:00  occupancy=0  stop\n$/)
  expect(await run('head -1 /srv/b4/queue/next_batch.txt')).toContain('已停止')
  expect(await run('squeue -j 184209')).toContain('Invalid job id')
  expect(await run('ps aux')).not.toContain('r3_watch')
})

test('没用过终端的人也能往下走', async () => {
  game().flag('ops', { key: LAB.opsKey, seed: LAB.seed })
  const ops = (await opsShell())!
  const far = async (l: string) => plain((await ops.run(l, feed([]).io)).output)
  // 沈念教的那两句照敲就行
  expect(await far('ls /srv/b4')).toContain('roster.txt')
  expect(await far('cat /srv/b4/README.txt')).toContain('本组席位')
  // 登录时写的网址，敲进来或点它都打开文件列表
  const urls = () => game().tabs.map((t) => curUrl(t))
  for (const [typed, to] of [['10.4.0.2:4102/files', '10.4.0.2:4102/files'], ['http://10.4.0.2:4102/files/srv/b4。', '10.4.0.2:4102/files/srv/b4']]) {
    expect(await far(typed)).toBe('')
    expect(urls()).toContain(to)
  }
  expect(await far('./nope/files')).toContain('No such file')

  // 一张截屏都没有，或者把目录删了、换成了文件，控制台都不能死，沈念递来的那份也要收得到
  game().set({ net: 'lab', shots: [] })
  game().flag('lab.rejects', 1)
  const bare = (await consoleShell())!
  const poke = async (l: string) => (syncClips(bare), plain((await bare.run(l, feed([]).io)).output))
  expect(await poke('b4ctl checkout --evidence FILE')).toBe('b4ctl: FILE: 没有这个文件\n')
  expect(game().flags['lab.rejects']).toBe(2)
  game().set({ shots: [boardShot()] })
  expect(await poke('ls /media/clips')).toContain(BOARD_LINE.file)
  await poke('rm -rf /media')
  expect(await poke('ls /media/clips')).toContain(BOARD_LINE.file)
  await poke('rm -rf /media/clips; touch /media/clips')
  expect(await poke('b4ctl checkout --evidence FILE')).toContain('没有这个文件')
  await poke('rm /media/clips')

  // 补录时把 FILE 原样敲进去：列出能选的文件，沈念也不再等
  game().flag('lab.rejects', 1)
  game().set({ shots: [boardShot()] })
  const sh = (await consoleShell())!
  const run = async (l: string) => plain((await sh.run(l, feed([]).io)).output)
  expect(await run('b4ctl checkout')).toContain('你的截屏在 /media/clips\n')
  expect(await run('b4ctl checkout --evidence FILE')).toContain('/media/clips 里有\n' + BOARD_LINE.file)
  expect(game().flags['lab.rejects']).toBe(2)
  expect(await run('b4ctl checkout --evidence')).toContain(BOARD_LINE.file)
  // 只写文件名也找得到；中文输入法打出来的破折号也认
  expect((await sh.run('b4ctl checkout ——evidence ' + BOARD_LINE.file, feed([]).io)).code).toBe(0)
  expect(game().flags['lab.checkout']).toBe(true)
})

test('后台经得起翻，也没有多出捷径', async () => {
  game().flag('ops', { key: LAB.opsKey, seed: LAB.seed })
  const sh = (await consoleShell())!
  const run = async (l: string) => plain((await sh.run(l, feed([]).io)).output)
  expect(await run('df -h')).not.toContain('nfs01')
  expect(await run('bash --version; gcc --version')).toMatch(/4\.1\.5[^]*4\.4\.5/)
  expect(await run('traceroute 10.4.0.2')).toMatch(/\n 1 +10\.4\.0\.2/)
  expect(await run('sudo id -u')).toBe('0\n')
  expect(await run('ls /srv/corpus/2014 /home')).toContain('said.txt')
  expect(await run('python3 --version')).toContain('command not found')
  game().set({ net: 'lab' })
  expect(await run('ping -c 1 jw.nwst.edu.cn')).toContain('Temporary failure in name resolution')
  for (const f of ['/var/log/d04/r3_watch.log', '/srv/b4/4102/slurm-184209.out', '/etc/passwd', '/srv/b4/README.txt', '/home/cy_ops/.bash_history', '/srv/corpus/2014/said.txt', '/srv/b4/roster.txt'])
    expect((await sh.run('b4ctl checkout --evidence ' + f, feed([]).io)).code, f).toBe(1)
})

test('留信能用机柜私钥真正解开', async () => {
  game().flag('ops', { key: LAB.opsKey, seed: LAB.seed })
  const text = await decryptLetter()
  expect(text).toContain('没走出去的那一个是我')
})

test('提示里写的每条命令都真能敲，敲完就是要的那份东西', async () => {
  const { hint } = await import('../hints')
  game().flag('ops', { key: LAB.opsKey, seed: LAB.seed })
  const sh = (await opsShell())!
  const base = { ...game().flags, joined: true, nian: true, shared: true, grid: true, lab0: true, sheets: true, ops: true }
  const clues = { memo: true, lab0: true, survey: true, circles: true }
  const steps: [object, string][] = [[{}, 'roster'], [{ who: true }, 'protocol'], [{ who: true, what: true }, 'r3'], [{ who: true, what: true, why: true, truth: true }, 'batch']]
  for (const [done, tag] of steps) {
    const h = hint({ ...game(), flags: { ...base, ...done }, clues })
    const cmd = /cat \/\S+\.(txt|log)/.exec(h.lines.at(-1)!)?.[0]
    expect(cmd, tag).toBeTruthy()
    const t = feed([])
    expect((await sh.run(cmd!, t.io)).code).toBe(0)
    expect(tagsOf(plain(t.text())).split(' ')).toContain(tag)
  }
  // 登录那一条把四个空都说全了
  const login = hint({ ...game(), flags: { ...base, ops: undefined }, clues }).lines.at(-1)!
  for (const x of [LAB.host, LAB.port, LAB.user, LAB.vlan, LAB.seed, 'ops_key']) expect(login).toContain(x)
})

test('备忘那条提示指的提交真的在那儿，而且只夹带了那一份', async () => {
  const { hint } = await import('../hints')
  const { changesOf, findRepo, loadRepos } = await import('@/kernel/git')
  const h = hint({ ...game(), flags: { joined: true, nian: true, shared: true, grid: true }, clues: {} })
  const repo = findRepo(await loadRepos(), 'cy_ops/cs1002a-lab')!
  const c = Object.values(repo.commits).find((x) => x.message.startsWith('lab3: update handout') && x.date.startsWith('2014-11-12T23:41'))!
  expect(h.lines.at(-1)).toContain('2014-11-12 23:41')
  expect(changesOf(repo, c).map((x) => x.path)).toEqual(['README.md', 'lab3/README.md', 'ops/b4-notes.md'])
})
