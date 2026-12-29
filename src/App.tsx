import { useEffect, useState } from 'react'
import { startRunner } from './kernel/runner'
import { useGame, game } from './kernel/store'
import { Browser } from './shell/Browser'
import { begin, startStory } from './story/story'
import './shell/shell.css'

function Start({ onEnter }: { onEnter(): void }) {
  const started = useGame((s) => s.started)
  const fresh = () => {
    if (started) game().reset()
    begin()
    onEnter()
  }
  return (
    <div className="start">
      <div>
        <h1>CS1000A.00</h1>
        <p>开学第三周，课表上多了一节退不掉的课。教室 4102，而学校没有第四教学楼。</p>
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
        <p className="fine">学校、人物和事件均为虚构，请用电脑浏览器游玩。</p>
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
    return () => {
      a()
      b()
    }
  }, [inside, started])
  return inside && started ? <Browser /> : <Start onEnter={() => setInside(true)} />
}
