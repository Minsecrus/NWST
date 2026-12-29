import { usePageShot, useTitle } from '@/kernel/site'
import { binary, exact, float, hexOf, OPS, whole, run, signed, type Op, type Width } from './bits'
import { useKept } from './kept'
import { Radio, Take } from './take'

const WIDTHS = [['8', '8 位'], ['16', '16 位'], ['32', '32 位'], ['64', '64 位']] as const

export function Bits() {
  const [mode, setMode] = useKept<'int' | 'float'>('bits.mode', 'int')
  return (
    <>
      <p><Radio name="数的种类" value={mode} set={setMode} options={[['int', '整数'], ['float', '浮点数']]} /></p>
      {mode === 'int' ? <Ints /> : <Floats />}
    </>
  )
}

function Ints() {
  const [width, setWidth] = useKept<'8' | '16' | '32' | '64'>('bits.w', '8')
  const w = Number(width) as Width
  const [a, setA] = useKept('bits.a', '')
  const [b, setB] = useKept('bits.b', '')
  const [op, setOp] = useKept<Op>('bits.op', '+')
  const x = whole(a, w)
  const y = whole(b, w)
  const r = typeof x === 'bigint' && typeof y === 'bigint' ? run(op, x, y, w) : null
  const row = (v: bigint) => [binary(v, w), hexOf(v, w), String(signed(v, w)), String(v)]
  useTitle('进制与位运算')
  usePageShot(typeof x === 'bigint' ? { title: `${w} 位整数`, lines: [`${a} = ${row(x).join('  ')}`, ...(r ? [`${op} ${b} = ${row(y as bigint).join('  ')}`, `= ${row(r.value).join('  ')}`] : [])] } : null)
  const line = (label: string, v: bigint | string, set?: (n: bigint) => void) => typeof v === 'bigint' && (
    <tr>
      <td>{label}</td>
      <td><Grid v={v} w={w} set={set} /></td>
      <td>{hexOf(v, w)}</td>
      <td>{String(signed(v, w))}</td>
      <td>{String(v)}</td>
    </tr>
  )
  return (
    <>
      <p><Radio name="位数" value={width} set={setWidth} options={WIDTHS} /></p>
      <p className="bits-in">
        <input type="text" className="mono" aria-label="第一个数" placeholder="100 或 0x64" spellCheck={false} value={a} onChange={(e) => setA(e.target.value)} />
        <select aria-label="运算" value={op} onChange={(e) => setOp(e.target.value as Op)}>{OPS.map((o) => <option key={o}>{o}</option>)}</select>
        <input type="text" className="mono" aria-label="第二个数" placeholder="-37" spellCheck={false} value={b} onChange={(e) => setB(e.target.value)} />
      </p>
      {[x, y].map((v, i) => typeof v === 'string' && v && <p key={i} className="tools-bad">{i ? b : a}：{v}。</p>)}
      {typeof x === 'bigint' && (
        <div className="tools-wide">
          <table className="tools-table bits">
            <thead><tr><th /><th>二进制</th><th>十六进制</th><th>有符号</th><th>无符号</th></tr></thead>
            <tbody>
              {line('A', x, (n) => setA(hexOf(n, w)))}
              {line('B', y, (n) => setB(hexOf(n, w)))}
              {r && line(`A ${op} B`, r.value)}
              {!r && line('~A', BigInt.asUintN(w, ~x))}
              {!r && line('-A', BigInt.asUintN(w, -x))}
            </tbody>
          </table>
        </div>
      )}
      {r && <p>{[r.carry !== undefined && (r.carry ? (op === '-' ? '最高位有借位，按无符号看不够减' : '最高位有进位，按无符号看放不下') : op === '-' ? '没有借位' : '没有进位'), r.overflow !== undefined && (r.overflow ? '有符号溢出' : '有符号没有溢出'), r.note].filter(Boolean).join('；')}{(r.carry !== undefined || r.note) && '。'}</p>}
      {typeof x === 'bigint' && <Take name="bits.txt" text={[['A', x], ...(typeof y === 'bigint' ? [['B', y]] : []), ...(r ? [[`A ${op} B`, r.value]] : [])].map(([l, v]) => [String(l).padEnd(8), ...row(v as bigint)].join('  ')).join('\n') + '\n'} />}
    </>
  )
}

/** 每一位都能点，点一下翻过来 */
function Grid({ v, w, set }: { v: bigint; w: number; set?: (n: bigint) => void }) {
  return (
    <span className="bits-grid">
      {Array.from({ length: w }, (_, i) => {
        const at = BigInt(w - 1 - i)
        const on = (v >> at) & 1n
        return set ? <button key={i} type="button" aria-label={`第 ${at} 位`} onClick={() => set(v ^ (1n << at))}>{String(on)}</button> : <i key={i}>{String(on)}</i>
      })}
    </span>
  )
}

function Floats() {
  const [text, setText] = useKept('bits.f', '')
  const [prec, setPrec] = useKept<'32' | '64'>('bits.prec', '32')
  const f = float(text, Number(prec) as 32 | 64)
  const e = f && (f.kind === '非规格化' ? 1 - f.bias : f.exp - f.bias)
  useTitle('进制与位运算')
  usePageShot(f ? { title: prec === '32' ? '单精度浮点' : '双精度浮点', lines: [text, f.bits.join(' '), f.hex, exact(f.kept)] } : null)
  return (
    <>
      <p className="bits-in"><input type="text" className="mono" aria-label="小数" placeholder="0.1" value={text} onChange={(x) => setText(x.target.value)} /><Radio name="精度" value={prec} set={setPrec} options={[['32', 'float'], ['64', 'double']]} /></p>
      {text.trim() && !f && <p className="tools-bad">认不出这个数。可以写 0.1、-6.02e23、inf 写成 Infinity。</p>}
      {f && (
        <>
          <table className="tools-table bits float">
            <tbody>
              <tr><td>符号</td><td>{f.bits[0]}</td><td>{f.bits[0] === '1' ? '负' : '正'}</td></tr>
              <tr><td>阶码</td><td>{f.bits[1]}</td><td>{f.exp}{f.kind === '规格化' && `，减去 ${f.bias} 是 ${e}`}</td></tr>
              <tr><td>尾数</td><td>{f.bits[2]}</td><td>{f.kind === '规格化' ? '前面还有个不写出来的 1' : f.kind}</td></tr>
              <tr><td>十六进制</td><td>{f.hex}</td><td /></tr>
              <tr><td>实际存的</td><td>{exact(f.kept)}</td><td>{Number.isFinite(f.kept) && Number(text) !== f.kept ? '和写的不一样' : ''}</td></tr>
            </tbody>
          </table>
          <Take name="float.txt" text={`${text}\n${f.bits.join(' ')}\n${f.hex}\n${exact(f.kept)}\n`} />
        </>
      )}
    </>
  )
}
