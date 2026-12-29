import { useEffect, useState } from 'react'
import { startRunner } from './kernel/runner'
import { useGame, game } from './kernel/store'
import { COURSE } from './kernel/facts'
import { Browser } from './shell/Browser'
import { desktop, drag, framed, WindowButtons } from './shell/frame'
import { startMusic } from './music'
import { begin, startStory } from './story/story'
import './shell/shell.css'

/** 课名、星期、第几大节 */
const TITLE_LESSONS: [string, number, number][] = [
  ['数学分析 A1', 1, 1], ['计算系统概论 A', 1, 3],
  ['力学 A', 2, 1], ['计算机程序设计 A', 2, 2], ['体育（一）', 2, 3],
  ['数学分析 A1', 3, 2], ['大学英语（一）', 3, 3],
  ['力学 A', 4, 1], ['计算系统概论 A', 4, 2],
  ['计算机程序设计 A', 5, 1], ['思想道德与法治', 5, 2],
  ['数学分析 A1', 7, 5],
]

function Start({ onEnter }: { onEnter(): void }) {
  const started = useGame((s) => s.started)
  const fresh = () => {
    if (started) game().reset()
    begin()
    onEnter()
  }
  return (
    <div className={framed ? 'start framed' : 'start'}>
      {framed && <div className="start-bar" {...drag}><WindowButtons /></div>}
      {['周一', '周二', '周三', '周四', '周五', '周六', '周日'].map((d, i) => (
        <span key={d} className="start-day" style={{ gridColumn: i + 1 }}>{d}</span>
      ))}
      {Array.from({ length: 35 }, (_, i) => (
        <i key={i} className="start-line" style={{ gridArea: `${2 + Math.floor(i / 7)} / ${1 + (i % 7)}` }} />
      ))}
      {TITLE_LESSONS.map(([name, day, block]) => (
        <span key={`${day}.${block}`} className="start-less" style={{ gridArea: `${block + 1} / ${day}` }}>{name}</span>
      ))}
      <button className="start-ghost" style={{ gridArea: '6 / 4' }} onClick={started ? onEnter : fresh}>
        <b>{COURSE.code}</b>
        <span>{COURSE.credit} 学分</span>
        <span>{COURSE.room}</span>
      </button>
      <div className="start-text">
        <h1>开学第三周，课表上多了一节退不掉的课。</h1>
        <div className="start-act">
          {started ? (
            <>
              <button onClick={onEnter}>继续</button>
              <button onClick={() => confirm('重新开始会清空当前进度。') && fresh()}>重新开始</button>
            </>
          ) : (
            <button onClick={fresh}>开始</button>
          )}
        </div>
        <p>学校、人物和事件均为虚构{desktop ? '' : '，请用电脑浏览器游玩'}。</p>
      </div>
    </div>
  )
}

export function App() {
  const [inside, setInside] = useState(false)
  const started = useGame((s) => s.started)
  useEffect(() => {
    if (!inside || !started) return
    const a = startStory()
    const b = startRunner()
    const c = startMusic()
    return () => {
      a()
      b()
      c()
    }
  }, [inside, started])
  return inside && started ? <Browser /> : <Start onEnter={() => setInside(true)} />
}
