import { COURSE } from '@/kernel/facts'
import { A, useFlag, usePageShot, useTitle } from '@/kernel/site'
import { ME } from '@/world/me'
import { exams } from './exams'
import { useWorld } from '@/world/ledger'

interface Row {
  code: string
  name: string
  credit: string
  mark: string
  point: string
  at: string
}
const START: Row = { code: 'MIL1001', name: '军事技能', credit: '2.0', mark: '通过（P）', point: '不计', at: '2026-09-08' }
const archived: Row = { code: COURSE.code, name: `《${COURSE.name}》`, credit: COURSE.credit, mark: '通过（P）', point: '不计', at: '2026-09-24' }
export const grades = (ending?: string): Row[] => (ending === 'PASS' ? [START, archived] : [START])
export const ENTRY = { name: '入学英语分级考试', score: 68, grade: 'B 级', at: '2026-09-04' }

function Marks({ rows }: { rows: Row[] }) {
  return (
    <table className="full">
      <thead>
        <tr>
          <th>课程号</th>
          <th>课程名称</th>
          <th>学分</th>
          <th>成绩</th>
          <th>绩点</th>
          <th>录入日期</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.code}>
            <td className="num"><A href={r === archived ? `/course/${r.code}` : `/plan/${r.code}`}>{r.code}</A></td>
            <td>{r.name}</td>
            <td className="num">{r.credit}</td>
            <td>{r.mark}</td>
            <td>{r.point}</td>
            <td className="num">{r.at}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export function Grades() {
  const rows = grades(useFlag<string>('ending'))
  useTitle('我的成绩')
  usePageShot({ title: '我的成绩', lines: [...rows.map((r) => `${r.code} ${r.name} ${r.credit} ${r.mark}`), `${ENTRY.name} ${ENTRY.score} ${ENTRY.grade}`] })
  return (
    <>
      <h1>2026–2027 学年秋季学期</h1>
      <Marks rows={rows} />
      <p className="jw-act">平均学分绩点 无。两级制成绩不计入。</p>
      <h1 className="jw-gap">入学考试</h1>
      <table>
        <thead>
          <tr>
            <th>考试</th>
            <th>总分</th>
            <th>等级</th>
            <th>公布日期</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>{ENTRY.name}</td>
            <td className="num">{ENTRY.score}</td>
            <td>{ENTRY.grade}</td>
            <td className="num">{ENTRY.at}</td>
          </tr>
        </tbody>
      </table>
      <div className="jw-bar">
        <A href="/grades/sheet">成绩单</A>
        <A href="/apply/review">成绩复核</A>
        <A href="/rules/gpa">成绩管理办法</A>
      </div>
    </>
  )
}

/** 能打印的成绩单 */
export function Sheet() {
  const rows = grades(useFlag<string>('ending'))
  useTitle('成绩单')
  usePageShot({ title: `${ME.name} 成绩单`, lines: rows.map((r) => `${r.code} ${r.name} ${r.credit} ${r.mark}`) })
  return (
    <>
      <div className="jw-print jw-sheet">
        <h1>南梧科学技术大学本科生成绩单</h1>
        <p>
          姓名 {ME.name}，学号 {ME.id}，{ME.college}，{ME.major}专业，{ME.grade} 级
        </p>
        <table className="full">
          <thead>
            <tr>
              <th>学期</th>
              <th>课程号</th>
              <th>课程名称</th>
              <th>学分</th>
              <th>成绩</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.code}>
                <td>2026–2027 秋</td>
                <td className="num">{r.code}</td>
                <td>{r.name}</td>
                <td className="num">{r.credit}</td>
                <td>{r.mark}</td>
              </tr>
            ))}
            <tr>
              <td colSpan={3}>取得学分</td>
              <td className="num" colSpan={2}>{rows.reduce((n, r) => n + Number(r.credit), 0).toFixed(1)}</td>
            </tr>
          </tbody>
        </table>
        <p>本人打印，未加盖公章。盖章成绩单在学生事务大厅自助终端打印。</p>
      </div>
      <div className="jw-bar">
        <A href="/grades">返回</A>
        <span />
        <button onClick={() => window.print()}>打印</button>
      </div>
    </>
  )
}

export function Exams() {
  const list = exams(useWorld())
  useTitle('考试安排')
  usePageShot({ title: '2026 年秋季学期考试安排', lines: list.slice(0, 9).map((x) => `${x.title} ${x.when} ${x.where}`) })
  return (
    <>
      <h1>2026–2027 学年秋季学期考试安排</h1>
      <table className="full">
        <thead>
          <tr>
            <th>考试</th>
            <th>时间</th>
            <th>地点</th>
          </tr>
        </thead>
        <tbody>
          {list.map((x) => (
            <tr key={x.title}>
              <td>{x.title}</td>
              <td>{x.when}</td>
              <td>{x.where}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="jw-act">期中考试由任课教师安排，期末考试第 13 周公布。因病或时间冲突不能参加的，考前<A href="/apply/defer">申请缓考</A>。</p>
    </>
  )
}
