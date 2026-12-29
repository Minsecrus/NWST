import { CHENYU, COURSE, LIN } from '@/kernel/facts'
import { of, type World } from '@/world/ledger'
import { addr, bounce, type Mail } from '@/world/mail'
import { ME } from '@/world/me'
import type { Part } from '@/world/parts'
import { clockOf, office } from '@/world/time'

declare module '@/world/ledger' {
  interface ActMap {
    /** 点开了演练邮件里的链接 */
    'mail.bait': { where: string }
  }
}

const NIC = addr('网络信息中心', 'noc')
const FANG = addr('方晓岚', 'xlfang')
const QIAN = addr('钱玉琴', 'yqqian')
const DRILL = 'drill.0916'

const at = clockOf
const base: Omit<Mail, 'to'>[] = [
  {
    id: 'open', at: at('2026-08-21 10:00'), from: NIC, subject: '你的学生邮箱已开通',
    body: `地址是 ${ME.mail}，毕业后保留到当年 6 月 30 日。\n\n教务处、图书馆、教学网的通知都会发到这里，建议每天看一次。单封附件不超过 50 MB。\n\n收不到信，或者想换邮箱前缀，写信到 noc@nwst.edu.cn。前缀每人只能改一次。`,
  },
  {
    id: 'class', at: at('2026-09-05 20:12'), from: FANG, subject: '计算机学院 2026 级：下周一正式上课',
    body: '各位同学：\n\n军训辛苦了，这两天好好补觉。几件事：\n\n1. 9 月 7 日周一正式上课，课表在[教务系统](jw.nwst.edu.cn/timetable)里看，别看错周次。\n2. 教材周日下午两点到五点在五教 5101 领，带学生证，可以替室友领。\n3. 学费补缴、助学贷款回执，9 月 18 日前交到我办公室，五教 5208。\n4. 军训晒伤的去校医院拿药膏，刷学生证不要钱。\n\n有事打我电话或者校聊找我都行，晚上十一点以后除非急事，第二天再说。\n\n方晓岚',
  },
  {
    id: 'phish', at: at('2026-09-11 15:30'), from: NIC, subject: '提醒：近期有冒充统一身份认证的钓鱼邮件',
    body: '近日有师生收到标题为“邮箱即将停用”“学费补贴申领”的邮件，链接指向仿冒的登录页面。\n\n看一眼网址就能分辨：学校的系统都以 nwst.edu.cn 结尾。我们不会通过邮件、短信或校聊向你要密码和验证码。\n\n[通知全文](www.nwst.edu.cn/notice/20260911-01)',
  },
  {
    id: DRILL, at: at('2026-09-16 09:03'), from: { name: '校园邮件管理中心', mail: 'admin@nwst-mail.com' }, subject: '【重要】您的邮箱将于 24 小时内停用',
    body: '尊敬的用户：\n\n系统检测到您的邮箱容量已达上限（99.7%），将于 24 小时内停止收发邮件，已存邮件将被清空。\n\n请立即点击下方链接完成免费扩容，逾期不予恢复：\n\n[http://nwst-mail.com/upgrade](nwst-mail.com/upgrade)\n\n校园邮件管理中心\n2026 年 9 月 16 日',
  },
  {
    id: 'leave', at: at('2026-09-17 17:20'), from: FANG, subject: '中秋离校登记，9 月 23 日前回复',
    body: '各位同学：\n\n中秋 25 日到 27 日放假。要回家或者外出过夜的，9 月 23 日周三下班前直接回复这封邮件，写清楚去哪儿、哪天走、哪天回。留校的回两个字“留校”。\n\n不回我就得一个一个打电话，大家体谅一下。\n\n方晓岚',
  },
]

const NO_COURSE = new RegExp(`${COURSE.code.replace('.', '\\.')}|CS1000|${COURSE.room}|置课|课表.{0,8}多|退课|退不掉`, 'i')
const reply = (m: Mail, from: Mail['from'], when: number, body: string): Mail[] => [
  { id: `re.${m.id}.${from.mail}`, at: when, from, to: ME.mail, re: m.id, subject: /^(回复|re)[：:]/i.test(m.subject) ? m.subject : `回复：${m.subject || '（无主题）'}`, body },
]

function answer(m: Mail, w: World): Mail[] | undefined {
  const text = `${m.subject}\n${m.body}`
  switch (m.to) {
    case ME.mail:
      return [{ ...m, id: 'self.' + m.id }]
    case CHENYU.mail:
      return [bounce(m, m.to, '550 5.1.1 user unknown（该邮箱已于 2016-07-01 随毕业注销）')]
    case LIN.mail:
      return [bounce(m, m.to, '550 5.1.1 user unknown（该邮箱已于 2015-08-31 停用）')]
    case 'cabinet@d04.nwst.edu.cn':
      return [bounce(m, m.to, '550 5.4.4 Host not found, name=d04.nwst.edu.cn（该域名已于 2015-08-31 停止解析）')]
    case 'mailer-daemon@nwst.edu.cn':
      return []
    case FANG.mail: {
      if (m.re === 'leave' || /留校|离校|回家|中秋/.test(text)) {
        const stay = /留校|不回|不走/.test(m.body)
        return reply(m, FANG, office(m.at, 35), stay ? '好，登记留校了。\n\n25 号晚上食堂一楼发月饼，凭学生证领，去晚了只剩五仁。' : '登记了。路上注意安全，到了在班级群里说一声。\n\n返校是 27 号晚上十点半前，宿舍要查寝。')
      }
      if (NO_COURSE.test(text)) return reply(m, FANG, office(m.at, 50), '这个我在校聊上回过你，学院这边确实看不到这门课。\n\n钱老师那边如果也查不到，你就先正常上别的课，别耽误作业。需要我出面的时候跟我说。')
      return reply(m, FANG, office(m.at, 90), '收到。着急的话直接校聊找我，我邮箱看得慢。')
    }
    case QIAN.mail:
      if (NO_COURSE.test(text)) return reply(m, QIAN, office(m.at, 120), '同学你好。\n\n查过了，本学期开课目录里没有这个课号，学院无法处理不存在的课程。\n\n如系统显示有误，请在教务系统提交工单，由系统管理员核实。\n\n学院教务办公室')
      return reply(m, QIAN, office(m.at, 150), '同学你好，来信收到。\n\n教务相关事项请写清学号、课堂号和具体诉求，或于工作时间到五教 5206 办理。\n\n学院教务办公室')
    case NIC.mail:
    case 'noc@mail.nwst.edu.cn':
      if (m.re === DRILL || /nwst-mail|扩容|停用|钓鱼|容量/.test(text))
        return reply(m, NIC, office(m.at, 20), of(w, 'mail.bait').length ? '谢谢上报。你收到的是我们做的演练，链接点开以后应该已经看到说明了。\n\n下次先看网址，再点。' : '谢谢上报，你是全校第 214 个报告这封邮件的人。\n\n这是我们做的演练。没点链接就来问，做得很对。')
      if (/前缀|改名|换.{0,4}(邮箱|地址)/.test(text)) return reply(m, NIC, office(m.at, 60), '前缀可以改一次，改完旧地址立即失效，已经用它注册过的茶馆、CourseGit 都要自己去换。\n\n确定要改的话，回复新前缀（小写字母、数字和下划线，4 到 16 位），我们在三个工作日内处理。')
      if (/10\.4\.|机房|d04/i.test(text)) return reply(m, NIC, office(m.at, 180), '10.4.0.0/16 是中区的网段，登记表在[校内子网](nic.nwst.edu.cn/subnets)里可以查到。登记表之外的情况我们不掌握，也没有现场权限。\n\n如果有设备异常占用地址，请附上时间和 IP。')
      return reply(m, NIC, office(m.at, 90), '来信收到，已转值班工程师。\n\n网络不通的，先在[在线诊断](nic.nwst.edu.cn/diag)里测一下，把结果截图发来会快很多。')
    default:
      return undefined
  }
}

/** 演练结果，第二周周二发 */
function drill(w: World): Mail {
  const bit = of(w, 'mail.bait').some((a) => a.at < at('2026-09-22 10:00'))
  return {
    id: 'drill.result', at: at('2026-09-22 10:00'), from: NIC, to: ME.mail, subject: '9 月 16 日钓鱼邮件演练结果',
    body: `9 月 16 日上午，我们以“校园邮件管理中心”的名义向 2026 级全体新生发了一封假的停用通知。发件域名是 nwst-mail.com，不是 nwst.edu.cn。\n\n1794 人收到，311 人点了链接，214 人向我们报告。\n\n${bit ? '你点了链接。没有关系，这次点了，下次就会先看网址。' : '你没有点链接。'}\n\n真的钓鱼邮件会比这封像得多。拿不准就转发到 noc@nwst.edu.cn，问一句不丢人。`,
  }
}

export default {
  mails: (w) => [...base.map((m) => ({ ...m, to: ME.mail })), drill(w)],
  answer,
} satisfies Part
