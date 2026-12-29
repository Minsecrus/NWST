import { AZHE, CUIYI, CY, HANMO, PANKE, QINF, WJX, YE10, ZHUANGX } from '../../people.mjs'

export default (r) => {
  r.desc('镜像站同步状态检查')

  r.commit(QINF, '2012-02-11 22:04:30', '脚本检查，不靠我每天早上手动看', { 'README.md': true, 'check.sh': true, 'mirrors.conf': true })
  r.commit(QINF, '2012-02-12 09:17:55', '路径加引号\n\n我在黑板报上保证过的。', {
    'check.sh': [
      ['f=$ROOT/$name/.lastsync', 'f="$ROOT/$name/.lastsync"'],
      ['if [ ! -e $f ]; then', 'if [ ! -e "$f" ]; then'],
      ['$(stat -c %Y $f)', '$(stat -c %Y "$f")'],
      ['[ $age -gt $hours ]', '[ "$age" -gt "$hours" ]'],
    ],
  })
  r.commit(CY, '2013-11-02 21:40:13', '加 ubuntu ubuntu-releases pypi', {
    'mirrors.conf': [['archlinux       12\n', 'archlinux       12\nubuntu          12\nubuntu-releases 48\npypi            6\n']],
  })
  r.commit(CY, '2014-11-09 22:31:08', '锁文件也看一眼\n\npypi 卡了两天，lastsync 是旧的，但是进程还在，谁也没觉得不对。', {
    'check.sh': [['done < mirrors.conf', '    l="$ROOT/$name/.lock"\n    if [ -e "$l" ] && [ $(( ($(date +%s) - $(stat -c %Y "$l")) / 3600 )) -gt "$hours" ]; then\n        echo "$name 的锁文件没人删"\n    fi\ndone < mirrors.conf']],
  })
  r.commit(HANMO, '2015-11-21 18:25:44', 'b4-archive 不检查了！\n\n它一直 403，每小时发一封信，一天二十四封！\n目录是 root 的，我进不去，问了一圈也没有人知道是谁放的。', {
    'mirrors.conf': [['pypi            6\n', 'pypi            6\nCTAN            24\n# b4-archive    24     403，不知道是什么，知道的人请告诉我！\n']],
  })
  r.commit(WJX, '2017-10-15 15:08:26', '以 Python 重写\n\n首页需要机器可读的状态。原有检查项全部保留，行为一致。', {
    'check.sh': null,
    'check.py': true,
    'README.md': [["./check.sh | mail -E -s '镜像站' root", './check.py > /srv/www/status.json'], ['太久就写信给维护组。', '结果写进 status.json 给首页用，太久没更新的由 cron 写信给维护组。']],
  })
  r.commit(PANKE, '2020-03-02 21:36:12', '课程附件目录也加进来\n\n今天上午 CourseGit 打不开，以后附件走这边，请大家放心。', {
    'mirrors.conf': [['CTAN            24\n', 'CTAN            24\ncoursegit-files 1\n']],
  })
  r.commit(AZHE, '2023-03-12 15:02:31', 'crates.io-index', {
    'mirrors.conf': [['coursegit-files 1\n', 'coursegit-files 1\ncrates.io-index 2\n']],
  })
  r.commit(YE10, '2024-06-30 21:20:17', 'CentOS 移到 vault\n\n旧的不会再更新了，也就不需要有人惦记它更新没有。', {
    'mirrors.conf': [['ubuntu          12\n', 'ubuntu          12\n# centos-vault         2024-06-30 起不再变化\n']],
  })
  r.commit(CUIYI, '2024-10-20 02:11:49', 'fix: 磁盘告警阈值 95% -> 85%\n\nedge case: 收到告警的人在地铁上。', {
    'check.py': [['DISK_LIMIT = 0.95', 'DISK_LIMIT = 0.85']],
  })
  r.commit(ZHUANGX, '2026-08-31 16:45:03', '新增 nix-channels、msys2', {
    'mirrors.conf': [['crates.io-index 2\n', 'crates.io-index 2\nnix-channels    24\nmsys2           12\n']],
  })
}
