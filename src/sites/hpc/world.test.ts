import { beforeEach, describe, expect, it } from 'vitest'
import { T } from '@/kernel/clock'
import { JOB } from '@/kernel/facts'
import { game } from '@/kernel/store'
import { act, worldNow } from '@/world/ledger'
import { inbox } from '@/world/mail'
import { TEMPLATES } from './examples'
import { read, SbatchError, setDirective } from './sbatch'
import { NODES, queueAt } from './jobs'
import hpc, { account, cancel, home, jobOf, jobs, mine, nowOf, output, spent, submit } from './world'

const at = (clock: number, flags: Record<string, unknown> = {}) => game().set({ clock, cap: 99999, flags })
const opened = () => {
  game().set({ acts: [], clock: T(1, '09:45'), cap: 99999, flags: {} })
  act('hpc.apply', { course: 'CS1001A.02', why: '程序设计课的上机作业，想在集群上跑一遍' })
  at(T(2, '12:20'))
}
const ok = async (script: string, more = {}) => {
  const r = await submit({ script, ...more })
  if ('error' in r) throw new Error(r.error)
  return r.id
}
const sh = (body: string, ...opt: string[]) => `#!/bin/bash\n${opt.map((o) => `#SBATCH ${o}\n`).join('')}${body}\n`
const see = (id: number) => { const j = mine(worldNow()).find((x) => x.id === id)!; return { j, text: output(j, nowOf(worldNow())) } }

beforeEach(opened)

describe('账号', () => {
  it('申请、审核、开通、来信', () => {
    game().set({ acts: [], clock: T(1, '09:45') })
    expect(account(worldNow()).state).toBe('none')
    act('hpc.apply', { course: '', why: '程序设计课的上机作业' })
    expect(account(worldNow()).state).toBe('pending')
    at(T(1, '14:30'))
    expect(account(worldNow()).state).toBe('active')
    expect(inbox(worldNow()).some((m) => m.subject === '一〇八账号已开通')).toBe(true)
  })
  it('用途写得不清楚会退回，改了再交', () => {
    game().set({ acts: [], clock: T(1, '09:45') })
    act('hpc.apply', { course: '', why: '试试' })
    at(T(2, '12:20'))
    expect(account(worldNow())).toMatchObject({ state: 'returned', note: expect.stringContaining('太短') })
    act('hpc.apply', { course: '', why: '计算系统概论的浮点误差实验' })
    at(T(3, '16:10'))
    expect(account(worldNow()).state).toBe('active')
  })
  it('没开通不能交', async () => {
    game().set({ acts: [] })
    expect(await submit({ script: sh('hostname') })).toEqual({ error: expect.stringContaining('Invalid account') })
  })
})

describe('队列', () => {
  it('184209 一直在跑，结局后结束', () => {
    for (const c of [T(1, '09:40'), T(3, '00:32'), T(4, '19:30')]) {
      at(c)
      expect(jobs(worldNow()).find((j) => j.id === JOB.id)).toMatchObject({ state: 'RUNNING', user: JOB.user, where: JOB.node })
    }
    at(T(4, '21:08'), { ending: 'HALT' })
    expect(jobs(worldNow()).some((j) => j.id === JOB.id)).toBe(false)
    expect(jobOf(worldNow(), JOB.id)?.state).toBe('CANCELLED')
    at(T(4, '21:08'), { ending: 'PASS' })
    expect(jobOf(worldNow(), JOB.id)?.state).toBe('COMPLETED')
  })
  it('结局以后时钟走到周日夜里，结束时刻不变，队列照常有人用', () => {
    at(T(4, '21:08'), { ending: 'HALT' })
    const then = jobOf(worldNow(), JOB.id)!
    for (let c = T(4, '21:18'); c <= T(7, '23:59'); c += 170) {
      at(c, { ending: 'HALT' })
      expect(jobOf(worldNow(), JOB.id)).toMatchObject({ state: 'CANCELLED', time: then.time, end: then.end })
      const list = jobs(worldNow())
      expect(list.some((j) => j.where.includes(JOB.node))).toBe(false)
      expect(list.filter((j) => j.state === 'RUNNING').length).toBeGreaterThan(5)
    }
  })
  it('节点不会超用，每个时刻都一样', async () => {
    await ok(sh('sleep 3000', '-p cpu-epyc', '-n 32', '-t 02:00:00'))
    for (let c = T(1, '09:40'); c < T(5, '00:00'); c += 97) {
      at(c)
      const on = jobs(worldNow()).filter((j) => j.state === 'RUNNING')
      for (const n of NODES) expect(on.filter((j) => j.nodes.includes(n.name)).reduce((s, j) => s + j.cpus, 0)).toBeLessThanOrEqual(n.cpus)
    }
  })
  it('自己交作业不改变别人的过去', async () => {
    const before = queueAt(T(2, '12:20'), false).map((j) => [j.id, j.start < T(2, '12:20') ? j.start : 0, j.nodes])
    await ok(sh('sleep 60', '-p cpu-epyc', '-n 64'))
    expect(queueAt(T(2, '12:20'), false).map((j) => [j.id, j.start < T(2, '12:20') ? j.start : 0, j.nodes])).toEqual(before)
  })
})

describe('交作业', () => {
  it('hello 当场跑完，输出进家目录', async () => {
    const id = await ok(sh('srun hostname', '-J hello', '-p debug', '-n 4', '-o %x-%j.out', '--mail-type=END'))
    const { j, text } = see(id)
    expect(j.state).toBe('COMPLETED')
    expect(text).toBe('debug-001\n'.repeat(4))
    expect(home(worldNow())[`hello-${id}.out`].text).toBe(text)
    at(T(2, '12:30'))
    expect(inbox(worldNow()).some((m) => m.subject === `作业 ${id} hello 已完成`)).toBe(true)
  })
  it.each(TEMPLATES.map((t) => [t.id, t.script] as const))('模板 %s 能跑通', async (_, script) => {
    const id = await ok(script)
    at(T(4, '21:00'))
    const { j, text } = see(id)
    expect(j.state, text).toBe('COMPLETED')
    expect(text.length).toBeGreaterThan(10)
  })
  it('C、Python、文件', async () => {
    act('hpc.put', { path: 'w/a.c', text: '#include <stdio.h>\nint main(void){int s=0;for(int i=1;i<=100;i++)s+=i;printf("%d\\n",s);return 3;}\n' })
    const id = await ok(sh('cd w\ngcc -Wall -o a a.c && ./a\necho "code $?"\npython3 -c "print(sum(range(101)))" > py.txt\ncat py.txt', '-p debug'))
    expect(see(id).text).toBe('5050\ncode 3\n5050\n')
    expect(Object.keys(home(worldNow()))).toEqual(expect.arrayContaining(['w/a', 'w/py.txt', `slurm-${id}.out`]))
  })
  it('慢作业边跑边写，超时被终止，取消留下痕迹', async () => {
    const id = await ok(sh('for i in 1 2 3; do echo step $i; sleep 600; done', '-p cpu-epyc', '-t 00:25:00'))
    const s = see(id).j.start
    expect(Number.isFinite(s)).toBe(true)
    at(Math.ceil(s) + 11)
    expect(see(id)).toMatchObject({ j: { state: 'RUNNING' }, text: 'step 1\nstep 2\n' })
    at(Math.ceil(s) + 60)
    expect(see(id).j.state).toBe('TIMEOUT')
    expect(see(id).text).toContain('DUE TO TIME LIMIT')
    const b = await ok(sh('sleep 9000', '-p debug', '-t 00:30:00'))
    expect(see(b).j.state).toBe('RUNNING')
    expect(cancel(b)).toBe('')
    expect(see(b).j.state).toBe('CANCELLED')
    expect(see(b).text).toContain('CANCELLED AT')
    expect(cancel(b)).toContain('already completing')
    expect(cancel(JOB.id)).toContain('Access/permission denied')
    expect(cancel(1)).toContain('Invalid job id')
  })
  it('debug 每人一个，超过 64 核排队', async () => {
    await ok(sh('sleep 900', '-p debug', '-t 00:30:00'))
    const b = await ok(sh('hostname', '-p debug'))
    expect(see(b).j).toMatchObject({ state: 'PENDING', reason: 'QOSMaxJobsPerUserLimit' })
    at(T(2, '13:00'))
    expect(see(b).j.state).toBe('COMPLETED')
  })
  it('命令敲错、目录不存在、没加载模块', async () => {
    expect(see(await ok(sh('pyhton a.py', '-p debug'))).text).toMatch(/slurm_script: line 3: pyhton: command not found/)
    const id = await ok(sh('hostname', '-p debug', '-o logs/%j.out'))
    expect(see(id)).toMatchObject({ j: { state: 'FAILED' }, text: '' })
    expect(see(await ok(sh('mnist_train', '-p debug'))).text).toContain('command not found')
    expect(see(await ok(sh('module load dl-examples\nmnist_train', '-p debug'))).text).toContain('No CUDA GPUs')
  })
  it('用量', async () => {
    await ok(sh('sleep 1200', '-p debug', '-n 6', '-t 00:30:00'))
    at(T(2, '18:00'))
    expect(spent(worldNow()).cpu).toBeCloseTo(2, 1)
  })
  it('写信到 hpc 有人回', () => {
    expect(hpc.answer({ id: 'x', at: T(2, '09:00'), from: { name: '', mail: '' }, to: 'hpc@nwst.edu.cn', subject: '机时不够', body: '' })?.[0].body).toContain('额度可以加')
  })
})

describe('sbatch 的报错', () => {
  const bad = (script: string, argv: string[] = []) => {
    try {
      return read(script, argv).spec
    } catch (e) {
      if (e instanceof SbatchError) return e.message
      throw e
    }
  }
  it.each([
    ['echo 1', 'does not look like a batch script'],
    ['', 'Batch script is empty!'],
    [sh('x', '-p cpu'), 'invalid partition specified: cpu'],
    [sh('x', '-p legacy'), "User's group not permitted"],
    [sh('x', '-p gpu-a100'), '--gres=gpu:1'],
    [sh('x', '-p gpu-a100', '--gres=gpu:9'), 'Requested node configuration is not available'],
    [sh('x', '-p debug', '-t 1:00:00'), 'Requested time limit is invalid'],
    [sh('x', '-t abc'), 'Invalid --time specification'],
    [sh('x', '-n 100'), 'QOSMaxCpuPerUserLimit'],
    [sh('x', '--mem=900G'), 'Memory required by task is not available'],
    [sh('x', '--foo=1'), "unrecognized option '--foo'"],
    [sh('x', '-n four'), 'Invalid numeric value "four" for --ntasks.'],
  ])('%s', (script, want) => expect(bad(script)).toContain(want))
  it('行尾注释、命令行覆盖、改一行', () => {
    const s = '#!/bin/bash\n#SBATCH -J hello          # 作业名\n#SBATCH --partition=debug\n\nsrun hostname\n'
    expect(bad(s, ['-n4', '--time', '5'])).toMatchObject({ name: 'hello', part: 'debug', ntasks: 4, limit: 5 })
    expect(setDirective(s, 'p', 'cpu-epyc')).toContain('#SBATCH -p cpu-epyc\n')
    expect(setDirective(s, 'n', '8')).toBe('#!/bin/bash\n#SBATCH -J hello          # 作业名\n#SBATCH --partition=debug\n#SBATCH -n 8\n\nsrun hostname\n')
  })
})
