/** “像不像 AI 写的”：只报告能数出来的东西，不给百分比，也不下结论 */
const ASK = /(像不像|是不是|是|像|算不算|看看).{0,8}(ai|人工智能|大模型|机器人?|gpt|chatgpt|模型)\s*(写|生成|回|发|编|说)|(ai|机器|模型|gpt)\s*(写|生成)的(吗|么|嘛|吧|\?|？)|(ai|机器)味/i
export const askedAuthorship = (s: string) => ASK.test(s)

/** 去掉提问的那一句，剩下的就是要看的文字 */
export function body(s: string): string {
  const quoted = [...s.matchAll(/[“「『"]([^”」』"]{6,})[”」』"]/g)].map((m) => m[1])
  if (quoted.length && quoted.join('').length > s.length * 0.4) return quoted.join('\n')
  const parts = s.split(/(?<=[。！？!?\n：:])/)
  const rest = parts.filter((p) => !ASK.test(p) && !/^\s*(帮我|请|麻烦|你)?.{0,6}(看看|看一下|分析).{0,10}[：:。？?]?\s*$/.test(p)).join('').trim()
  return rest.replace(/^[：:，,\s]+/, '')
}

const LINK = ['首先', '其次', '再次', '最后', '此外', '另外', '同时', '然而', '因此', '所以', '总之', '综上', '总的来说', '不仅', '而且', '一方面', '另一方面', '与此同时', '值得注意的是', '换句话说', '也就是说', '其实']
const SOFT = /[呀呢啦哦哈嘛噢~～]|哈哈|嘻嘻/g
const DETAIL = [
  /\d+\s*[:：]\s*\d{2}/g,
  /(?:\d+|[一二两三四五六七八九十半]+)\s*(?:点半?|个?小时|分钟|块钱|楼|遍|趟|天)/g,
  /(?:昨天|前天|今早|昨晚|上周[一二三四五六日天]?|周[一二三四五六日])/g,
  /[一二三五]教|东图|西图|\d+\s*号楼|[东西中]区(?:食堂|公寓|操场)?|食堂[一二三]楼|操场/g,
  /\d+(?:\.\d+)?\s*(?:块|元|页|米|公里|斤|题|次|个人|kW|度)/g,
  /《[^》]+》/g,
]

export function analyze(text: string): string {
  const sentences = text.split(/[。！？!?；;…\n]+/).map((x) => x.replace(/[\s，,、：:“”"'（）()]/g, '')).filter((x) => x.length > 1)
  const chars = sentences.join('').length
  const n = sentences.length
  if (!n) return '这里面没有成句的话，看不出什么。'
  const lens = sentences.map((x) => x.length)
  const mean = lens.reduce((a, b) => a + b, 0) / n
  const variance = lens.reduce((a, b) => a + (b - mean) ** 2, 0) / n
  const out: string[] = []

  if (n >= 3) {
    const cv = Math.sqrt(variance) / mean
    out.push(
      `句长：一共 ${n} 句，平均 ${mean.toFixed(0)} 个字，最短 ${Math.min(...lens)}，最长 ${Math.max(...lens)}，方差 ${variance.toFixed(1)}。` +
        (cv < 0.3 ? '每句长短差不多。人随手打字往往一句长一句短，这么齐的不多见。' : cv < 0.55 ? '有长有短，起伏不算大。' : '长短差得很开，像是边想边打的。'),
    )
  } else out.push(`句长：只有 ${n} 句，${chars} 个字，算方差没有意义。`)

  const links = LINK.filter((w) => text.includes(w))
  const linkCount = links.reduce((s, w) => s + text.split(w).length - 1, 0)
  out.push(
    links.length === 0
      ? '连接词：一个也没用，句子之间靠意思接着。'
      : `连接词：用了${links.slice(0, 5).map((w) => `“${w}”`).join('')}，共 ${linkCount} 处。` + (linkCount >= Math.max(3, n / 2) ? '密度偏高，像照着提纲一条条往下写。' : '不算多。'),
  )

  const details = [...new Set(DETAIL.flatMap((r) => text.match(r) ?? []))]
  const soft = text.match(SOFT)?.length ?? 0
  const me = /我/.test(text)
  out.push(
    '具体经历：' +
      (details.length
        ? `提到了${details.slice(0, 4).map((x) => `“${x.trim()}”`).join('')}，这些是可以拿去核对的。`
        : `没有时间、地点、数量这类能核对的东西。${me ? '虽然用了“我”，但换成谁来说都成立。' : ''}`) +
      (soft >= 2 && soft >= n / 2 ? `语气词倒是不少，有 ${soft} 处，读起来亲切，不过亲切和具体是两回事。` : ''),
  )

  out.push(
    (chars < 60 ? '样本太短，上面几条都只能参考。' : '') +
      '这些只说明文字是怎么写的，说明不了是谁写的。有人天生这么说话，模型也可以被要求不这么说话。真想弄清楚，挑一个只有当事人答得上来的细节去问，或者请对方拿出原件。',
  )
  return out.join('\n\n')
}
