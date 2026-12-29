import { CError, check, execute, preprocess, type Diag, type Unit } from '@/kernel/sh/cc'

export type Verdict = '通过' | '答案错误' | '格式错误' | '超时' | '运行错误' | '编译错误' | '未测'
export interface Case {
  in: string
  out: string
}
export interface CaseResult {
  v: Verdict
  got: string
  /** 运行错误时系统说的话 */
  note?: string
}
export interface Report {
  v: Verdict
  /** 编译器的话，含警告 */
  log: string
  warnings: number
  cases: CaseResult[]
}

const say = (d: Diag, src: string) => {
  const line = src.split('\n')[d.line - 1] ?? ''
  const lead = line.slice(0, d.col - 1).replace(/[^\t]/g, ' ')
  return `${d.file}:${d.line}:${d.col}: ${d.kind}: ${d.msg}${d.flag ? ` [${d.flag}]` : ''}\n${line}\n${lead}^`
}

function compile(src: string): { unit?: Unit; log: string; warnings: number } {
  let unit: Unit | undefined
  let diags: Diag[]
  let missing: { name: string }[] = []
  let main = true
  try {
    unit = preprocess('main.c', src, () => null, {})
    const r = check([unit], { wall: true, std: 'gnu17' })
    diags = r.diags
    missing = r.missing
    main = r.main
  } catch (e) {
    if (!(e instanceof CError)) throw e
    diags = [e.d]
  }
  const log = diags.map((d) => say(d, src))
  const bad = diags.some((d) => d.kind !== 'warning')
  if (!bad) {
    log.push(...missing.map((m) => `undefined reference to ‘${m.name}’`))
    if (!main) log.push('undefined reference to ‘main’')
  }
  return { unit: bad || missing.length || !main ? undefined : unit, log: log.join('\n'), warnings: diags.filter((d) => d.kind === 'warning').length }
}

const trimEnd = (s: string) => s.replace(/\r/g, '').replace(/\n+$/, '')
const words = (s: string) => s.split(/\s+/).filter(Boolean).join(' ')
/** 末尾的换行不计较。strict 时行末多一个空格也算格式错误 */
export function compare(got: string, want: string, strict = false): Verdict {
  const [a, b] = [trimEnd(got), trimEnd(want)]
  if (a === b) return '通过'
  if (!strict && a.replace(/[ \t]+$/gm, '') === b) return '通过'
  return words(a) === words(b) ? '格式错误' : '答案错误'
}

/** 解释器自己两秒半会停。停在这附近的当超时，早早被杀的是输出太多 */
const LIMIT = 2000
const HOST = { read: () => null, write: () => false, now: () => new Date('2026-09-21T10:00:00+08:00') }

export function judge(src: string, cases: Case[], strict = false, step?: (done: number) => void): Report {
  const { unit, log, warnings } = compile(src)
  if (!unit) return { v: '编译错误', log, warnings, cases: [] }
  const out: CaseResult[] = []
  let slow = false
  for (const c of cases) {
    if (slow) {
      out.push({ v: '未测', got: '' })
      continue
    }
    const from = Date.now()
    const r = execute([unit], ['./main'], c.in, false, HOST)
    const got = r.log.filter(([fd]) => fd !== 3).map(([, s]) => s).join('').slice(0, 4000)
    const err = r.log.filter(([fd]) => fd === 3).map(([, s]) => s).join('').trim().slice(0, 300)
    if (r.code === 137 && Date.now() - from > LIMIT) {
      slow = true
      out.push({ v: '超时', got })
    } else if (r.code !== 0) out.push({ v: '运行错误', got, note: err || `返回值 ${r.code}` })
    else out.push({ v: compare(got, c.out, strict), got })
    step?.(out.length)
  }
  return { v: out.find((c) => c.v !== '通过')?.v ?? '通过', log, warnings, cases: out }
}
