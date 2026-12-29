import { useState, type FormEvent } from 'react'
import { A, usePageShot, useSite, useTitle } from '@/kernel/site'
import { CATALOG, MODULES, offer, type Offer } from '@/world/catalog'
import { enroll, quit, taken, waits } from '@/world/courses'
import { act, of, useWorld, worldNow, type World } from '@/world/ledger'
import { stamp } from '@/world/time'
import { BLOCKS, DAYS, slotText } from './courses'
import { asTaken, credits, LIMIT, picked, why } from './pick'
import { ahead, CLOSE, left, LINE, seats, turn } from './seats'

const GENERAL = CATALOG.filter((o) => o.kind === '通识')
const moduleOf = (code: string) => offer(code)?.module
export const waiting = (w: World, code: string) => waits(w).find((x) => x.code === code && !x.got && !x.gone)

/** 一门通识课此刻能做的事：选、候补、退 */
export function Choose({ o }: { o: Offer }) {
  const w = useWorld()
  const [sure, setSure] = useState(false)
  const [msg, setMsg] = useState('')
  const mine = taken(w).some((c) => c.code === o.code)
  const wait = waiting(w, o.code)

  if (mine) {
    if (w.clock >= CLOSE) return <span>已选</span>
    if (!sure) return <button onClick={() => setSure(true)}>退课</button>
    return (
      <span className="jw-sure">
        名额会立即放出，确定退掉？
        <button onClick={() => (setSure(false), quit(o))}>确定</button>
        <button onClick={() => setSure(false)}>取消</button>
      </span>
    )
  }
  if (wait)
    return (
      <span className="jw-sure">
        候补中，前面还有 {ahead(o, wait.at, wait.ahead, w.clock)} 人
        <button onClick={() => act('jw.unwait', { wait: wait.id })}>取消候补</button>
      </span>
    )
  const no = why(o, w, moduleOf)
  if (no) return <span>{no}</span>
  const { queue } = seats(o, w.clock)
  const open = left(o, w.clock) > 0
  if (!open && queue >= LINE) return <span>候补已满</span>
  const click = () => {
    const now = worldNow()
    if (open) {
      if (left(o, now.clock) <= 0) return setMsg('名额刚被选走')
      return void enroll({ ...asTaken(o), ...(o.heat ? { heat: o.heat } : {}) })
    }
    const n = seats(o, now.clock).queue
    act('jw.wait', { ...asTaken(o), ahead: n, due: turn(o, now.clock, n) })
  }
  return (
    <span className="jw-sure">
      <button onClick={click}>{open ? '选课' : '候补'}</button>
      {msg && <span className="red" role="status">{msg}</span>}
    </span>
  )
}

function Room({ o }: { o: Offer }) {
  const w = useWorld()
  // 自己占的那个名额不在推算里
  const n = left(o, w.clock) - (taken(w).some((c) => c.code === o.code) ? 1 : 0)
  const { queue } = seats(o, w.clock)
  return <>{n > 0 ? n : `满，候补 ${queue}`}</>
}

/** 通识选修课第二轮 */
export function Select() {
  const w = useWorld()
  const { query, go } = useSite()
  const m = MODULES.find((x) => x === query.get('m')) ?? MODULES[0]
  const q = (query.get('q') ?? '').trim()
  const day = query.get('day') ?? ''
  const block = query.get('block') ?? ''
  const can = query.get('can') ?? ''
  const mine = new Set(picked(w).map((c) => c.code))
  const list = GENERAL.filter(
    (o) =>
      (q ? [o.code, o.name, o.teacher].some((x) => x.toUpperCase().includes(q.toUpperCase())) : o.module === m) &&
      (!(day || block) || o.slots.some((s) => (!day || s.day === Number(day)) && (!block || s.from === Number(block)))) &&
      (!can || mine.has(o.code) || waiting(w, o.code) || !why(o, w, moduleOf)),
  )
  const url = (change: Record<string, string>) => {
    const p = new URLSearchParams()
    for (const [k, v] of Object.entries({ m, day, block, can, ...change })) if (v && !(k === 'm' && v === MODULES[0])) p.set(k, v)
    return p.size ? `/select?${p}` : '/select'
  }
  useTitle('通识选修课补退选')
  usePageShot({ title: '通识选修课第二轮补退选', lines: list.slice(0, 8).map((o) => `${o.code} ${o.name} 余 ${left(o, w.clock)}`) })
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    go(url({ q: String(new FormData(e.currentTarget).get('q') ?? '').trim() }))
  }
  return (
    <>
      <h1>通识选修课第二轮补退选</h1>
      <p>
        9 月 27 日 24:00 截止，先到先得。每人每学期最多两门，同一模块限一门；总学分不超过 {LIMIT}，你现在有 {credits(w).toFixed(1)}。
        <A href="/rules/select">选课管理办法</A>
      </p>
      <nav className="jw-tabs">
        {MODULES.map((x) => (
          <A key={x} href={url({ m: x })} aria-current={!q && x === m ? 'page' : undefined}>{x}</A>
        ))}
      </nav>
      <form className="jw-filter" key={query.toString()} onSubmit={submit}>
        <select aria-label="星期" value={day} onChange={(e) => go(url({ q, day: e.target.value }))}>
          <option value="">星期</option>
          {DAYS.map((d, i) => <option key={d} value={i + 1}>{d}</option>)}
        </select>
        <select aria-label="节次" value={block} onChange={(e) => go(url({ q, block: e.target.value }))}>
          <option value="">节次</option>
          {BLOCKS.map((b) => <option key={b.from} value={b.from}>{b.from}–{b.to} 节</option>)}
        </select>
        <label><input type="checkbox" checked={!!can} onChange={(e) => go(url({ q, can: e.target.checked ? '1' : '' }))} />只看我能选的</label>
        <input type="text" name="q" aria-label="课名或教师" placeholder="课名、教师" defaultValue={q} />
        <button>查找</button>
      </form>
      {list.length ? (
        <table className="full jw-pick">
          <thead>
            <tr>
              <th>课程名称</th>
              <th>教师</th>
              <th>时间教室</th>
              <th>学分</th>
              <th>余量</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {list.map((o) => (
              <tr key={o.code}>
                <td>
                  <A href={`/course/${o.code}`}>{o.name}</A>
                  <div>{o.code}</div>
                </td>
                <td>{o.teacher}</td>
                <td>{o.slots.map(slotText).join('，')}</td>
                <td className="num">{o.credit.toFixed(1)}</td>
                <td className="num"><Room o={o} /></td>
                <td><Choose o={o} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p>没有符合条件的课。</p>
      )}
    </>
  )
}

/** 选课、退课、候补的每一次操作 */
export function records(w: World): { id: string; at: number; what: string; code: string; name: string; result: string }[] {
  const line = (a: { id: string; at: number; code: string; name: string }, what: string, result: string, at = a.at) => ({ id: a.id + what, at, what, code: a.code, name: a.name, result })
  return [
    ...of(w, 'jw.add').map((a) => line(a, '选课', '成功')),
    ...of(w, 'jw.drop').map((a) => line(a, '退课', '成功')),
    ...waits(w).flatMap((x) => [
      line(x, '候补', `前面 ${x.ahead} 人`),
      ...(x.got ? [line(x, '递补', '成功', x.due!)] : []),
      ...(x.gone ? [line(x, '取消候补', '成功', of(w, 'jw.unwait').find((u) => u.wait === x.id)!.at)] : []),
    ]),
  ].sort((a, b) => b.at - a.at)
}

export function MySelect() {
  const w = useWorld()
  const now = [...picked(w).map((c) => c.code), ...waits(w).filter((x) => !x.got && !x.gone).map((x) => x.code)].flatMap((c) => offer(c) ?? [])
  const log = records(w)
  useTitle('我的选课')
  usePageShot({ title: '我的选课', lines: now.length ? now.map((o) => `${o.code} ${o.name} ${o.teacher}`) : ['还没有选通识课'] })
  return (
    <>
      <h1>我选的通识课</h1>
      {now.length ? (
        <table className="full jw-pick">
          <thead>
            <tr>
              <th>课程名称</th>
              <th>教师</th>
              <th>时间教室</th>
              <th>学分</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {now.map((o) => (
              <tr key={o.code}>
                <td>
                  <A href={`/course/${o.code}`}>{o.name}</A>
                  <div>{o.code}</div>
                </td>
                <td>{o.teacher}</td>
                <td>{o.slots.map(slotText).join('，')}</td>
                <td className="num">{o.credit.toFixed(1)}</td>
                <td><Choose o={o} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p>还没有选。<A href="/select">去选课</A></p>
      )}
      {log.length > 0 && (
        <>
          <h2>操作记录</h2>
          <table>
            <thead>
              <tr>
                <th>时间</th>
                <th>操作</th>
                <th>课堂</th>
                <th>结果</th>
              </tr>
            </thead>
            <tbody>
              {log.map((r) => (
                <tr key={r.id}>
                  <td className="num">{stamp(r.at)}</td>
                  <td>{r.what}</td>
                  <td>{r.code} {r.name}</td>
                  <td>{r.result}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </>
  )
}
