import { A, usePageShot, useTitle } from '@/kernel/site'
import { BOARDS } from '../data'
import { RULES } from '../engine/judge'
import { MODS } from '../engine/people'
import { userHref } from './text'

export function Rules() {
  useTitle('版规')
  usePageShot({ title: '南梧茶馆版规', lines: RULES.map(([t, x], i) => `${i + 1}. ${t}　${x}`) })
  return (
    <div className="tea-rules">
      <h1>版规</h1>
      <ol>
        {RULES.map(([t, x]) => <li key={t}><b>{t}</b>{x}</li>)}
      </ol>
      <p>第一次删帖，提醒一下。第二次停一天，第三次起停三天。觉得删错了，私信删帖的那位。</p>
      <h2>版主</h2>
      <table>
        <tbody>
          {BOARDS.map(([b, label]) => <tr key={b}><td>{label}</td><td><A href={userHref(MODS[b])}>{MODS[b]}</A></td></tr>)}
        </tbody>
      </table>
    </div>
  )
}
