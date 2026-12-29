import { useState } from 'react'
import { dateText } from '@/kernel/clock'
import { usePageShot, useTitle } from '@/kernel/site'
import { saveFile } from '@/world/files'
import { act, of, useWorld, type Act } from '@/world/ledger'
import { ME } from '@/world/me'
import { stamp } from '@/world/time'

type Cert = Act<'www.cert'>
/** 验证码由编号算出来，查验时再算一遍对上就行 */
export function codeOf(no: string) {
  let h = 2166136261
  for (const c of no + ME.id) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  const s = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  return Array.from({ length: 8 }, (_, i) => s[((h = Math.imul(h ^ (h >>> 13), 2246822519)) >>> 0) % s.length] + (i === 3 ? '-' : '')).join('')
}
function certText(a: Cert) {
  const [y, m, d] = dateText(a.at).split('-').map(Number)
  if (a.lang === '英文')
    return `Nanwu University of Science and Technology

                      CERTIFICATE OF ENROLLMENT

No. ${a.no}

This is to certify that LU Xingzhou (Student ID ${ME.id}) is a full-time
undergraduate student of the School of Computer Science at Nanwu University
of Science and Technology, majoring in Computer Science and Technology.
The student was enrolled in September 2026 in a four-year program and is
currently a first-year student.

Student Affairs Office
${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][m - 1]} ${d}, ${y}

Verification code: ${codeOf(a.no)}
Verify at www.nwst.edu.cn/proof
`
  return `                    南梧科学技术大学
                       在 读 证 明

编号：${a.no}

    兹证明 ${ME.name}（学号 ${ME.id}）系我校${ME.college}${ME.major}专业
全日制本科生，2026 年 9 月入学，学制四年，现为一年级学生。

    特此证明。

                                    学生工作处
                                    ${y} 年 ${m} 月 ${d} 日

验证码：${codeOf(a.no)}
查验：www.nwst.edu.cn/proof
`
}

export function Proof() {
  const w = useWorld()
  const all = of(w, 'www.cert')
  const [lang, setLang] = useState<Cert['lang']>('中文')
  const [code, setCode] = useState('')
  const [result, setResult] = useState('')
  useTitle('在读证明')
  usePageShot({ title: '在读证明', lines: all.length ? all.map((a) => `${a.no} ${a.lang} 验证码 ${codeOf(a.no)}`) : ['电子版当场下载，带验证码'] })
  const make = () => {
    const a = act('www.cert', { no: `ZM${dateText(w.clock).replace(/-/g, '')}${String(31 + all.length * 6).padStart(4, '0')}`, lang })
    saveFile(w, `在读证明${lang === '英文' ? '（英文）' : ''}.txt`, certText(a), 'www.nwst.edu.cn')
  }
  const check = () => {
    const c = code.trim().toUpperCase().replace(/[^A-Z\d]/g, '')
    const a = all.find((x) => codeOf(x.no).replace('-', '') === c)
    setResult(a ? `有效。编号 ${a.no}，${ME.name[0]}**，${ME.college}，${stamp(a.at).slice(0, 10)} 开具。` : '没有查到这份证明，请核对验证码。')
  }
  return (
    <div className="www-doc">
      <h1>开具在读证明</h1>
      <div className="www-inline">
        {(['中文', '英文'] as const).map((l) => <label key={l}><input type="radio" name="lang" checked={lang === l} onChange={() => setLang(l)} />{l}</label>)}
        <button onClick={make}>开具并下载</button>
      </div>
      {all.length > 0 && (
        <table>
          <thead><tr><th>编号</th><th>语种</th><th>开具时间</th><th>验证码</th><th></th></tr></thead>
          <tbody>{all.map((a) => <tr key={a.id}><td className="num">{a.no}</td><td>{a.lang}</td><td className="num">{stamp(a.at)}</td><td className="num">{codeOf(a.no)}</td><td><button className="www-text" onClick={() => saveFile(w, `在读证明${a.lang === '英文' ? '（英文）' : ''}.txt`, certText(a), 'www.nwst.edu.cn')}>下载</button></td></tr>)}</tbody>
        </table>
      )}
      <h1 className="www-next">查验</h1>
      <form className="www-inline" onSubmit={(e) => (e.preventDefault(), check())}>
        <label>验证码 <input type="text" size={12} value={code} onChange={(e) => (setCode(e.target.value), setResult(''))} /></label>
        <button disabled={!code.trim()}>查验</button>
        {result && <span role="status">{result}</span>}
      </form>
    </div>
  )
}
