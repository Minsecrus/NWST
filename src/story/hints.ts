import { LAB } from '@/kernel/facts'
import type { ChatId } from '@/kernel/types'
import type { Save } from '@/kernel/store'
import { f, has } from './kit'

interface Hint {
  id: string
  chat: ChatId
  from: string
  lines: string[]
}

/** 当前卡在哪一步，以及最可能知道这件事的人会怎么说。由轻到重，最后一条要写到照着点、照着敲就能过。 */
export function hint(s: Save): Hint {
  const g = (id: string, from: string, ...lines: string[]): Hint => ({ id, chat: (f(s, 'pact') ? 'three' : 'group') as ChatId, from, lines })
  const p = (id: string, from: 'shennian' | 'mingche', ...lines: string[]): Hint => ({ id, chat: from, from, lines })

  if (!f(s, 'joined')) {
    return {
      id: 'join',
      chat: 'office',
      from: 'office',
      lines: has(s, 'receipt')
        ? ['别的同学有没有这种情况？你们新生不是都在茶馆里问吗。', '去南梧茶馆搜一下你那个教室号，看是不是就你一个人。', '茶馆首页就有人发帖问 CS1000A.00，帖子里有个群，你点进去加一下。']
        : ['你在系统里点退课，退不掉会自动生成工单，看工单怎么说。', '工单回执里有同步日志，展开看看原来的课程号是什么。', '别的同学有没有这种情况？茶馆里搜一下课号。', '茶馆首页就有人发帖问 CS1000A.00，帖子里有个群，你点进去加一下。'],
    }
  }
  if (!f(s, 'nian')) return g('nian', 'mingche', '蓝鲸教学网里那门没名字的课点进去有讨论区，我看见有人发言了', '你在讨论区回她一句，把群号给她就行，884102')
  if (!f(s, 'shared')) {
    if (has(s, 'course2014')) return g('share', 'mingche', '你查到什么了，截个图发群里啊', '工具栏那个相机截屏，然后在这儿点回形针发出来', '就评课驿站 011400 那一页，打开它，点右上角的相机，再回群里点回形针，选最上面那张')
    if (!has(s, 'receipt') && !f(s, 'got.receipt')) return g('receipt', 'mingche', '你多点几次退课，第二次它会吐一张工单出来', '工单回执里那段日志能展开，里面有个六位的课号', '教务课表上点 CS1000A.00，连点两次退课，再去“我的工单”打开那张，最下面的“同步日志”点开就是')
    return g('course', 'shennian', '六位的是 2018 年以前的旧课号。评课驿站应该还留着老课的点评。', '评课驿站，搜 011400。', '搜出来的页面里点“展开 2018 年以前的点评”，整页截给我们。')
  }
  if (!f(s, 'grid') && !(f(s, 'lab0') && has(s, 'memo'))) {
    if (!has(s, 'survey'))
      return g('survey', 'shennian', '交作业的机器在 10.4.1 段，网信中心的子网表里写了那一段在哪栋楼。', '开物社的运维黑板报里有 2014 年秋天的无线普查，测点就在实验间门口。', '黑板报 2014-10-18 那条。三个基站的坐标和信号强度都有。', '开物社网站上面点“黑板报”，年份选 2014，打开“中区无线普查”。')
    if (!has(s, 'circles')) return g('circles', 'shennian', '有信号强度就能反推距离。开物工具箱里有现成的。', '工具箱的“无线覆盖”，三个基站填进去，看圆交在哪。', 'P0 填 -40，n 填 2.8。黑板报上那三行可以整段复制，粘进第一行的格子里会自己填好。')
    return g('grid', 'mingche', '三个圆交在哪一格？边上有字母和数字', '横着数字母竖着数数字，报给我，我骑车去看', '我照着也画了一个，好像是 M04？你看对不对，对就回我一声 M04')
  }
  if (!has(s, 'memo'))
    return g(
      'memo',
      'shennian',
      '茶馆那个 zero_index 说讲义都放在 CourseGit 上。开物社历届负责人里应该有他。',
      '陈屿，cy_ops，仓库是 cs1002a-lab。2014 年 11 月有一次提交，三分钟后就撤回了。',
      '撤回的内容还在历史里。仓库页上面点“提交”，往下翻到 2014-11-12 23:41 的 lab3: update handout，点进去。',
      '地址栏输 git.lug.nwst.edu.cn/cy_ops/cs1002a-lab/commits/main，打开 2014-11-12 23:41 那条。那次改了三个文件，点上面列表里的 ops/b4-notes.md，就是他的备忘。',
    )
  if (!f(s, 'sheets') && !f(s, 'ops')) {
    if (!has(s, 'lab0')) return g('lab0', 'mingche', '实验 0 在蓝鲸那门课的页面里，你点开看看你的配置')
    return g('sheets', 'shennian', '把你那份配置单的整页截出来，发到群里。', '蓝鲸里点开 CS1000A.00 的《实验 0》，点右上角的相机，再回群里点回形针，选最上面那张。')
  }
  if (!f(s, 'ops'))
    return g('ops', 'shennian', '三张图放在一起，每一行都有两张是一样的。', '陈屿那份备忘里有账号和密钥。地址栏里输主机和端口，用他的账号进。', `地址栏输 ${LAB.host}:${LAB.port}。login 填 ${LAB.user}，vlan 填 ${LAB.vlan}，seed 填 ${LAB.seed}，ops_key 在陈屿的备忘里，整串复制过来。`)
  if (!f(s, 'truth')) {
    if (!f(s, 'who')) return p('who', 'shennian', '先看她到底是谁。那台机器上应该有我们这一组的名单。', '/srv/b4/roster.txt。看到了截给我。', '在那台机器上敲 cat /srv/b4/roster.txt，然后点相机，发到我这儿。')
    if (!f(s, 'what')) return p('what', 'shennian', '她该做什么，和她做了什么，对得上吗？找找实验规程。', '/srv/b4 下面有个 protocol 开头的文件，截给我。', '敲 cat /srv/b4/protocol-v2014.10.txt，然后点相机，发到我这儿。')
    return p('why', 'shennian', '日志在 /var/log/d04。有一个是专门看着人的。', 'r3_watch.log，看它每天半夜在干什么，截给我。', '敲 cat /var/log/d04/r3_watch.log，然后点相机，发到我这儿。')
  }
  if (!f(s, 'pact')) return { id: 'batch', chat: 'three', from: 'shennian', lines: ['/srv/b4 下面有个 queue 目录。', 'queue/next_batch.txt，截出来发这个群。', '敲 cat /srv/b4/queue/next_batch.txt，点相机，发到这个群里。'] }
  if (!f(s, 'depart')) return { id: 'depart', chat: 'three', from: 'mingche', lines: ['我们在排风亭这儿了，你到了喊一声'] }
  return { id: 'none', chat: 'three', from: 'mingche', lines: [] }
}

/** 这一步的提示已经说到第几条。自己问的和队友主动说的合在一起数，不重复 */
export const told = (s: Save, id: string) => Math.max((f(s, 'ask:' + id) as number) ?? 0, (f(s, 'idle:' + id) as number) ?? 0)
