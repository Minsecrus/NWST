import { useState, type FormEvent } from 'react'
import { A, usePageShot, useTitle } from '@/kernel/site'
import { taken } from '@/world/courses'
import { sizeText } from '@/world/files'
import { act, useWorld } from '@/world/ledger'
import { stamp } from '@/world/time'
import { LIMIT } from './jobs'
import { account, home, QUOTA, spent } from './world'

function Apply({ note, was }: { note?: string; was?: { why?: string; course?: string } }) {
  const w = useWorld()
  const list = taken(w).filter((c) => /^(CS|MATH|PHYS)/.test(c.code))
  const [why, setWhy] = useState(was?.why ?? '')
  const [course, setCourse] = useState(was?.course ?? '')
  const send = (e: FormEvent) => {
    e.preventDefault()
    if (why.trim()) act('hpc.apply', { course, why: why.trim() })
  }
  return (
    <form className="hpc-apply" onSubmit={send}>
      <h1>申请账号</h1>
      {note && <p className="hpc-note">上次的申请退回了：{note}</p>}
      <label>
        课程
        <select value={course} onChange={(e) => setCourse(e.target.value)}>
          <option value="">不是为了哪门课</option>
          {list.map((c) => <option key={c.code} value={c.name}>{c.name}</option>)}
        </select>
      </label>
      <label>
        打算用来做什么
        <textarea value={why} onChange={(e) => setWhy(e.target.value)} />
      </label>
      <button className="btn" disabled={!why.trim()}>提交申请</button>
    </form>
  )
}

export function Account() {
  const w = useWorld()
  const a = account(w)
  const use = spent(w)
  const disk = Object.values(home(w)).map((f) => f.text).join('')
  useTitle('账号 - 一〇八')
  const cpu = `${use.cpu < 10 ? use.cpu.toFixed(2) : Math.round(use.cpu)} / ${QUOTA.cpu} 核时`
  const gpu = `${use.gpu < 10 ? use.gpu.toFixed(2) : Math.round(use.gpu)} / ${QUOTA.gpu} 卡时`
  usePageShot(a.state === 'active' ? { title: `一〇八账号 ${a.user}`, lines: [cpu, gpu] } : a.state === 'pending' ? { title: '一〇八账号申请', lines: ['审核中', a.why ?? ''] } : null)
  if (a.state === 'none') return <Apply />
  if (a.state === 'returned') return <Apply key={a.at} note={a.note} was={a} />
  if (a.state === 'pending')
    return (
      <>
        <h1>申请账号</h1>
        <dl className="hpc-dl">
          <dt>状态</dt><dd>审核中，一个工作日内处理</dd>
          <dt>提交</dt><dd>{stamp(a.at!)}</dd>
          {a.course && <><dt>课程</dt><dd>{a.course}</dd></>}
          <dt>用途</dt><dd>{a.why}</dd>
        </dl>
        <p className="hpc-acts">等的时候可以先看<A href="/docs">入门</A>。</p>
      </>
    )
  return (
    <>
      <h1>{a.user}</h1>
      <dl className="hpc-dl">
        <dt>开通</dt><dd>{stamp(a.at!)}</dd>
        <dt>本学期核时</dt><dd>{cpu}</dd>
        <dt>本学期卡时</dt><dd>{gpu}</dd>
        <dt>家目录</dt><dd>{sizeText(disk)} / {QUOTA.disk} GB</dd>
        <dt>同时占用</dt><dd>最多 {LIMIT.cpus} 核、{LIMIT.gpus} 张卡、{LIMIT.submit} 个作业</dd>
      </dl>
      <p className="hpc-acts"><A href="/ask?about=机时">额度不够用</A></p>
    </>
  )
}
