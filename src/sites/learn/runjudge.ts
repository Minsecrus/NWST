import { judge, type Report } from './judge'
import type { Problem } from './problems'

/** 在后台线程里评测，死循环也不会卡住页面。开不了线程就在当前线程跑 */
export function runJudge(p: Problem, code: string, step: (done: number) => void): Promise<Report> {
  const src = p.harness ? `${code}\n${p.harness}` : code
  return new Promise((ok) => {
    const here = () => setTimeout(() => ok(judge(src, p.cases, !!p.strict)), 30)
    let w: Worker
    try {
      w = new Worker(new URL('./judge.worker.ts', import.meta.url), { type: 'module' })
    } catch {
      return here()
    }
    w.onmessage = (e: MessageEvent<{ done?: number; report?: Report }>) => {
      if (e.data.done) step(e.data.done)
      if (!e.data.report) return
      w.terminate()
      ok(e.data.report)
    }
    w.onerror = () => (w.terminate(), here())
    w.postMessage({ src, cases: p.cases, strict: !!p.strict })
  })
}

/** 按通过的测试点给分；有警告的打九折 */
export function scoreOf(p: Problem, r: Report): number {
  if (!r.cases.length) return 0
  const n = r.cases.filter((c) => c.v === '通过').length
  return Math.round(((p.pts * n) / p.cases.length) * (r.warnings ? 0.9 : 1) * 10) / 10
}
