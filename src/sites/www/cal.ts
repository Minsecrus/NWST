/** 校历。周一为一周之始 */
export interface Term {
  key: string
  name: string
  /** 第 1 周的周一 */
  start: string
  weeks: number
  /** 落在日历格子里的字 */
  marks: Record<string, string>
  /** 不上课的日子 */
  off: string[]
  /** 按别的日子的课表上课 */
  swap: Record<string, string>
  notes: [string, string][]
}
const span = (from: string, to: string): string[] => {
  const out: string[] = []
  for (let t = Date.parse(from); t <= Date.parse(to); t += 86400000) out.push(new Date(t).toISOString().slice(0, 10))
  return out
}
export const TERMS: Term[] = [
  {
    key: 'fall', name: '秋季学期', start: '2026-09-07', weeks: 18,
    marks: { '2026-09-10': '教师节', '2026-09-20': '补周二', '2026-09-25': '中秋节', '2026-10-01': '国庆节', '2026-10-10': '补周三', '2026-10-18': '校庆日', '2026-12-12': '四六级', '2027-01-01': '元旦' },
    off: [...span('2026-09-25', '2026-09-27'), ...span('2026-10-01', '2026-10-07'), '2027-01-01'],
    swap: { '2026-09-20': '2026-10-06', '2026-10-10': '2026-10-07' },
    notes: [
      ['8月22日', '新生报到'],
      ['8月24日–9月5日', '新生军训'],
      ['9月7日', '正式上课'],
      ['9月7日–20日', '必修课、专业选修课补退选'],
      ['9月27日', '通识选修课补退选截止'],
      ['第3–8周', '中期退课'],
      ['10月12日–11月6日', '体质健康测试'],
      ['第10周', '期中考试，由任课教师安排'],
      ['12月21日起', '下学期课程预选'],
      ['第17、18周', '期末考试'],
      ['1月11日起', '寒假'],
    ],
  },
  {
    key: 'spring', name: '春季学期', start: '2027-02-22', weeks: 18,
    marks: { '2027-04-05': '清明', '2027-05-01': '劳动节', '2027-06-09': '端午' },
    off: ['2027-04-05', '2027-05-01', '2027-06-09'],
    swap: {},
    notes: [
      ['2月22日', '正式上课'],
      ['2月22日–26日', '上学期课程补考、缓考，晚间进行'],
      ['第1、2周', '改选期'],
      ['第8周', '转专业报名'],
      ['4月中旬', '校运动会，停课一天'],
      ['第10周', '期中考试，由任课教师安排'],
      ['第17、18周', '期末考试'],
      ['6月28日起', '暑假'],
      ['', '2027年清明节、劳动节、端午节的调休安排另行通知。'],
    ],
  },
]
const DAY = 86400000
export const iso = (t: number) => new Date(t).toISOString().slice(0, 10)
/** 学期里的第几周，0 表示不在这个学期 */
export function weekIn(term: Term, date: string) {
  const n = Math.floor((Date.parse(date) - Date.parse(term.start)) / (7 * DAY)) + 1
  return n >= 1 && n <= term.weeks ? n : 0
}
export const termOf = (date: string) => TERMS.find((t) => weekIn(t, date))
/** 这一天按星期几的课表上课；0 为不上课 */
export function runsAs(date: string): number {
  const term = termOf(date)
  if (!term || term.off.includes(date)) return 0
  const d = new Date(term.swap[date] ?? date).getUTCDay()
  return d || 7
}
export const DAYS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']
export const dayOf = (date: string) => DAYS[(new Date(date).getUTCDay() + 6) % 7]
/** 9月21日 */
export const cn = (date: string) => `${+date.slice(5, 7)}月${+date.slice(8, 10)}日`
