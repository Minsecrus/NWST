import { useState } from 'react'
import { A, usePageShot, useSite, useTitle } from '@/kernel/site'
import { act, useWorld, worldNow } from '@/world/ledger'
import { ME } from '@/world/me'
import { granted, stateOf, tickets } from './desk'

const BASE = { 手机号: '187****6024', 家庭住址: '江西省上饶市信州区，与录取通知书邮寄地址一致' }
type Field = keyof typeof BASE
const hide = (phone: string) => phone.slice(0, 3) + '****' + phone.slice(7)

function Edit({ field }: { field: Field }) {
  const w = useWorld()
  const { go } = useSite()
  const [open, setOpen] = useState(false)
  const [value, setValue] = useState('')
  const [msg, setMsg] = useState('')
  const ok = granted(w, '学籍信息更正').find((t) => t.title === '学籍信息更正' && t.about === field)
  const wait = tickets(w).find((t) => t.kind === '学籍信息更正' && t.about === field && ['待受理', '处理中'].includes(stateOf(t)))
  const submit = () => {
    const v = value.trim()
    if (field === '手机号' && !/^1[3-9]\d{9}$/.test(v)) return setMsg('手机号应为 11 位数字。')
    if (field === '家庭住址' && [...v].length < 8) return setMsg('请写到门牌号。')
    act('jw.ticket', { kind: '学籍信息更正', field, about: field, value: field === '手机号' ? hide(v) : v, text: `${field}更正为 ${field === '手机号' ? hide(v) : v}` })
    go(`/ticket/${tickets(worldNow())[0].no}`)
  }
  return (
    <>
      {ok?.value ?? BASE[field]}{' '}
      {wait ? (
        <A href={`/ticket/${wait.no}`}>更正待审核</A>
      ) : open ? (
        <span className="jw-sure">
          <input type="text" aria-label={`新的${field}`} size={field === '手机号' ? 13 : 32} value={value} onChange={(e) => (setValue(e.target.value), setMsg(''))} />
          <button onClick={submit} disabled={!value.trim()}>提交</button>
          <button onClick={() => setOpen(false)}>取消</button>
          {msg && <span className="red" role="status">{msg}</span>}
        </span>
      ) : (
        <button onClick={() => setOpen(true)}>更正</button>
      )}
    </>
  )
}

export function Me() {
  useTitle('学籍信息')
  const rows: [string, string, string, string][] = [
    ['姓名', ME.name, '学号', ME.id],
    ['学院', ME.college, '专业', ME.major],
    ['班级', ME.class, '年级', `${ME.grade} 级`],
    ['学籍状态', '在籍在读，已注册', '学制', '四年'],
    ['入学日期', '2026-08-22', '入学方式', '全国统一高考'],
    ['宿舍', ME.dorm, '邮箱', ME.mail],
  ]
  usePageShot({ title: '学籍信息', lines: rows.flatMap(([a, b, c, d]) => [`${a} ${b}`, `${c} ${d}`]) })
  return (
    <>
      <h1>学籍信息</h1>
      <table className="full jw-info">
        <tbody>
          {rows.map(([a, b, c, d]) => (
            <tr key={a}>
              <th>{a}</th>
              <td>{b}</td>
              <th>{c}</th>
              <td>{d}</td>
            </tr>
          ))}
          <tr>
            <th>辅导员</th>
            <td>{ME.counselor}，五教 5208</td>
            <th>教学秘书</th>
            <td>{ME.secretary}，五教 5206</td>
          </tr>
          <tr>
            <th>手机号</th>
            <td colSpan={3}><Edit field="手机号" /></td>
          </tr>
          <tr>
            <th>家庭住址</th>
            <td colSpan={3}><Edit field="家庭住址" /></td>
          </tr>
        </tbody>
      </table>
      <p className="jw-act">其余项目以录取档案为准，有误的请带证件到行政楼 106 学籍管理科更改。转专业见<A href="/apply/major">转专业咨询</A>。</p>
    </>
  )
}
