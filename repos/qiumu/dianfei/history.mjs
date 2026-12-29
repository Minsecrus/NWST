import { LANTIAN, QIUMU } from '../../students.mjs'

export default (r) => {
  r.desc('宿舍电费快没了发邮件（失效）')

  r.commit(QIUMU, '2024-11-20 01:12:38', '昨晚十一点停电，四个人都以为别人充了', {
    'dianfei.py': true,
    'conf.example.py': 'USER = "你的邮箱前缀@mail.nwst.edu.cn"\nPASS = ""\nROOMMATES = [USER]\nBUILDING = 3\nROOM = 527\nLIMIT = 20  # 度\n',
    '.gitignore': 'conf.py\n__pycache__/\n',
    'README.md': '# 宿舍电费\n\n每天中午和晚上十点看一眼剩多少度，低于 20 度给全宿舍发邮件。\n\n`conf.example.py` 抄成 `conf.py`，填好，挂到 crontab 里。\n',
  })
  r.commit(QIUMU, '2024-11-20 12:03:51', '房号换成假的', { 'conf.example.py': [['BUILDING = 3\nROOM = 527\n', 'BUILDING = 1\nROOM = 101\n']] })
  r.commit(QIUMU, '2024-12-08 22:15:20', '抓不到的时候别报错，晚上十二点到六点那边不开门', {
    'dianfei.py': [['    m = re.search(r"剩余电量[^0-9]*([\\d.]+)", html)\n    return float(m[1])', '    m = re.search(r"剩余电量[^0-9]*([\\d.]+)", html)\n    if not m:\n        sys.exit("页面上没有电量，可能在维护")\n    return float(m[1])']],
  })
  r.branch('once')
  r.commit(LANTIAN, '2025-01-05 13:29:44', '一天只催一次', {
    'dianfei.py': [['left = balance(conf.BUILDING, conf.ROOM)\nprint(left)\nif left < conf.LIMIT:\n    mail(f"还剩 {left} 度，谁去充一下")', 'left = balance(conf.BUILDING, conf.ROOM)\nprint(left)\nif left < conf.LIMIT and time.localtime().tm_hour < 13:\n    mail(f"还剩 {left} 度，谁去充一下")'], ['import sys\n', 'import sys\nimport time\n']],
  })
  r.on('main')
  r.merge(QIUMU, '2025-01-05 14:10:02', 'Merge pull request #1 from lantian/once\n\n一天只催一次', 'once')
  r.commit(QIUMU, '2025-03-17 20:44:09', '失效了', {
    'README.md': [['# 宿舍电费\n', '# 宿舍电费\n\n**2025 年 3 月起不能用了。**数字校园改版，查电费要先登录，页面也不是原来那个了。我们宿舍现在排了班，一人管一个月，我就不修了。代码留着，想学怎么抓网页的可以看。\n']],
  })
}
