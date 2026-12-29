import { usePageShot, useTitle } from '@/kernel/site'
import { contrast, parseColor } from './contrast'
import { useKept } from './kept'
import { capacity, qr, svg, type Level } from './qr'
import { Radio, Take } from './take'

const LEVELS = [['L', '7%'], ['M', '15%'], ['Q', '25%'], ['H', '30%']] as const

export function QrTool() {
  const [text, setText] = useKept('qr.text', '')
  const [level, setLevel] = useKept<Level>('qr.level', 'M')
  const [ink, setInk] = useKept('qr.ink', '#000000')
  const q = text ? qr(text, level) : null
  const size = new TextEncoder().encode(text).length
  const picture = q ? svg(q, ink) : ''
  const faint = contrast(parseColor(ink)!, [255, 255, 255]) < 4
  useTitle('二维码')
  usePageShot(q ? { title: '二维码', lines: text.split('\n').slice(0, 6) } : null)
  return (
    <div className="qr">
      <div>
        <textarea aria-label="内容" placeholder="网址或者一段话" value={text} onChange={(e) => setText(e.target.value)} />
        <p>破损多少还能扫 <Radio name="纠错" value={level} set={setLevel} options={LEVELS} /></p>
        <p><label>颜色 <input type="color" value={ink} onChange={(e) => setInk(e.target.value)} /></label>{faint && <span className="tools-bad">太浅了，多半扫不出来。</span>}</p>
        {text && !q && <p className="tools-bad">放不下。这一档最多 {capacity(level)} 字节，现在有 {size}。一个汉字占 3 字节。长的内容放到网上，二维码里只写网址。</p>}
        {q && size > 300 && <p>内容多，格子会很密，印小了扫不出来。</p>}
        <Take text={picture} name="qrcode.svg" />
      </div>
      {q && <div className="qr-code" dangerouslySetInnerHTML={{ __html: picture }} />}
    </div>
  )
}
