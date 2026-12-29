/** 公共教室。编号规则与 /rules/room 一致：东区四位数字，西区第三教学楼为楼段加三位房号 */
export interface Hall {
  id: string
  name: string
  floors: number
  rooms: string[]
}
const pad = (n: number) => String(n).padStart(2, '0')
const span = (n: number) => Array.from({ length: n }, (_, i) => i + 1)
const grid = (head: string, floors: number, per: number) => span(floors).flatMap((f) => span(per).map((r) => `${head}${f}${pad(r)}`))

/** 编了号但不是教室：一教、三教的教师休息室和仓库，五教二层东侧是计算机学院办公室 */
const OFFICE = /^(1405|1407|3C30[158]|520[6-9]|5210)$/

export const HALLS: Hall[] = [
  { id: '1', name: '第一教学楼', floors: 5, rooms: grid('1', 5, 8).filter((r) => !OFFICE.test(r)) },
  { id: '2', name: '第二教学楼', floors: 4, rooms: grid('2', 4, 6) },
  { id: '3', name: '第三教学楼', floors: 4, rooms: ['3A', '3B', '3C'].flatMap((x) => grid(x, 4, 8)).filter((r) => !OFFICE.test(r)) },
  { id: '5', name: '第五教学楼', floors: 6, rooms: grid('5', 6, 10).filter((r) => !OFFICE.test(r)) },
]
export const ROOMS = HALLS.flatMap((h) => h.rooms)
export const VENUES = ['体育馆', '体育馆羽毛球场', '体育馆篮球场', '体育馆乒乓球室', '体育馆形体房', '游泳馆', '东区田径场', '西区田径场', '东区篮球场', '西区网球场']

export const hallOf = (room: string) => HALLS.find((h) => h.rooms.includes(room))
export const floorOf = (room: string) => Number(/^(?:[125]|3[ABC])(\d)/.exec(room)?.[1])
export const isLab = (room: string) => /^(230[1-3]|3B10[23]|530[4-6])$/.test(room)

/** 座位数 */
export function seatsOf(room: string): number {
  const [, wing, , no] = /^([125]|3[ABC])(\d)(\d\d)$/.exec(room) ?? []
  const n = Number(no)
  if (isLab(room)) return room === '5306' ? 90 : 80
  switch (wing) {
    case '1': return n === 3 ? 150 : n >= 7 ? 60 : 40
    case '2': return n === 1 ? 200 : n <= 3 ? 150 : 120
    case '3A': return n === 1 ? 160 : 90
    case '3B': return 60
    case '3C': return 40
    case '5': return n === 1 ? 150 : n <= 5 ? 90 : 60
    default: return 0
  }
}
