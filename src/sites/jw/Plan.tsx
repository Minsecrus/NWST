import { A, usePageShot, useTitle } from '@/kernel/site'
import { LESSONS } from './courses'

type Item = [code: string, name: string, credit: string, hours: string, note?: string]

const FALL: Item[] = [
  ['MATH1001', '数学分析 A1', '5', '90', '另设习题课'],
  ['PHYS1001A', '力学 A', '4', '72'],
  ['CS1001A', '计算机程序设计 A', '4', '90', '含上机 36 学时'],
  ['CS1002A', '计算系统概论 A', '4', '90', '含实验 36 学时'],
  ['MARX1001', '思想道德与法治', '3', '54'],
  ['ENGL1001', '大学英语（一）', '2', '36', '入学分级考试 A 级可免修'],
  ['PE1001', '体育（一）', '1', '36'],
  ['MIL1001', '军事技能', '2', '2 周', '开学前集中进行'],
]
const SPRING: Item[] = [
  ['MATH1002', '数学分析 A2', '5', '90', '先修 MATH1001'],
  ['MATH1009', '线性代数 A1', '4', '72'],
  ['PHYS1002A', '电磁学 A', '4', '72', '先修 PHYS1001A'],
  ['PHYS1101L', '大学物理实验（一）', '1', '36'],
  ['CS1003A', '离散数学 A', '3', '54'],
  ['MARX1002', '中国近现代史纲要', '3', '54'],
  ['ENGL1002', '大学英语（二）', '2', '36'],
  ['PE1002', '体育（二）', '1', '36'],
  ['MIL1002', '军事理论', '2', '36'],
]

function Term({ name, items }: { name: string; items: Item[] }) {
  return (
    <>
      <h2>{name}</h2>
      <table>
        <thead>
          <tr>
            <th>课程号</th>
            <th>课程名称</th>
            <th>学分</th>
            <th>学时</th>
            <th>说明</th>
          </tr>
        </thead>
        <tbody>
          {items.map(([code, title, credit, hours, note]) => {
            const mine = LESSONS.find((l) => l.code.startsWith(code + '.'))
            return (
              <tr key={code}>
                <td className="num">{code}</td>
                <td>{mine ? <A href={`/course/${mine.code}`}>{title}</A> : title}</td>
                <td className="num">{credit}</td>
                <td className="num">{hours}</td>
                <td>{note}</td>
              </tr>
            )
          })}
          <tr>
            <td colSpan={2}>合计</td>
            <td className="num" colSpan={3}>{items.reduce((s, i) => s + Number(i[2]), 0)}</td>
          </tr>
        </tbody>
      </table>
    </>
  )
}

export function Plan() {
  useTitle('培养方案')
  usePageShot({ title: '2026 级计算机科学与技术专业培养方案 第一学年', lines: ['秋季学期', ...FALL.map((i) => `${i[0]} ${i[1]} ${i[2]} 学分`)] })
  return (
    <>
      <h1>2026 级计算机科学与技术专业培养方案（第一学年）</h1>
      <p>第一学年课程均为必修，不设选修。所列课程须在当学期修读，因病因事不能修读的，经学院批准后可缓修一次。通修课程不及格须重修，不得以其他课程替代。</p>
      <Term name="秋季学期" items={FALL} />
      <Term name="春季学期" items={SPRING} />
    </>
  )
}
