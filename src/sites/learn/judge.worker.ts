import { judge, type Case } from './judge'

export interface Job {
  src: string
  cases: Case[]
  strict: boolean
}
self.onmessage = (e: MessageEvent<Job>) => {
  const { src, cases, strict } = e.data
  self.postMessage({ report: judge(src, cases, strict, (done) => self.postMessage({ done })) })
}
