import { isExec } from '@/kernel/git/object'
import type { Repo } from '@/kernel/git'

const enc = new TextEncoder()
const size = (s: string) => enc.encode(s).length

/** 把一个版本打成 tar。“下载内容”里的文件都按文字存，仓库里又全是文字，所以这就是真的归档，终端里 tar xf 能解开 */
export function archive(r: Repo, hash: string, dir: string): string {
  const c = r.commits[hash]
  const mtime = Math.floor(Date.parse(c.date) / 1000)
  const field = (s: string, n: number) => s + '\0'.repeat(Math.max(0, n - size(s)))
  const oct = (v: number, n: number) => v.toString(8).padStart(n - 1, '0') + '\0'
  const paths = Object.keys(c.tree).sort()
  const dirs = new Set([dir + '/', ...paths.flatMap((p) => p.split('/').slice(0, -1).map((_, i, all) => `${dir}/${all.slice(0, i + 1).join('/')}/`))])
  const out: string[] = []
  const put = (name: string, text: string | null, mode: number) => {
    const n = text === null ? 0 : size(text)
    const head = (sum: string) =>
      field(name, 100) + oct(mode, 8) + oct(1000, 8) + oct(1000, 8) + oct(n, 12) + oct(mtime, 12) + sum + (text === null ? '5' : '0') + '\0'.repeat(100) + 'ustar  \0' + field('git', 32) + field('git', 32) + '\0'.repeat(183)
    const sum = enc.encode(head(' '.repeat(8))).reduce((a, b) => a + b, 0)
    out.push(head(sum.toString(8).padStart(6, '0') + '\0 '), text === null ? '' : text + '\0'.repeat((512 - (n % 512)) % 512))
  }
  for (const d of [...dirs].sort()) put(d, null, 0o755)
  for (const p of paths) put(`${dir}/${p}`, r.blobs[c.tree[p]], isExec(c, p) ? 0o755 : 0o644)
  return out.join('') + '\0'.repeat(1024)
}
