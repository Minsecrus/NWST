// 共享单车的账单截图：截的时候裁掉了状态栏。390 宽的逻辑像素，随容器缩放。
const INK = '#17191c'
const SUB = '#8a9097'
const LINE = '#eceef0'

const Row = ({ y, k, v, bold }: { y: number; k: string; v: string; bold?: boolean }) => (
  <>
    <text x="20" y={y} fill={bold ? INK : '#5c636a'}>{k}</text>
    <text x="370" y={y} textAnchor="end" fill={INK} fontWeight={bold ? 600 : 400}>{v}</text>
  </>
)

export default function Bill() {
  return (
    <svg viewBox="0 0 390 607" width="100%" height="100%" preserveAspectRatio="xMidYMid slice" fontFamily="var(--sans)" fontSize="15" style={{ background: '#fff', fontFeatureSettings: '"tnum"' }}>
      <defs>
        <clipPath id="bill-map"><rect y="50" width="390" height="196" /></clipPath>
      </defs>
      <path d="M27 17.5 19.5 25l7.5 7.5" fill="none" stroke={INK} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
      <text x="195" y="31" textAnchor="middle" fontSize="17" fontWeight="600" fill={INK}>行程账单</text>

      <g clipPath="url(#bill-map)">
        <rect y="50" width="390" height="196" fill="#f1efe9" />
        <g transform="rotate(-4 195 148)">
          {/* 上北下南：东区在右边 */}
          <g transform="matrix(-1 0 0 1 390 0)">
            <path d="M150 62h196q12 0 12 12v116q0 12-12 12H168q-18 0-18-18z" fill="#cfe5c0" />
            <path d="M186 98q34-22 74-6t70 2q18 30-8 58t-72 22-64-20-0-56z" fill="#c1dcb0" />
            <g fill="#e2ded5" stroke="#d6d1c6" strokeWidth=".8">
              <path d="M8 58h54v34H8zM8 108h40v52H8zM70 150h34v42H70zM8 178h46v26H8zM76 60h34v52H76z" />
              <path d="M376 66h40v44h-40zM376 128h40v60h-40zM180 224h64v26h-64zM262 224h88v26h-88zM76 224h60v30H76z" />
            </g>
            <g fill="none" stroke="#fff" strokeLinecap="round">
              <path d="M-10 214H410M128 30v240M-10 132q60-4 138 0M366 30v240" strokeWidth="11" />
              <path d="M62 40v176M128 100q60 34 104 30t128-46M232 130q8 40 2 84" strokeWidth="4.5" />
            </g>
            <g fill="none" stroke="#dcd7cc" strokeWidth=".7">
              <path d="M-10 208.2H122V138M-10 126q60-4 132 0V30M134 30V98" />
            </g>
          </g>
          <text x="58" y="176" fontSize="11.5" fill="#5d8a49">中心绿地</text>
          <text x="300" y="149" fontSize="10.5" fill="#8f897c">东区食堂</text>
          {[[278, 226], [38, 226], [278, 84]].map(([x, y]) => (
            <g key={`${x}${y}`}>
              <rect x={x - 7} y={y - 7} width="14" height="14" rx="3" fill="#4a86e0" />
              <text x={x} y={y + 4} textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#fff">P</text>
            </g>
          ))}
          <path d="M324 130q-30-1-58 1-4 1-4 8v68q0 7-8 7h-90q-8 0-9-8-5-38 1-68 38-3 64-24" fill="none" stroke="#1f9d6b" strokeWidth="4.6" strokeLinejoin="round" strokeLinecap="round" />
          <circle cx="324" cy="130" r="5.5" fill="#fff" stroke="#1f9d6b" strokeWidth="3.4" />
          <circle cx="220" cy="114" r="5.5" fill="#fff" stroke="#d8552f" strokeWidth="3.4" />
        </g>
      </g>

      <text x="20" y="284" fontSize="18" fontWeight="600" fill={INK}>9 月 22 日</text>
      <text x="370" y="284" textAnchor="end" fill={INK}>骑行 11 分钟</text>
      <g fontSize="15" fill="#5c636a">
        <text x="20" y="318">东区食堂</text>
        <path d="M92 312.5h20m-5-4.5 5 4.5-5 4.5" fill="none" stroke="#a9afb5" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        <text x="124" y="318">中心绿地</text>
      </g>
      <path d="M20 342h350" stroke={LINE} />
      <Row y={375} k="骑行费" v="免费" />
      <Row y={409} k="调度费" v="¥2.00" />
      <text x="20" y="431" fontSize="13" fill={SUB}>非停车区还车</text>
      <path d="M20 453h350" stroke={LINE} />
      <text x="20" y="492" fontSize="16" fontWeight="600" fill={INK}>实付</text>
      <text x="370" y="494" textAnchor="end" fontSize="26" fontWeight="650" fill={INK}>¥2.00</text>
      <path d="M20 517h350" stroke={LINE} />
      <Row y={549} k="付款方式" v="南梧卡" />
      <text x="20" y="583" fill="#5c636a">对这笔费用有疑问</text>
      <path d="m363 572.5 5.5 5.5-5.5 5.5" fill="none" stroke="#b3b9be" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
