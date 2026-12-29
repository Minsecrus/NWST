import { CError, check, preprocess, type Diag } from '@/kernel/sh/cc'
import { Incomplete, parse, SyntaxErr } from '@/kernel/sh/parse'

/** 维护者真的会先编译一遍。返回一句话的第一处错误；通不过的才说 */
export function lint(path: string, text: string, read: (path: string) => string | null): string | null {
  if (/\.sh$/.test(path)) {
    try {
      parse(text)
      return null
    } catch (e) {
      return e instanceof SyntaxErr || e instanceof Incomplete ? `${path}: ${e.message}` : null
    }
  }
  if (!/\.c$/.test(path)) return null
  const dir = path.split('/').slice(0, -1)
  let diags: Diag[]
  try {
    diags = check([preprocess(path, text, (p) => read([...dir, p.split('/').pop()].join('/')), {})], { wall: false, std: 'gnu17' }).diags
  } catch (e) {
    if (!(e instanceof CError)) return null
    diags = [e.d]
  }
  const bad = diags.find((d) => d.kind === 'error' || d.kind === 'fatal error')
  return bad ? `${path}:${bad.line}:${bad.col}: ${bad.kind}: ${bad.msg}` : null
}
