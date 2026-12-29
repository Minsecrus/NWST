import { MINGCHE, PLAYER, QINGHE, SHENNIAN } from '@/kernel/facts'
import { STUDENTS } from '@/sites/learn/directory'

export interface Member { card: string }

const SUR = '王李张刘陈杨黄赵吴周徐孙马朱胡郭何高林罗郑梁谢宋唐许韩冯邓曹彭曾萧田董潘袁蔡蒋余于杜叶程魏苏吕丁任卢姚沈钟姜崔谭陆范汪廖石金韦贾夏付方邹熊白孟秦邱侯江尹薛闫雷龙史陶贺毛郝顾龚邵万覃武钱戴严莫孔向常汤'
const GIV = ['子涵', '宇轩', '嘉怡', '思远', '一凡', '雨桐', '浩然', '欣然', '梓萱', '文博', '佳琪', '俊杰', '若溪', '天宇', '晓彤', '明哲', '诗涵', '泽宇', '静怡', '睿', '航', '悦', '一诺', '昊', '楠', '子墨', '思琪', '宇航', '可欣', '博文', '婧', '志远', '雪', '逸飞', '佳宁', '皓轩', '语嫣', '鹏飞', '梦瑶', '晨曦', '翔', '琳', '知行', '书瑶', '国栋', '霖', '安然', '奕辰', '曼', '启明', '清', '乐', '望舒', '承志', '珂', '亦凡', '敏', '星河', '辰', '立']
const RNG = (seed: number) => () => {
  seed = (seed * 1103515245 + 12345) % 2147483648
  return seed / 2147483648
}

const taken = new Set<string>([PLAYER.id, MINGCHE.id, SHENNIAN.id])
const r = RNG(2026)
const names = new Set<string>()
const name = () => {
  for (;;) {
    const n = SUR[Math.floor(r() * SUR.length)] + GIV[Math.floor(r() * GIV.length)]
    if (!names.has(n)) return names.add(n), n
  }
}
const list: Member[] = []
// 管院 2026 级一共 38 人，全在群里；其余院系只进了一部分
for (let i = 1; i <= 38; i++) list.push({ card: `${name()}-PB2616${String(i).padStart(4, '0')}` })
for (const [dept, max, n] of [['01', 156, 52], ['02', 241, 60]] as const) {
  for (let i = 0; i < n; ) {
    const id = `PB26${dept}${String(1 + Math.floor(r() * max)).padStart(4, '0')}`
    if (taken.has(id)) continue
    taken.add(id)
    list.push({ card: `${name()}-${id}` })
    i++
  }
}
// 计院的名字与蓝鲸通讯录一致
for (const s of STUDENTS) if (s.id !== PLAYER.id && r() < 0.3) list.push({ card: `${s.name}-${s.id}` })
// 群里常说话的几位一定在
for (const [n, dept, no] of [['郭宇航', '02', '0087'], ['钟琳', '02', '0143'], ['韦立', '01', '0046'], ['林可欣', '11', '']] as const) {
  if (list.some((m) => m.card.startsWith(n + '-'))) continue
  list.push({ card: `${n}-${STUDENTS.find((s) => s.name === n)?.id ?? `PB26${dept}${no}`}` })
}
list.push(
  { card: `${PLAYER.name}-${PLAYER.id}` },
  { card: `${MINGCHE.name}-${MINGCHE.id}` },
  { card: `${SHENNIAN.name}-${SHENNIAN.id}` },
  { card: '许清和-2616（转专业待编）' },
  { card: '方老师-计院辅导员' },
)
const sorted = list.sort((a, b) => a.card.localeCompare(b.card, 'zh'))
/** 她的账号注销以后，名单里也就没有她了 */
export const squareMembers = (gone: boolean) => (gone ? sorted.filter((m) => !m.card.startsWith(QINGHE.name)) : sorted)
