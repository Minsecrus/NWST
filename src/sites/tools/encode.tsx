import { usePageShot, useTitle } from '@/kernel/site'
import { useKept } from './kept'
import { FromFile, Radio, Take } from './take'

class Wrong extends Error {}
const wrong = (s: string): never => {
  throw new Wrong(s)
}
const enc = new TextEncoder()
const utf8 = (b: Uint8Array) => {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(b)
  } catch {
    // 也许是 GBK 的中文
    try {
      return new TextDecoder('gbk', { fatal: true }).decode(b)
    } catch {
      return wrong('解出来不是文字，可能是图片之类的二进制，或者中间少了一段')
    }
  }
}
const toHex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, '0')).join(' ')

export type Kind = 'base64' | 'url' | 'hex' | 'unicode' | 'html' | 'rot13'
export const KINDS: [Kind, string][] = [['base64', 'Base64'], ['url', 'URL'], ['hex', '十六进制'], ['unicode', '\\u 转义'], ['html', 'HTML 实体'], ['rot13', 'ROT13']]
const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', copy: '©', times: '×', hellip: '…', mdash: '—' }
const rot = (s: string) => s.replace(/[a-z]/gi, (c) => String.fromCharCode(((c.charCodeAt(0) & 31) + 12) % 26 + (c.charCodeAt(0) & 96) + 1))

export function convert(kind: Kind, back: boolean, text: string): string {
  switch (kind) {
    case 'rot13':
      return rot(text)
    case 'base64': {
      if (!back) return btoa(Array.from(enc.encode(text), (b) => String.fromCharCode(b)).join(''))
      // 网址里用的 - 和 _、折行、少了的等号，都认
      const s = text.replace(/\s/g, '').replace(/^data:[^,]*,/, '').replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '')
      const at = s.search(/[^A-Za-z0-9+/]/)
      if (at >= 0) wrong(`第 ${at + 1} 个字符“${s[at]}”不会出现在 Base64 里`)
      if (s.length % 4 === 1) wrong('长度不对，多了或者少了一个字符')
      return utf8(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)))
    }
    case 'url':
      if (!back) return encodeURIComponent(text)
      {
        const bad = /%(?![0-9a-f]{2})/i.exec(text)
        if (bad) wrong(`第 ${bad.index + 1} 个字符，% 后面要跟两位十六进制`)
        const bytes: number[] = []
        for (let i = 0; i < text.length; i++) {
          if (text[i] === '%') {
            bytes.push(parseInt(text.slice(i + 1, i + 3), 16))
            i += 2
          } else if (text[i] === '+') bytes.push(32)
          else {
            const c = String.fromCodePoint(text.codePointAt(i)!)
            bytes.push(...enc.encode(c))
            i += c.length - 1
          }
        }
        return utf8(Uint8Array.from(bytes))
      }
    case 'hex': {
      if (!back) return toHex(enc.encode(text))
      const s = text.replace(/0x|\\x|[\s:,-]/gi, '')
      const at = s.search(/[^0-9a-f]/i)
      if (at >= 0) wrong(`“${s[at]}”不是十六进制的数字`)
      if (s.length % 2) wrong('两位一个字节，现在是单数，少了一位')
      return utf8(Uint8Array.from(s.match(/../g) ?? [], (x) => parseInt(x, 16)))
    }
    case 'unicode':
      if (!back) return [...text].map((c) => (c < '\u0080' ? c : [...Array(c.length)].map((_, i) => '\\u' + c.charCodeAt(i).toString(16).padStart(4, '0')).join(''))).join('')
      return text.replace(/\\u\{([0-9a-f]{1,6})\}|\\u([0-9a-f]{4})|\\x([0-9a-f]{2})|\\([nrt\\])/gi, (_, a, b, c, d) => (d ? { n: '\n', r: '\r', t: '\t', '\\': '\\' }[d as 'n'] : a ? String.fromCodePoint(Math.min(parseInt(a, 16), 0x10ffff)) : String.fromCharCode(parseInt(b ?? c, 16))))
    case 'html':
      if (!back) return text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
      return text.replace(/&(?:#(\d+)|#x([0-9a-f]+)|([a-z]+));/gi, (all, d, h, n) => (n ? (NAMED[n.toLowerCase()] ?? all) : String.fromCodePoint(Math.min(d ? +d : parseInt(h, 16), 0x10ffff))))
  }
}
/** 看着像哪一种，解码时提一句 */
export function guess(text: string): Kind | null {
  const s = text.trim()
  if (s.length < 6) return null
  if (/%[0-9a-f]{2}/i.test(s)) return 'url'
  if (/\\u[0-9a-f]{4}/i.test(s)) return 'unicode'
  if (/&(#\d+|#x[0-9a-f]+|amp|lt|gt|quot);/i.test(s)) return 'html'
  if (/^([0-9a-f]{2}[\s:]?)+$/i.test(s)) return 'hex'
  if (/^[A-Za-z0-9+/_-]+={0,2}$/.test(s.replace(/\s/g, '')) && s.replace(/\s/g, '').length % 4 === 0) return 'base64'
  return null
}

export function Encode() {
  const [text, setText] = useKept('encode.text', '')
  const [kind, setKind] = useKept<Kind>('encode.kind', 'base64')
  const [way, setWay] = useKept<'to' | 'back'>('encode.way', 'back')
  let out = ''
  let bad = ''
  if (text)
    try {
      out = convert(kind, way === 'back', text)
    } catch (e) {
      if (!(e instanceof Wrong)) throw e
      bad = e.message
    }
  const looks = way === 'back' ? guess(text) : null
  useTitle('编码转换')
  usePageShot(out ? { title: '编码转换', lines: [KINDS.find(([k]) => k === kind)![1], ...out.split('\n').slice(0, 10)] } : null)
  return (
    <div className="tools-col">
      <textarea className="mono" aria-label="要转换的文字" placeholder="要转换的文字" spellCheck={false} value={text} onChange={(e) => setText(e.target.value)} />
      <p><FromFile onPick={setText} /> <Radio name="方向" value={way} set={setWay} options={[['back', '解码'], ['to', '编码']]} /></p>
      <p><Radio name="编码" value={kind} set={setKind} options={KINDS} /></p>
      {looks && looks !== kind && <p>看着像{KINDS.find(([k]) => k === looks)![1]}。<button className="btn plain" onClick={() => setKind(looks)}>按它解</button></p>}
      {bad && <p className="tools-bad">{bad}。</p>}
      {out && (
        <>
          <pre className="tools-out">{out}</pre>
          <div className="tools-line"><Take text={out} name="converted.txt" /><button className="btn plain" onClick={() => setText(out)}>拿这个结果接着转</button></div>
        </>
      )}
    </div>
  )
}
