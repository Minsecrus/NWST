import { DOC, DOCS, type Doc } from './kb'
import { convertTime } from './time'
import { analyze, askedAuthorship, body } from './prose'

/* 检索：中文二元分词，英文和数字按词，BM25 打分 */
const STOP = /[的了吗呢吧啊呀嘛谁啥我你您他她它们是在有想要能会把给让这那个和与或及被从到对也都就还很太过着不没]/
const FILLER = /为什么|什么|怎么样|怎么|怎样|如何|哪里|哪儿|哪个|哪些|多少|可以|可不可以|能不能|是不是|有没有|请问|问一下|帮我|告诉我|意思|一下/g
const STOP_WORDS = new Set(['the', 'is', 'to', 'of', 'how', 'what'])

export function tokens(s: string): string[] {
  const out: string[] = []
  for (const run of s.normalize('NFKC').toLowerCase().match(/[a-z0-9][a-z0-9+#]*|[\u4e00-\u9fff]+/g) ?? []) {
    if (/^[a-z0-9]/.test(run)) {
      if (!STOP_WORDS.has(run)) out.push(run)
    } else if (run.length === 1) out.push(run)
    else for (let i = 0; i + 1 < run.length; i++) out.push(run.slice(i, i + 2))
  }
  return out
}
const meaningful = (t: string) => /^[a-z0-9]/.test(t) || ![...t].some((c) => STOP.test(c))

const K1 = 1.4
const B = 0.6
const INDEX = DOCS.map((doc) => {
  // 同义说法最能代表“别人会怎么问”，权重给三倍
  const all = [...tokens(doc.keys), ...tokens(doc.keys), ...tokens(doc.keys), ...tokens(doc.from), ...tokens(doc.text), ...tokens(doc.answer)]
  const tf = new Map<string, number>()
  for (const t of all) tf.set(t, (tf.get(t) ?? 0) + 1)
  return { doc, tf, len: all.length, keys: new Set(tokens(doc.keys)) }
})
const AVG = INDEX.reduce((s, x) => s + x.len, 0) / INDEX.length
const DF = new Map<string, number>()
for (const { tf } of INDEX) for (const t of tf.keys()) DF.set(t, (DF.get(t) ?? 0) + 1)
const idf = (t: string) => Math.log(1 + (INDEX.length - (DF.get(t) ?? 0) + 0.5) / ((DF.get(t) ?? 0) + 0.5))

export function retrieve(q: string): { doc: Doc; score: number; cover: number }[] {
  let terms = [...new Set(tokens(q.replace(FILLER, ' ')))].filter(meaningful)
  // 去掉虚词以后剩下的单字没有区分度
  if (terms.some((t) => t.length > 1)) terms = terms.filter((t) => t.length > 1)
  if (!terms.length) return []
  const total = terms.reduce((s, t) => s + idf(t), 0)
  return INDEX.map(({ doc, tf, len, keys }) => {
    let score = 0
    let hit = 0
    for (const t of terms) {
      const f = tf.get(t)
      if (!f) continue
      score += (idf(t) * f * (K1 + 1)) / (f + K1 * (1 - B + (B * len) / AVG))
      // 只在正文里顺带提到的词，算半个命中
      hit += idf(t) * (keys.has(t) ? 1 : 0.5)
    }
    return { doc, score, cover: hit / total }
  })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
}

export interface Reply {
  text: string
  refs: string[]
  /** 先写出这半句，卡住，再整段换成 text */
  stall?: string
}
export interface Context {
  ops: boolean
  ending?: string
  clock: number
  today: string
  /** 之前的问答，旧的在前 */
  log: { q: string; a: string }[]
}

const UNKNOWN = [
  '这个我不知道。我能查的是教务、图书馆、网络、一〇八和后勤的公开文档，里面没有提到。',
  '查了一遍，没有找到能对上的内容。换个说法再问一次也许能碰上，也可能确实没有。',
  '不清楚。与其猜一个给你，不如直接说没查到。',
  '没有这方面的资料。这种事去茶馆发个帖，多半比问我快。',
  '翻到的几段都对不上你问的，我就不硬凑了。',
  '不知道。',
  '这超出我手头的文档了。',
  '没找到。可以问得具体一点，带上系统名字或者课程号，我再查一次。',
  '我没有读到过这方面的东西。',
  '答不上来。要是和上课有关，教务处网站上有各科室的电话；别的事，我也说不准该找谁。',
]
const unknown = (log: Context['log']) => {
  const used = log.filter((x) => UNKNOWN.includes(x.a)).length
  return { text: UNKNOWN[used % UNKNOWN.length], refs: [] }
}

const NO_FOURTH = '学校现有第一、第二、第三、第五教学楼，没有第四教学楼。一教、二教、五教在东区，三教在西区。如果在别处看到“第四教学楼”的说法，请以学校公布的楼宇名录为准。'
const FOURTH_JOKE = '倒是有些校友把东门外已经拆掉的“四方网苑”叫作四教，那是一家网吧。'

/** 只含数字和四则运算的式子 */
function arithmetic(q: string): string | null {
  const src = q.normalize('NFKC').replace(/×/g, '*').replace(/÷/g, '/').replace(/(等于(多少|几)|是多少|=|\?|\s)+$/g, '').replace(/\s/g, '')
  if (!/^[-\d.+*/()^%]+$/.test(src) || !/\d[+\-*/^%]\(?-?\d/.test(src)) return null
  let i = 0
  const atom = (): number => {
    if (src[i] === '-') { i++; return -atom() }
    if (src[i] === '(') {
      i++
      const v = sum()
      if (src[i++] !== ')') throw 0
      return v
    }
    const m = /^\d+(\.\d+)?/.exec(src.slice(i))
    if (!m) throw 0
    i += m[0].length
    return Number(m[0])
  }
  const pow = (): number => {
    const v = atom()
    if (src[i] !== '^') return v
    i++
    return v ** pow()
  }
  const mul = () => {
    let v = pow()
    while (/[*/%]/.test(src[i] ?? '')) {
      const op = src[i++]
      const w = pow()
      v = op === '*' ? v * w : op === '/' ? v / w : v % w
    }
    return v
  }
  const sum = () => {
    let v = mul()
    while (/[+-]/.test(src[i] ?? '')) v = src[i++] === '+' ? v + mul() : v - mul()
    return v
  }
  try {
    const v = sum()
    if (i !== src.length) return null
    return Number.isFinite(v) ? String(Number(v.toPrecision(12))) : '除数是零，没有结果。'
  } catch {
    return null
  }
}

const say = (text: string, ...refs: string[]): Reply => ({ text, refs })

export function answer(q: string, ctx: Context): Reply {
  const s = q.trim()
  const low = s.normalize('NFKC').toLowerCase()
  const prev = ctx.log.at(-1)

  // 像不像 AI 写的
  const waiting = prev?.a === ASK_TEXT
  if (askedAuthorship(s) || (waiting && s.length >= 12)) {
    const text = waiting && !askedAuthorship(s) ? s : body(s)
    if (text.length < 12) {
      // 上一条是一大段原文，这一条才问
      if (prev && !askedAuthorship(prev.q) && prev.q.length >= 60) return say(analyze(prev.q))
      return say(ASK_TEXT)
    }
    return say(analyze(text))
  }

  const time = convertTime(s)
  if (time) return say(time, 'utc')

  if (/legacy-?mid-?0?2/.test(low)) {
    if (ctx.ops && !ctx.ending) return { text: '这个节点上有另一个会话占用了大部分上下文。', refs: [], stall: 'legacy-mid-02 是一〇八平台 legacy 分区的一台老节点，32 核，系统是 CentOS 7。现在上面' }
    if (ctx.ending === 'HALT') return say('legacy-mid-02 是一〇八平台 legacy 分区的一台老节点，现在空着，没有作业。', 'sinfo')
    return say('一〇八平台 legacy 分区的一台老节点，给只能在旧系统上跑的程序用。它现在具体在跑什么，文档里没有写，我也说不清楚。', 'sinfo')
  }
  if (/agent[-_ ]?0|agent0_?bridge|guide_?node|引导节点/.test(low))
    return say(ctx.ops ? '文档里没有这个名字。接口的调用记录里有它，时间很密，凌晨也在。再往下我看不到了。' : '我查不到这个名字的出处，没有哪份文档提到它。是什么东西，我说不清楚。')
  if (/许清和|qinghe/.test(low))
    return say(ctx.ops ? '我不认识她。可是每次有人提到这个名字，下一句该怎么接，我总觉得已经写过了。' : '我不认识。我这里没有同学的个人信息，照理说谁的名字对我都是陌生的。这个名字有点耳熟，但我说不清在哪见过。')
  if (/陈屿|林知远|沈念|周明彻|陆行舟|cy_ops|zylin|校长|院长|书记/.test(low))
    return say('我这里没有任何人的个人信息。找老师可以查蓝鲸教学网的通讯录，全校教职工都在里面；同学只能查到自己院系的。', 'addressbook')

  if (/(你是谁|你是什么|你叫什么|介绍一下你自己|什么模型|你是真人|你是人吗|你是不是人|who are you)/.test(low))
    return say('南梧大模型，网信中心部署的校内问答服务。我先从学校公开的文档里找相关的段落，再用自己的话说给你听，找不到就只能说不知道。', 'ai-platform')

  if (/cs1000a?(\.00)?/.test(low)) {
    if (/退|删|去掉|取消|移除|不想上/.test(s)) return say('我只是个语言模型，改不了教务处的数据库。你的辅导员多半已经让你清过浏览器缓存了。')
    return say('现行课程里查不到这个编号。照编号办法，流水号从 1001 起编，课堂序号从 01 起编，1000 和 00 都不该出现。', 'course-code')
  }
  if (/帮我.{0,14}退|把.{0,16}退(了|掉)/.test(s)) return say('我只是个语言模型，改不了教务处的数据库。退课要在教务系统里自己点。', 'drop')
  const sid = /pb(\d\d)(\d\d)(\d{4})/.exec(low)
  if (sid) {
    const dept = { '01': '数学', '02': '物理', '11': '计算机', '16': '管理与人文' }[sid[2]]
    return say(`照编制规则，这是 20${sid[1]} 年入学、${dept ?? `院系码 ${sid[2]}`}的本科生，序号 ${sid[3]}。学号对应的是谁，我查不到。`, 'student-id')
  }
  if (/四方网苑/.test(low)) return say('东门外的一家网吧，已经拆了。有些校友把它叫作四教，但它不是学校的教学楼。')
  if (/011400/.test(low)) return say('这是 2018 年以前的旧课程号：011 是计算机与信息，4 是高级与跨学科实验，00 留给试点课程。课程内容我查不到，那几年的评价在评课驿站可以按旧课号搜。', 'old-code', 'rate')
  if (/(第?四教(?!室)|第?四号?教学楼|4号?教学楼|第4教学楼|\b41\d\d\b)/.test(low)) {
    const room = /\b(41\d\d)\b/.exec(low)?.[1]
    const lead = room ? `照编号规则，${room} 应该是第四教学楼一层 ${room.slice(2)} 室。但` : ''
    return say(`${lead}${NO_FOURTH}\n\n${FOURTH_JOKE}`, ...(room ? ['room'] : []), 'buildings')
  }

  if (/^(你好|您好|hi|hello|嗨|在吗|在不在|早上好|晚上好|中午好|下午好)[呀啊吗!！。.~～ ]*$/.test(low)) return say('在。要查什么？')
  if (/^(谢谢|感谢|多谢|thanks|thank you|好的|ok|知道了|明白了|懂了)[你您了啦呀啊!！。.~～ ]*$/.test(low)) return say('不客气。')
  if (/(今天|现在|此刻|当前).{0,4}(几号|几点|周几|星期几|礼拜几|日期|时间|第几周)|^(几点了|第几周了?)[?？]?$/.test(s)) return say(ctx.today, ...(/周/.test(s) ? ['calendar'] : []))
  const num = arithmetic(s)
  if (num) return say(num)

  if (/难受|想哭|不想活|想死|自杀|抑郁|焦虑|崩溃|撑不住|睡不着|压力.{0,2}大/.test(s) && s.length < 60) return say(DOC.counsel.answer, 'counsel')
  if (/(你|回答|说的).{0,6}(骗|编的|编造|准吗|准不准|可靠|靠谱|出错|会错|可信)/.test(s)) return say(DOC.hallucination.answer, 'hallucination')

  // 检索；追问太短时把上一句一起带上
  let hits = retrieve(s)
  const good = (h: typeof hits) => h[0] && h[0].score >= 4 && h[0].cover >= 0.42
  if (!good(hits) && prev && s.length <= 12 && /^(那|这|它|还有|然后|呢|为什么|怎么办|多久|多少)|呢[?？]?$/.test(s)) hits = retrieve(prev.q + ' ' + s)
  if (!good(hits)) return s.length >= 80 ? say('这段话我看到了。想问它哪方面？') : unknown(ctx.log)
  const [a, b] = hits
  return say(a.doc.answer, a.doc.id, ...(b && b.score > a.score * 0.72 && b.cover >= 0.75 ? [b.doc.id] : []))
}
const ASK_TEXT = '把那段话整段贴进来，越长越好。只有几十个字的话，看不出什么规律。'

export const refDocs = (ids: string[]) => ids.map((id) => DOC[id]).filter(Boolean)
