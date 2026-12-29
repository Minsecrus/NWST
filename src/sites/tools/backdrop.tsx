import { memo } from 'react'

// 中区现状轮廓，只求认得出方位。坐标为分幅图坐标，单位米，y 向北。
const LAWN = 'M50 29H262C267 29 270 32 270 37V82C270 88 267 91 261 91H52C44 91 40 87 40 79V39C40 33 44 29 50 29Z'
const POND = 'M82 62C80 74 92 80 106 78C116 76 122 80 130 74C137 68 134 56 124 52C114 48 108 50 98 47C88 45 83 52 82 62Z'
const GYM = 'M60 174H124L130 180V230L124 236H60L54 230V180Z'
const HALLS = 'M186 235h64v15h-64zM186 206h64v15h-64zM274 235h64v15h-64zM274 206h64v15h-64zM186 176h64v14h-64z'
const ROADS: [string, number][] = [
  ['M-10 274H410', 10], ['M-10 21H410', 9], ['M32 21V120C32 160 20 176 20 214V274', 7], ['M358 21V274', 8],
  ['M154 96V274', 7], ['M32 96H358', 4], ['M261 96V274', 5],
]
export const MARKS = [
  { x: 188, y: 77, t: '中心绿地' },
  { x: 92, y: 205, t: '体育馆' },
]

export const Backdrop = memo(function Backdrop() {
  return (
    <g fill="none">
      {ROADS.map(([d, w]) => <path key={d} d={d} stroke="#eceeed" strokeWidth={w} />)}
      <path d={LAWN} fill="#edf4ef" />
      <path d={POND} fill="#fff" />
      <path d={GYM + HALLS} fill="#eceeed" />
    </g>
  )
})
