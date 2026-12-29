import type { ChatId } from '@/kernel/types'
import type { Save } from '@/kernel/store'
import { f, has } from './kit'

interface Hint {
  id: string
  chat: ChatId
  from: string
  lines: string[]
}

/** 当前卡在哪一步，以及最可能知道这件事的人会怎么说。由轻到重。 */
export function hint(s: Save): Hint {
  const g = (id: string, from: string, ...lines: string[]): Hint => ({ id, chat: (f(s, 'pact') ? 'three' : 'group') as ChatId, from, lines })
  const p = (id: string, from: 'shennian' | 'mingche', ...lines: string[]): Hint => ({ id, chat: from, from, lines })

  if (!f(s, 'joined')) {
    return {
      id: 'join',
      chat: 'office',
      from: 'office',
      lines: has(s, 'receipt')
        ? ['别的同学有没有这种情况？你们新生不是都在茶馆里问吗。', '去南梧茶馆搜一下你那个教室号，看是不是就你一个人。']
        : ['你在系统里点退课，退不掉会自动生成工单，看工单怎么说。', '工单回执里有同步日志，展开看看原来的课程号是什么。', '别的同学有没有这种情况？茶馆里搜一下课号。'],
    }
  }
  if (!f(s, 'nian')) return g('nian', 'mingche', '蓝鲸教学网里那门没名字的课点进去有讨论区，我看见有人发言了', '你在讨论区回她一句，把群号给她就行，884102')
  if (!f(s, 'shared')) {
    if (!has(s, 'receipt')) return g('receipt', 'mingche', '你多点几次退课，第二次它会吐一张工单出来', '工单回执里那段日志能展开，里面有个六位的课号')
    if (!has(s, 'course2014')) return g('course', 'shennian', '六位的是 2018 年以前的旧课号。评课驿站应该还留着老课的点评。', '评课驿站，搜 011400。')
    return g('share', 'mingche', '你查到什么了，截个图发群里啊', '工具栏那个相机截屏，然后在这儿点回形针发出来')
  }
  if (!f(s, 'grid') && !(f(s, 'lab0') && has(s, 'memo'))) {
    if (!has(s, 'survey'))
      return g('survey', 'shennian', '交作业的机器在 10.4.1 段，网信中心的子网表里写了那一段在哪栋楼。', '开物社的运维黑板报里有 2014 年秋天的无线普查，测点就在实验间门口。', '黑板报 2014-10-18 那条。三个基站的坐标和信号强度都有。')
    if (!has(s, 'circles')) return g('circles', 'shennian', '有信号强度就能反推距离。开物工具箱里有现成的。', '工具箱的无线覆盖估算，三个基站填进去，看圆交在哪。')
    return g('grid', 'mingche', '三个圆交在哪一格？边上有字母和数字', '横着数字母竖着数数字，报给我，我骑车去看')
  }
  if (!has(s, 'memo'))
    return g('memo', 'shennian', '茶馆那个 zero_index 说讲义都放在 CourseGit 上。开物社历届负责人里应该有他。', '陈屿，cy_ops。他的仓库是 cs1002a-lab，看 2014 年 11 月的提交。', '有一次提交三分钟后就撤回了。撤回的内容还在历史里。')
  if (!f(s, 'sheets')) {
    if (!has(s, 'lab0')) return g('lab0', 'mingche', '实验 0 在蓝鲸那门课的页面里，你点开看看你的配置')
    return g('sheets', 'shennian', '把你那份配置单的整页截出来，发到群里。')
  }
  if (!f(s, 'ops'))
    return g('ops', 'shennian', '三张图放在一起，每一行都有两张是一样的。', '陈屿那份备忘里有账号和密钥。地址栏里输主机和端口，用他的账号进。', `浏览器打开 ${'10.4.0.2:4102'}，login 填 svc_teach_old，种子末四位是 7C3E。`)
  if (!f(s, 'truth')) {
    if (!f(s, 'who')) return p('who', 'shennian', '先看她到底是谁。那台机器上应该有我们这一组的名单。', '/srv/b4/roster.txt。看到了截给我。')
    if (!f(s, 'what')) return p('what', 'shennian', '她该做什么，和她做了什么，对得上吗？找找实验规程。', '/srv/b4 下面有个 protocol 开头的文件，截给我。')
    return p('why', 'shennian', '日志在 /var/log/d04。有一个是专门看着人的。', 'r3_watch.log，看它每天半夜在干什么，截给我。')
  }
  if (!f(s, 'pact')) return { id: 'batch', chat: 'three', from: 'shennian', lines: ['/srv/b4 下面有个 queue 目录。', 'queue/next_batch.txt，截出来发这个群。'] }
  if (!f(s, 'depart')) return { id: 'depart', chat: 'three', from: 'mingche', lines: ['我们在排风亭这儿了，你到了喊一声'] }
  return { id: 'none', chat: 'three', from: 'mingche', lines: [] }
}
