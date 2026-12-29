import { CATALOG } from '@/world/catalog'
import { ME } from '@/world/me'
import { clockOf } from '@/world/time'
import { STUDENTS } from './directory'
import type { Space } from './spaces'

export interface Classmate {
  name: string
  college: string
  mail?: string
}

/** 讨论区里露过面的外院同学，要在名单里找得到 */
const SEEN: Record<string, string[]> = {
  'MATH1001.03': ['郁文彬', '丁语桐', '贾一帆', '宁采薇', '卞思齐', '季扬', '裘实', '梅雨辰', '竺青'],
  'PHYS1001A.01': ['丁语桐', '毕海洋', '贾一帆', '曲鸣', '卞思齐', '季扬', '梅雨辰'],
}
const HOME: Record<string, string> = { 郁文彬: '数学科学学院', 丁语桐: '物理学院', 贾一帆: '数学科学学院', 宁采薇: '数学科学学院', 卞思齐: '数学科学学院', 季扬: '物理学院', 裘实: '数学科学学院', 梅雨辰: '物理学院', 竺青: '数学科学学院', 毕海洋: '物理学院', 曲鸣: '物理学院' }
const COLLEGE = ['数学科学学院', '物理学院', '信息学院', '工程学院', '化学与材料学院', '网络空间安全学院', '地球与空间学院', '生命科学学院']
const REST = `
白一鸣 包乐天 鲍思远 边洛 蔡知远 曹雨薇 柴静宜 常乐 陈笃行 陈念安 陈述 成欢 池墨 储宁 丛越 崔明澈 戴一航 单予安 邓星野 狄然 董知秋 杜若 段辰 樊清越 范仲文 方与同 房宇航 冯见山 符晓 傅青 甘棠 高屹 葛天 耿直 宫雪 古月 顾北辰 关河 郭一笑 韩松 郝运 何其幸 贺兰 洪波 侯雨晴 胡不归 花朵 黄粱 惠安 霍思远 嵇康宁 纪北 简单 江流 姜尚 焦点 金戈 荆楚 康庄 柯然 孔方 匡正 赖清 蓝田 劳逸 雷鸣 冷杉 黎明 李归 李可 李拾 李玄 连城 梁辰 廖阔 林深 林一苇 凌云 刘白 刘青山 柳絮 龙吟 娄外 卢山 鲁直 陆离 路遥 罗盘 骆铃 吕望 马良 麦田 毛尖 孟夏 米粒 苗条 闵行 莫愁 牟尼 穆清 倪端 聂小满 宁静 牛津 欧阳朔 潘多 庞然 裴度 彭程 皮特 平川 蒲草 戚风 齐鸣 钱塘 乔安 秦川 邱实 曲直 屈原野 冉冉 任重 荣华 阮籍安 桑榆 沙洲 尚可 邵阳 沈园 盛夏 施工 石磊磊 史今 舒展 宋词 苏打 孙尚 谭笑 汤泉 唐突 陶然 田间 童谣 万一 汪然 王不留 韦编 卫星 魏晋 温度 文质 翁同 吴钩 伍佰 武陵 夏至 冼尘 向晚 项脊 萧然 谢桥 辛夷 邢台 熊猫 徐行 许愿 薛涛 严冬 言午 阳光 杨过 姚黄 叶问舟 伊人 易水 殷切 尹始 应许 尤其 于是 余波 俞伯 虞美 袁野 岳阳 云开 臧否 曾经 詹天 章回 张弓 张帆 赵州 甄别 郑重 钟意 周正 朱砂 祝融 庄周 卓然 邹平 左右 左岸
`.trim().split(/\s+/)

const rng = (seed: string) => {
  let a = 2166136261
  for (const c of seed) a = Math.imul(a ^ c.charCodeAt(0), 16777619)
  return () => ((a = Math.imul(a ^ (a >>> 13), 1274126177) + 0x6d2b79f5) >>> 0) / 4294967296
}
/** 同一门课每次推出来的名单都一样。计算机学院的课全是本院同学 */
export function classmates(s: Space): Classmate[] {
  const o = CATALOG.find((x) => x.code === s.code)
  const size = o?.taken ?? 40
  const r = rng(s.code)
  const cs = STUDENTS.filter((x) => x.name !== ME.name).map((x) => ({ x, k: r() })).sort((a, b) => a.k - b.k).map(({ x }): Classmate => ({ name: x.name, college: ME.college, ...(x.mail ? { mail: x.mail } : {}) }))
  const said = new Set([...(s.main?.labs ? [...TEAMS.flat(), ...LONE.map((x) => x.name)] : []), ...(s.main?.talks ?? []).flatMap((t) => t.posts.map((p) => p.who)), ...(s.extra?.talks ?? []).flatMap((t) => t.posts.map((p) => p.who))])
  const need = cs.filter((x) => said.has(x.name))
  const pool = cs.filter((x) => !said.has(x.name))
  const out: Classmate[] = [{ name: ME.name, college: ME.college, mail: ME.mail }, ...need]
  if (/^CS100[12]/.test(s.code)) out.push(...pool.slice(0, size - out.length))
  else {
    const known = SEEN[s.code] ?? [...said].filter((n) => n !== s.teacher && !STUDENTS.some((x) => x.name === n) && !/助教/.test(n))
    out.push(...known.map((name) => ({ name, college: HOME[name] ?? COLLEGE[Math.floor(r() * COLLEGE.length)] })))
    const mine = Math.floor(size * (s.main ? 0.45 : 0.12))
    out.push(...pool.slice(0, mine))
    const rest = REST.map((name) => ({ name, k: r(), c: COLLEGE[Math.floor(r() * (s.main ? 2 : COLLEGE.length))] })).sort((a, b) => a.k - b.k)
    out.push(...rest.slice(0, Math.max(0, size - out.length)).map(({ name, c }) => ({ name, college: c })))
  }
  return out.sort((a, b) => a.name.localeCompare(b.name, 'zh'))
}

// ---- 实验 3 分组 ----

export interface Loner {
  name: string
  /** 他自己写的一句 */
  say: string
  mins: number
  ok: boolean
  re: string
  /** 等不到的话，什么时候和谁组上了 */
  gone?: [at: number, mate: string]
}
export const TEAMS: [string, string][] = [
  ['车以安', '华子墨'], ['谭可欣', '罗佳怡'], ['邓雨菲', '沙心怡'], ['李星河', '周舟'], ['林书豪', '张子轩'], ['陈嘉树', '何思雨'], ['温馨', '曲文静'], ['徐佳慧', '唐诗韵'], ['龙腾', '夏天'], ['倪嘉伟', '方景明'],
]
const LONE: Loner[] = [
  { name: '牛犇', say: '一般都在 5306', mins: 6, ok: true, re: '行！我就在 5306 第二排坐着，投影仪紫的那一边。' },
  { name: '赵子龙', say: '不拖到周日晚上', mins: 4, ok: true, re: '好！状态图我今晚就能画一版。', gone: [clockOf('2026-09-23 14:20'), '李佳蔚'] },
  { name: '祝嘉豪', say: '会画图，不会写报告', mins: 9, ok: true, re: '组！说好了啊，画图归我，报告归你。' },
  { name: '毕思源', say: '', mins: 15, ok: true, re: '可以可以，不过我周三晚上有社团。' },
  { name: '吴迪', say: '作业一般提前两天写完', mins: 38, ok: true, re: '可以。你先把次态表列一版，我来化简。' },
  { name: '李博文', say: '找做过 FPGA 的', mins: 25, ok: false, re: '不好意思，我想找做过 FPGA 的，你再问问别人。' },
  { name: '甘霖', say: '', mins: 52, ok: false, re: '已经说好人了，忘了在这里登记。抱歉。', gone: [clockOf('2026-09-22 09:30'), '纪元'] },
  { name: '李佳蔚', say: '想把行人按钮那部分做完整', mins: 20, ok: true, re: '好呀，按钮那部分给我，你做主状态机？', gone: [clockOf('2026-09-23 14:20'), '赵子龙'] },
  { name: '纪元', say: '', mins: 45, ok: false, re: '和甘霖约好了。', gone: [clockOf('2026-09-22 09:30'), '甘霖'] },
  { name: '汤圆', say: '夜猫子优先', mins: 90, ok: true, re: '行，但是十一点以前别找我。上午十一点。' },
]
/** 此刻还单着的，和已经成组的。mate 是和我成了一组的人 */
export function board(now: number, mate?: string) {
  const lone = LONE.filter((x) => x.name !== mate && !(x.gone && x.gone[0] <= now && x.gone[1] !== mate))
  const teams: [string, string][] = [...TEAMS]
  for (const x of LONE) if (x.gone && x.gone[0] <= now && x.name !== mate && x.gone[1] !== mate && x.name < x.gone[1]) teams.push([x.name, x.gone[1]])
  return { lone, teams }
}
