import type { Taken } from '@/world/courses'
import { dateOf, held, LAST } from './calendar'
import { BLOCKS } from './courses'

const utc = (date: string, time: string) => `${date.replaceAll('-', '')}T${time.replace(':', '').padStart(4, '0')}00`
const esc = (s: string) => s.replace(/[\\;,]/g, (c) => '\\' + c)

/** 课表导出成日历文件。同一门课同一时段写成一条，停课、调休都落到具体日期上 */
export function ics(list: Taken[]): string {
  const out = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//NWST//JW//CN', 'X-WR-CALNAME:2026 秋季学期课表', 'BEGIN:VTIMEZONE', 'TZID:Asia/Shanghai', 'BEGIN:STANDARD', 'DTSTART:19700101T000000', 'TZOFFSETFROM:+0800', 'TZOFFSETTO:+0800', 'END:STANDARD', 'END:VTIMEZONE']
  for (const c of list)
    c.slots.forEach((slot, i) => {
      const b = BLOCKS.find((x) => x.from === slot.from)!
      const dates: string[] = []
      for (let week = 1; week <= LAST; week++) for (let day = 1; day <= 7; day++) if (held([c], week, day).some((h) => h.s === slot)) dates.push(dateOf(week, day))
      if (!dates.length) return
      const [first, ...rest] = dates
      out.push(
        'BEGIN:VEVENT', `UID:${c.code}-${i}@jw.nwst.edu.cn`, 'DTSTAMP:20260907T000000Z',
        `DTSTART;TZID=Asia/Shanghai:${utc(first, b.time[0])}`, `DTEND;TZID=Asia/Shanghai:${utc(first, b.time[1])}`,
        ...(rest.length ? [`RDATE;TZID=Asia/Shanghai:${rest.map((d) => utc(d, b.time[0])).join(',')}`] : []),
        `SUMMARY:${esc([c.name || c.code, slot.note].filter(Boolean).join(' '))}`, `LOCATION:${esc(slot.room)}`,
        `DESCRIPTION:${esc([c.code, c.teacher].filter(Boolean).join(' '))}`, 'END:VEVENT',
      )
    })
  return [...out, 'END:VCALENDAR', ''].join('\n')
}
