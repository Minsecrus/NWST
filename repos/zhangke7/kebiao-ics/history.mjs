import { LANTIAN, ZHANGKE } from '../../students.mjs'

export default (r) => {
  r.desc('课表转日历')

  r.commit(ZHANGKE, '2024-09-08 14:22:50', '能用了', { 'kebiao.py': true, 'kebiao.csv': true, 'README.md': true })
  r.commit(ZHANGKE, '2024-09-08 23:40:12', '单双周', {
    'README.md': [['\n教务没有给导出', '\n单双周直接写在后面，别写成“单周”。\n\n教务没有给导出']],
  })
  r.commit(ZHANGKE, '2025-02-16 19:05:37', '新学期', { 'kebiao.py': [['START = date(2024, 9, 2)', 'START = date(2025, 2, 24)']] })
  r.branch('alarm')
  r.commit(LANTIAN, '2025-02-25 21:18:46', '提前 20 分钟提醒，西区到东区骑车要 15 分钟', {
    'kebiao.py': [['            print("END:VEVENT")', '            print("BEGIN:VALARM")\n            print("ACTION:DISPLAY")\n            print(f"DESCRIPTION:{name} {room}")\n            print(f"TRIGGER:-PT{REMIND}M")\n            print("END:VALARM")\n            print("END:VEVENT")'], ['# 每节课的起止时间', '# 提前几分钟响\nREMIND = 20\n\n# 每节课的起止时间']],
  })
  r.on('main')
  r.merge(ZHANGKE, '2025-02-26 08:03:19', 'Merge pull request #2 from lantian/alarm\n\n上课前提醒', 'alarm')
  r.commit(ZHANGKE, '2025-09-07 20:31:04', '2025 秋', { 'kebiao.py': [['START = date(2025, 2, 24)', 'START = date(2025, 9, 8)']] })
  r.commit(ZHANGKE, '2025-09-09 12:47:55', 'csv 从 Excel 另存出来带 BOM，第一门课会多一个看不见的字', {
    'kebiao.py': [['open(path, encoding="utf-8")', 'open(path, encoding="utf-8-sig")']],
  })
  r.commit(ZHANGKE, '2026-09-06 21:56:20', '2026 秋，9 月 7 日周一开始', { 'kebiao.py': [['START = date(2025, 9, 8)', 'START = date(2026, 9, 7)']] })
}
