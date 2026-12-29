// 问人、问部门、问教室、问课、问书：去学校主页、通讯录、教务和图书馆的数据里找。
import type { World } from '@/world/ledger'
import type { Reply } from './engine'
import { DOC } from './kb'

const ALIAS: [RegExp, string][] = [
  [/教务处/, 'jwc'], [/学生工作处|学工(处|部)|学生处|事务大厅/, 'xsc'], [/保卫处|保安/, 'bwc'], [/总务|后勤(处|大厅|集团)?/, 'zwc'], [/网信(中心)?|网络(信息)?中心/, 'nic'], [/现代教育技术|电教中心|现教/, 'met'], [/图书馆|东图/, 'lib'], [/校医院|医务室/, 'xyy'],
  [/档案馆/, 'archive'], [/党政办|校办/, 'office'], [/宣传部/, 'xcb'], [/马(克思主义学)?院|马院/, 'marx'], [/体育(教学)?部/, 'pe'], [/外语(教学)?(中心|学院)|英语系/, 'fl'],
  [/计算机学院|计(算机)?院/, 'cs'], [/数(学科)?学(科学)?学院|数院/, 'math'], [/物理学院|物院/, 'phys'], [/化学(与材料)?学院|材料学院|化院/, 'chem'], [/生命科学学院|生科院?/, 'bio'], [/工程学院/, 'eng'], [/地球与空间|地空/, 'geo'], [/信息学院|信院/, 'info'], [/网络?空间安全|网安/, 'sec'], [/管(理与人文学)?院|人文学院|管理学院/, 'mh'],
]
const FACET = /电话|分机|号码|联系|在哪|哪里|哪儿|地址|位置|怎么走|怎么去|邮箱|几点|上班|开门|办公时间|院长|处长|主任|秘书|辅导员|负责人|干什么|管什么|是什么[?？]?$|是什么(单位|部门|学院)|多少人|招了|专业/

type Unit = import('@/sites/www/org').Unit
const units = async () => import('@/sites/www/org')
const page = (u: Unit): string[] => [u.name, `www.nwst.edu.cn/org/${u.slug}`]

function describe(u: Unit, s: string, mailOf: (m: string) => string): Reply {
  const sec = u.sections?.find((x) => s.includes(x.name.replace(/（.*/, '')))
  const role = /秘书|教秘/.test(s) ? /秘书/ : /辅导员/.test(s) ? /2026级辅导员|辅导员/ : /院长|处长|主任|馆长|负责人|领导/.test(s) ? /^(院长|处长|主任|馆长|部长)$/ : null
  const src = page(u)
  const topic = `who:${u.slug}`
  if (role) { const p = u.people.find((x) => role.test(x.role)); if (p) return { text: `${u.name}的${p.role}是${p.name}${p.room ? `，${p.room}` : ''}${p.tel ? `，分机 ${p.tel}` : ''}${p.mail ? `，邮箱 ${mailOf(p.mail)}` : ''}。`, refs: [], src, topic } }
  if (sec) return { text: `${sec.name}，${sec.room}，分机 ${sec.tel}。管${sec.work}。`, refs: [], src, topic }
  if (/多少人|招了|几个人/.test(s) && u.freshmen) return { text: `${u.name} 2026 级本科生 ${u.freshmen} 人。`, refs: [], src, topic }
  if (/专业/.test(s) && u.majors) return { text: `${u.name}有${u.majors.join('、')}${u.majors.length > 1 ? `，${u.majors.length} 个专业` : ''}。`, refs: [], src, topic }
  const lead = `${u.name}在${u.place}，电话 ${u.tel}${u.mail ? `，邮箱 ${u.mail}` : ''}${u.hours ? `，${u.hours}` : ''}。`
  if (/电话|分机|号码|邮箱|在哪|哪里|哪儿|位置|怎么(走|去)|几点|上班|开门/.test(s)) return { text: lead + (u.sections?.length && /电话|分机/.test(s) ? `\n\n${u.sections.map((x) => `${x.name}，${x.tel}，${x.work}`).join('\n')}` : ''), refs: [], src, topic }
  return { text: `${lead}\n\n${u.about[0].replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')}`, refs: [], src, topic }
}

/** 文档说的事归哪个部门。追问“在哪”“电话多少”时用 */
const OWNER: Record<string, string> = {
  card: 'xsc', proof: 'xsc', counsel: 'xsc', aid: 'xsc', insurance: 'xsc', dorm: 'xsc', club: 'xsc', scholar: 'xsc', leave: 'cs', drop: 'cs', withdraw: 'cs', 'timetable-odd': 'cs', select: 'jwc', exam: 'jwc', transfer: 'jwc', retake: 'cs', gpa: 'jwc', calendar: 'jwc',
  police: 'bwc', locked: 'bwc', bike: 'bwc', lost: 'bwc', scam: 'bwc', visit: 'bwc', repair: 'zwc', bus: 'zwc', canteen: 'zwc', express: 'zwc', greenland: 'zwc', energy: 'zwc', map: 'zwc', wifi: 'nic', vpn: 'nic', mail: 'nic', 'subnet-table': 'nic', 'hpc-account': 'nic', 'ai-platform': 'nic', 'ai-ta': 'nic',
  'lib-hours': 'lib', borrow: 'lib', seat: 'lib', opac: 'lib', stack: 'lib', o231: 'lib', clinic: 'xyy', gym: 'pe', pe: 'pe', 'pe-test': 'pe', 'dept-code': 'archive', cet: 'jwc', raise: 'zwc',
}
export async function whoIs(id: string, kind: string, s: string): Promise<Reply | null> {
  const { UNITS, mailOf } = await units()
  if (kind === 'person') { const { STAFF } = await import('@/sites/learn/directory'); const p = STAFF.find((x) => x.name === id); return p ? person(p, UNITS, mailOf) : null }
  const u = UNITS.find((x) => x.slug === (kind === 'who' ? id : OWNER[id]))
  return u ? describe(u, /秘书|辅导员/.test(s) ? s : s + '在哪电话', mailOf) : null
}

type Staff = import('@/sites/learn/directory').Staff
function person(p: Staff, all: Unit[], mailOf: (m: string) => string): Reply {
  const seat = all.flatMap((u) => u.people.map((x) => ({ u, x }))).find((y) => y.x.name === p.name)
  void mailOf
  return { text: `${p.name}，${p.unit}${p.post ? `，${p.post}` : ''}。邮箱 ${p.mail}${seat?.x.room ? `，办公室 ${seat.x.room}` : ''}${seat?.x.tel ? `，分机 ${seat.x.tel}` : ''}。`, refs: [], src: ['蓝鲸教学网', `learn.nwst.edu.cn/directory?q=${encodeURIComponent(p.name)}`], topic: `person:${p.name}` }
}

/** 在哪、怎么走、哪年建的：按校园总平图答 */
async function place(s: string): Promise<Reply | null> {
  const m = /^(?:请问|从.{1,8}到|去)?(.{2,12}?)(?:是)?(?:在(?:哪|什么地方)|怎么(?:走|去)|(?:是)?(?:哪|那)年(?:建|修)|什么时候(?:建|修)|位置|几层|有几层)/.exec(s) ?? /^怎么去(.{2,12}?)[?？]?$/.exec(s)
  if (!m) return null
  const name = m[1].replace(/^(学校|校内|南梧)的?/, '')
  // 旧楼、拆掉的楼和绿地里那几样，让人自己去图上看
  if (/排风|风亭|四教|四方|绿地|草坪|平房|月饼|机房|实验室|配电/.test(name)) return null
  if (/^[东中西]区$/.test(name)) return { text: `学校分东、中、西三个区，中区在另外两区之间。从东门到西区宿舍走路四十分钟，骑车十一分钟，工作日有班车，停二教、东图、体育馆和西区宿舍。`, refs: ['bus'], src: ['学校主页', 'www.nwst.edu.cn/about/campus'], topic: 'doc:bus' }
  if (/(哪|那)年|什么时候(建|修)/.test(s)) return null
  const { findPlaces, SHEETS } = await import('@/sites/campus/map/places')
  const FULL: Record<string, string> = { 东图: '东区图书馆', 图书馆: '东区图书馆', 一教: '第一教学楼', 二教: '第二教学楼', 三教: '第三教学楼', 五教: '第五教学楼', 食堂: '东区食堂', 快递: '快递', 操场: '田径场' }
  const no = /^(\d{1,2}) ?(?:号楼|栋)$/.exec(name)
  if (no) FULL[name] = `东区学生公寓 ${no[1]} 号楼`
  const list = findPlaces(FULL[name] ?? name).filter((p) => !p.to)
  const p = list.find((x) => x.name === (FULL[name] ?? name)) ?? list[0]
  if (!p || !(p.name.includes(name) || p.name.includes(FULL[name] ?? name) || (p.alias ?? '').split(' ').some((a) => a === name))) return null
  const storeys = /(\d+)$/.exec(p.build ?? '')?.[1]
  const zone = SHEETS[p.sheet].name
  return {
    text: `${p.name.startsWith(zone) ? p.name : `${zone}，${p.name}`}${storeys && Number(storeys) > 1 ? `，${storeys} 层` : ''}，${p.from} 年起使用。${p.use}。${p.open ? `\n\n${p.open}。` : ''}${p.has?.length ? `\n\n${p.has.join('\n')}` : ''}`,
    refs: [], src: ['校园总平图', `campus.nwst.edu.cn${SHEETS[p.sheet].path}?p=${p.id}`], topic: `place:${p.id}`,
  }
}

export async function about(q: string, w: World): Promise<Reply | null> {
  void w
  const s = q.replace(/\s/g, '')
  if (/答疑/.test(s) && !/一〇八|108/.test(s)) return { text: DOC.tutoring.answer, refs: ['tutoring'], topic: 'doc:tutoring' }
  // 教室
  const room = /(?<![\d.])((?:[125]|3[a-c])\d{3})(?![\d.年级届/米元块人分步字个-]|\s*年)/i.exec(s)?.[1].toUpperCase()
  if (room && s.length < 24) {
    const { hallOf, floorOf, isLab, HALLS } = await import('@/sites/jw/rooms')
    const h = hallOf(room)
    const own = HALLS.find((x) => x.id === room[0])!
    const src = ['公共教学楼', 'www.nwst.edu.cn/buildings']
    if (!h) return { text: /^520[6-9]$|^5210$/.test(room) ? `${room} 不是教室，五教二层东侧那一排是计算机学院的办公室。` : `${own.name}没有 ${room} 这个教室，再核对一下房号。`, refs: ['room'], src }
    return { text: `${h.id === '3' ? `西区第三教学楼 ${room[1]} 座` : `东区${h.name}`}，${'零一二三四五六'[floorOf(room)]}层${isLab(room) ? '，是机房' : ''}。${room.startsWith('3B') ? '\n\nB 座和 A 座差一层：A 座一楼穿过连廊，到的是 B 座二楼。认准门口的字母再上下楼。' : ''}`, refs: ['room'], src, topic: 'doc:room' }
  }
  if (/教师|老师|教授|人|谁|邮箱|办公室|电话|怎么样|给分|课|在哪|^[\u4e00-\u9fff]{2,4}[?？]?$|是谁/.test(s) || s.length < 14) {
    const [{ STAFF }, { UNITS, mailOf }] = await Promise.all([import('@/sites/learn/directory'), units()])
    const p = STAFF.find((x) => s.includes(x.name) && !/办公室|中心|值班|信箱|[处科室部院馆队]$/.test(x.name)) ?? (() => {
      const short = /([\u4e00-\u9fff])老师/.exec(s)?.[1]
      const hit = short ? STAFF.filter((x) => x.name.startsWith(short)) : []
      return hit.length === 1 ? hit[0] : undefined
    })()
    if (p) {
      if (/怎么样|给分|评价|好不好|严不严|点名|推荐|水不水/.test(s)) return { text: `给分和讲课怎么样，我不替人打分。评课驿站按名字搜得到上过课的人怎么说，看写了作业量和考试形式的那几条。`, refs: [], src: ['评课驿站', `rate.nwst.edu.cn/?q=${encodeURIComponent(p.name)}`], topic: `person:${p.name}` }
      if (/教(什么|哪)|什么课|开.{0,4}课|哪门课/.test(s)) {
        const { CATALOG } = await import('@/world/catalog')
        const list = CATALOG.filter((o) => o.teacher.includes(p.name))
        return { text: list.length ? `${p.name}这学期开 ${list.length} 个课堂：\n${list.slice(0, 6).map((o) => `${o.code} ${o.name}`).join('\n')}` : `${p.name}这学期没有开课。`, refs: [], src: ['教务系统', 'jw.nwst.edu.cn/teachers'], topic: `person:${p.name}` }
      }
      return person(p, UNITS, mailOf)
    }
    // 指名道姓，但在职的里面没有
    if (/周维桢/.test(s)) return { text: '数值分析的老师，今年夏天退休了，在职的通讯录里已经查不到。评课驿站里还有他以前的评价。', refs: [], src: ['评课驿站', `rate.nwst.edu.cn/?q=${encodeURIComponent('周维桢')}`] }
    if (/江悦|程一诺|沙一鸣|应书瑶/.test(s)) return { text: DOC.ta.answer, refs: ['ta'], topic: 'doc:ta' }
    const named = /(林知远|陈屿|沈念|周明彻|cy_ops|zylin|t04017)/i.exec(s)?.[1]
    if (named) return /林知远|zylin|t04017/i.test(named)
      ? { text: '在职教职工里没有这个人。通讯录只收现在在岗的，退休和调走的都查不到，学校邮箱也会停掉。\n\n他开过的课、上过的人怎么说，评课驿站可以按名字搜；当年的大纲和作业在蓝鲸的历史归档里，也能按教师查。', refs: ['addressbook'], topic: 'doc:gone-staff' }
      : { text: '同学的个人信息我看不到。通讯录里能查到的只有本院系在读的同学，毕业的和别的院系的都不在里面。', refs: ['addressbook'], topic: 'doc:addressbook' }
  }
  // 部门
  const bare = s.replace(/[?？]$/, '')
  if (FACET.test(s) || ALIAS.some(([re]) => bare.replace(re, '') === '') || bare.length <= 7 && /[处院部馆]$/.test(bare)) {
    const { UNITS, mailOf } = await units()
    const slug = ALIAS.find(([re]) => re.test(s))?.[1]
    const sec = UNITS.find((u) => u.sections?.some((x) => x.name.length > 3 && s.includes(x.name.replace(/（.*/, ''))))
    const u = sec ?? UNITS.find((x) => x.slug === slug) ?? UNITS.find((x) => s.includes(x.name))
    // 图书馆、校医院几点开门这类，文档里写得更细
    if (u && !(['lib', 'xyy'].includes(u.slug) && /在哪|哪里|哪儿|怎么(走|去)|位置|几层/.test(s)) && !(['lib', 'xyy'].includes(u.slug) && /几点|开门|关门|开放|上班|借|座/.test(s)) && !(u.slug === 'cs' && /转|换/.test(s))) return describe(u, s, mailOf)
  }
  // 楼和地方
  const spot = await place(s)
  if (spot) return spot
  // 书
  const title = /《([^》]{2,30})》/.exec(q)?.[1] ?? /^(?:图书馆|馆里|东图)?(?:有没有|有)([\u4e00-\u9fffA-Za-z ]{2,20}?)(?:这本书|的书)吗?[?？]?$/.exec(s)?.[1]
  if (title && !/控制论/.test(title)) {
    const { search, fullTitle } = await import('@/sites/lib/books')
    const hit = search(title, 'title')
    const src = ['图书馆', `lib.nwst.edu.cn/?q=${encodeURIComponent(title)}`]
    if (!hit.length) return { text: `馆藏目录里没有搜到《${title}》。可以换个写法再搜，或者在图书馆网站上荐购。`, refs: [], src }
    return { text: `有。\n${hit.slice(0, 3).map((b) => `《${fullTitle(b).replace(/　/g, ' ')}》，${b.author}，${b.year}，索书号 ${b.call}`).join('\n')}\n\n在不在架以图书馆网站上的状态为准。`, refs: [], src, topic: 'doc:opac' }
  }
  // 别的课谁教、什么时候上
  if (/谁教|谁上|哪个老师|什么时候上|周几|几点|在哪上|多少学分|名额|选得上|满了吗|开课吗|(有没有|有).{0,14}课|没有课|开不开/.test(s)) {
    const { CATALOG } = await import('@/world/catalog')
    const { left } = await import('@/sites/jw/seats')
    const D = '一二三四五六日'
    const where = ['教务系统', 'jw.nwst.edu.cn/course']
    if (/通识|选修课|公选/.test(s)) {
      const open = CATALOG.filter((o) => o.kind === '通识' && left(o, w.clock) > 0).sort((a, b) => left(b, w.clock) - left(a, w.clock))
      return { text: open.length ? `现在还有空位的通识课：\n${open.slice(0, 8).map((o) => `${o.name}，${o.teacher}，周${D[o.slots[0].day - 1]} ${o.slots[0].from}–${o.slots[0].to} 节，剩 ${left(o, w.clock)} 个`).join('\n')}\n\n9 月 27 日 24:00 截止，满了的可以候补。` : '通识课现在都满了，可以登记候补，9 月 27 日 24:00 截止。', refs: ['select'], src: ['教务系统', 'jw.nwst.edu.cn/select'], topic: 'doc:select' }
    }
    const sport = CATALOG.filter((o) => o.code.startsWith('PE1001') && o.slots.some((x) => x.note && s.includes(x.note)))
    if (sport.length && /课|班|满|名额|选/.test(s)) return { text: `体育（一）的${sport[0].slots[0].note}这学期 ${sport.length} 个班：\n${sport.slice(0, 8).map((o) => `${o.code}，${o.teacher}，周${D[o.slots[0].day - 1]} ${o.slots[0].from}–${o.slots[0].to} 节，${left(o, w.clock) ? `剩 ${left(o, w.clock)} 个` : '满了'}`).join('\n')}\n\n第 3 周可以调剂一次。`, refs: ['pe'], src: ['教务系统', 'jw.nwst.edu.cn/apply/pe'], topic: 'doc:pe' }
    const short = (n: string) => n.replace(/ [A-C]\d?$|（.）$/g, '')
    const names = [...new Set(CATALOG.map((o) => o.name))].filter((n) => short(n).length > 2 && s.includes(short(n))).sort((a, b) => b.length - a.length)
    if (names.length) {
      const list = CATALOG.filter((o) => o.name === names[0])
      return { text: `${names[0]}，${list[0].credit} 学分，这学期 ${list.length} 个课堂：\n${list.slice(0, 6).map((o) => `${o.code}，${o.teacher}，${o.slots.map((x) => `周${D[x.day - 1]} ${x.from}–${x.to} 节 ${x.room}`).join('；')}`).join('\n')}`, refs: [], src: ['教务系统', `jw.nwst.edu.cn/course?q=${encodeURIComponent(names[0])}`] }
    }
    const asked = /^(?:请问|学校|这学期)?(?:有没有|有)?([\u4e00-\u9fffA-Za-z]{2,12}?)(?:这门课|课)?(?:谁教|谁上|是?哪个老师|有没有课|开课吗|开不开|有课吗|的课吗?)/.exec(s)?.[1]
    if (asked && !/晚上|上午|下午|今天|明天|老师|周|节|教室|什么|哪|怎么|几|宿舍|食堂|图书馆/.test(asked)) return { text: `这学期的开课目录里没有《${asked}》。以前开没开过，评课驿站里按课名能搜到。`, refs: [], src: where }
  }
  return null
}
