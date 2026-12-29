import { A, useFlag, usePageShot, useTitle } from '@/kernel/site'
import { CATALOG, MODULES, offer } from '@/world/catalog'
import { taken } from '@/world/courses'
import { useWorld } from '@/world/ledger'
import { slotText } from './courses'
import { grades } from './Grades'
import { INTRO } from './intro'
import { bare } from './pick'
import { ELECTIVE, FALL, GENERAL, itemOf, LATER, SPRING, STAGES, sum, TOTAL, type Item } from './scheme'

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
          {items.map(([code, title, credit, hours, note]) => (
            <tr key={code}>
              <td className="num">{code}</td>
              <td>{INTRO[code] ? <A href={`/plan/${code}`}>{title}</A> : <A href="/course?kind=体育">{title}</A>}</td>
              <td className="num">{credit}</td>
              <td className="num">{hours}</td>
              <td>{note}</td>
            </tr>
          ))}
          <tr>
            <td colSpan={2}>合计</td>
            <td className="num" colSpan={3}>{sum(items)}</td>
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
      <p>第一学年所列课程均为必修，须在当学期修读，因病因事不能修读的，经学院批准后可缓修一次。通修课程不及格须重修，不得以其他课程替代。通识选修课自第一学期起可以修读，不列入下表。</p>
      <Term name="秋季学期" items={FALL} />
      <Term name="春季学期" items={SPRING} />
      <h1 className="jw-gap">第二学年至第四学年</h1>
      <p>
        毕业总学分 {TOTAL}，除下列课程外，专业选修 {ELECTIVE} 学分，自第三学年起在本院及数学、物理、信息、网络空间安全学院的专业课中选修；通识选修 {GENERAL} 学分，四个模块每个至少一门。
      </p>
      {LATER.map((s) => (
        <Term key={s.name} name={s.name} items={s.items} />
      ))}
    </>
  )
}

/** 培养方案里一门课的说明 */
export function PlanItem({ code }: { code: string }) {
  const w = useWorld()
  const at = itemOf(code)
  const intro = INTRO[code]
  const open = CATALOG.filter((o) => bare(o.code) === code)
  useTitle(at ? code : '课程不存在')
  usePageShot(at && intro ? { title: `${code} ${at.item[1]}`, lines: [`${at.item[2]} 学分，${at.stage}`, intro.text, intro.assess] } : null)
  if (!at || !intro) return <p>培养方案中没有这门课程。</p>
  const [, name, credit, hours, note] = at.item
  const mine = new Set(taken(w).map((c) => c.code))
  return (
    <>
      <h1>{code} {name}</h1>
      <table className="full jw-info">
        <tbody>
          <tr>
            <th>学分</th>
            <td>{credit}</td>
            <th>学时</th>
            <td>{hours}</td>
          </tr>
          <tr>
            <th>修读学期</th>
            <td>{at.stage}</td>
            <th>说明</th>
            <td>{note}</td>
          </tr>
          <tr>
            <th>内容</th>
            <td colSpan={3}>{intro.text}</td>
          </tr>
          {intro.book && (
            <tr>
              <th>教材</th>
              <td colSpan={3}>{intro.book}</td>
            </tr>
          )}
          <tr>
            <th>考核方式</th>
            <td colSpan={3}>{intro.assess}</td>
          </tr>
          <tr>
            <th>本学期课堂</th>
            <td colSpan={3}>
              {open.length > 8 ? (
                <A href={`/course?q=${code}`}>{open.length} 个课堂</A>
              ) : open.length ? (
                open.map((o) => (
                  <div key={o.code}>
                    <A href={`/course/${o.code}`}>{o.code}</A> {o.teacher}，{o.slots.map(slotText).join('，')}{mine.has(o.code) && '，在读'}
                  </div>
                ))
              ) : (
                '不开课'
              )}
              {open.length > 8 && [...mine].filter((c) => bare(c) === code).map((c) => <div key={c}><A href={`/course/${c}`}>{c}</A>，在读</div>)}
            </td>
          </tr>
        </tbody>
      </table>
    </>
  )
}

/** 完成进度 */
export function Progress() {
  const w = useWorld()
  const ending = useFlag<string>('ending')
  const reading = taken(w)
  const required = STAGES.flatMap((s) => s.items)
  const need = sum(required)
  const got = 2
  const now = reading.filter((c) => c.kind !== '通识').reduce((n, c) => n + c.credit, 0)
  const picks = reading.filter((c) => c.kind === '通识')
  const general = picks.reduce((n, c) => n + c.credit, 0)
  const extra = grades(ending).filter((g) => !itemOf(g.code))
  const rows: [string, number, number, number][] = [
    ['必修', need, got, now],
    ['专业选修', ELECTIVE, 0, 0],
    ['通识选修', GENERAL, 0, general],
  ]
  useTitle('完成进度')
  usePageShot({ title: '培养方案完成进度', lines: rows.map(([n, a, b, c]) => `${n} 要求 ${a}，已取得 ${b}，在读 ${c}`) })
  return (
    <>
      <h1>培养方案完成进度</h1>
      <table>
        <thead>
          <tr>
            <th>类别</th>
            <th>要求学分</th>
            <th>已取得</th>
            <th>在读</th>
            <th>尚缺</th>
          </tr>
        </thead>
        <tbody>
          {[...rows, ['合计', TOTAL, got, now + general] as const].map(([name, a, b, c]) => (
            <tr key={name}>
              <td>{name}</td>
              <td className="num">{a}</td>
              <td className="num">{b}</td>
              <td className="num">{c}</td>
              <td className="num">{Math.max(0, a - b - c)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {extra.length > 0 && <p className="jw-act">培养方案以外：{extra.map((g) => `${g.name}，${g.credit} 学分`).join('；')}。</p>}
      <h2>本学期必修</h2>
      <table>
        <thead>
          <tr>
            <th>课程号</th>
            <th>课程名称</th>
            <th>学分</th>
            <th>进度</th>
          </tr>
        </thead>
        <tbody>
          {FALL.map(([code, name, credit]) => (
            <tr key={code}>
              <td className="num">{code}</td>
              <td><A href={`/plan/${code}`}>{name}</A></td>
              <td className="num">{credit}</td>
              <td>{code === 'MIL1001' ? '已取得' : reading.some((c) => bare(c.code) === code) ? '在读' : '未修'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h2>通识选修，每个模块至少一门</h2>
      <table>
        <tbody>
          {MODULES.map((m) => {
            const mine = picks.filter((c) => offer(c.code)?.module === m)
            return (
              <tr key={m}>
                <th>{m}</th>
                <td>{mine.length ? mine.map((c) => <A key={c.code} href={`/course/${c.code}`}>{c.name}，{c.credit} 学分，在读</A>) : <A href={`/select?m=${m}`}>未选</A>}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </>
  )
}
