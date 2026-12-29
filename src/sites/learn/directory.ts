import { PLAYER } from '@/kernel/facts'
import { EXTRA } from '@/sites/jw/staff'

export interface Staff { name: string; unit: string; mail: string; post?: string }
export interface Student { name: string; id: string; mail: string }

const STAFF_TEXT = `
数学科学学院
学院办公室 sxy
罗建平 jpluo
顾怀谨 hjgu
汪丽华 lhwang
潘一鸣 ympan
杜志谦 zqdu
苗春雷 clmiao
郭峻 jguo
阮文静 wjruan
曾令仪 lyzeng
季鹏飞 pfji
物理学院
学院办公室 wlxy
秦越 yqin
唐志强 zqtang
严立新 lxyan
葛春和 chge
聂振东 zdnie
姚静 jyao
龚海燕 hygong
裴少峰 sfpei
白杨 ybai
计算机学院
学院办公室 jsjxy
贺维 whe
安知夏 zxan
魏承中 czwei
卢晓燕 xylu
宋砚 ysong
陶可 ktao
闻波 bwen
彭涛 tpeng
邵明 mshao
冯琪 qfeng
石沛 pshi
樊立群 lqfan
尹凡 fyin
方晓岚 xlfang
钱玉琴 yqqian
化学与材料学院
学院办公室 hcxy
俞国栋 gdyu
黎敏 mli
尤佳 jyou
焦永年 ynjiao
生命科学学院
学院办公室 smxy
夏雨生 ysxia
柳青 qliu
管晓彤 xtguan
工程学院
学院办公室 gcxy
岳中天 ztyue
宓秋云 qymi
蒲志勇 zypu
滕欣 xteng
地球与空间学院
学院办公室 dkxy
庾清源 qyyu
甄淑兰 slzhen
骆安 aluo
信息学院
学院办公室 xxxy
岑远志 yzcen
计红梅 hmji
麦秀英 xymai
宗昊 hzong
网络空间安全学院
学院办公室 wakyxy
关若海 rhguan
冼秋月 qyxian
褚子谦 zqchu
管理与人文学院
学院办公室 grxy
邹莉 lzou
戴永强 yqdai
常俊 jchang
包文娟 wjbao
申屠兰 lshentu
苏明哲 mzsu
温如海 rhwen
乔珊 sqiao
段宏 hduan
马克思主义学院
学院办公室 mkszy
胡秀兰 xlhu
曹国庆 gqcao
廖志远 zyliao
外语教学中心
办公室 wyzx
冯婧 jfeng
Daniel Hart dhart
倪雪 xni
体育教学部
办公室 tyb
仇大勇 dyqiu
武建军 jjwu
康丽 lkang
党政办公室
值班 dzb
郗明远 myxi
祁素 suqi
党委宣传部
办公室 xcb
竺青岚 qlzhu
教务处
金秋实 qsjin
邢玉洁 yjxing
万芳 fwan
教务系统值班 jw_help
现代教育技术中心
柯俊杰 jjke
赖诗雨 sylai
网络信息中心
沙志明 zmsha
路远 ylu
任晓东 xdren
网络报修 noc
图书馆
总服务台 lib
庄敏 mzhuang
费慧 hfei
耿树声 shsgeng
总务基建处
傅长林 clfu
滕小军 xjteng
后勤报修 baoxiu
能源管理科 energy
保卫处
雷刚 glei
校园巡逻值班 bwc_zb
学生工作处
办公室 xsc
施雯 wshi
祁连山 lsqi
蒲若兰 xinli
校医院
办公室 xyy
柏青 qbai
档案馆
查阅室 dag
房学勤 xqfang
`

/** 职务。没有写的是任课教师或普通职员 */
const POSTS: Record<string, string> = {
  jpluo: '院长', lyzeng: '教学副院长', wjruan: '教学秘书', pfji: '2026 级辅导员',
  zqtang: '院长', lxyan: '教学副院长', hygong: '教学秘书', ybai: '2026 级辅导员',
  gdyu: '院长', mli: '教学副院长', jyou: '教学秘书', ynjiao: '2026 级辅导员',
  ysxia: '院长', xtguan: '教学秘书', qliu: '2026 级辅导员',
  ztyue: '院长', qymi: '教学副院长', zypu: '教学秘书', xteng: '2026 级辅导员',
  qyyu: '院长', slzhen: '教学秘书', aluo: '2026 级辅导员',
  yzcen: '院长', hmji: '教学副院长', xymai: '教学秘书', hzong: '2026 级辅导员',
  whe: '院长', zxan: '教学副院长', yqqian: '教学秘书', xlfang: '2026 级辅导员', fyin: '2025 级辅导员',
  rhguan: '院长', qyxian: '教学秘书', zqchu: '2026 级辅导员',
  yqdai: '院长', rhwen: '教学副院长', sqiao: '教学秘书', hduan: '2026 级辅导员',
  xlhu: '院长', zyliao: '教学秘书', jjwu: '主任', xni: '主任',
  myxi: '主任', qlzhu: '部长', suqi: '信访与信息公开', qsjin: '处长', yjxing: '选课管理科', fwan: '考务科',
  jjke: '主任', sylai: '教学平台', zmsha: '主任', ylu: '网络运行部', xdren: '平台运行部',
  xinli: '心理健康教育中心', dyqiu: '体育（一）课程组', lkang: '体育（一）课程组', jfeng: '大学英语（一）课程组', dhart: '写作辅导室',
  shsgeng: '馆长', mzhuang: '流通部', hfei: '典藏部', clfu: '处长', xjteng: '维修管理',
  glei: '处长', lsqi: '处长', wshi: '资助管理', qbai: '院长', xqfang: '馆长',
}

export const STAFF: Staff[] = (() => {
  const units = new Set(['数学科学学院', '物理学院', '计算机学院', '化学与材料学院', '生命科学学院', '工程学院', '地球与空间学院', '信息学院', '网络空间安全学院', '管理与人文学院', '马克思主义学院', '外语教学中心', '体育教学部', '党政办公室', '党委宣传部', '教务处', '现代教育技术中心', '网络信息中心', '图书馆', '总务基建处', '保卫处', '学生工作处', '校医院', '档案馆'])
  let unit = ''
  const out: Staff[] = []
  for (const line of STAFF_TEXT.trim().split('\n')) {
    if (units.has(line)) unit = line
    else {
      const at = line.lastIndexOf(' ')
      const user = line.slice(at + 1)
      out.push({ name: line.slice(0, at), unit, mail: user + '@nwst.edu.cn', ...(POSTS[user] ? { post: POSTS[user] } : {}) })
    }
  }
  // 同一单位的排在一起
  for (const x of EXTRA) if (!out.some((s) => s.mail === x.mail)) out.splice(out.findLastIndex((s) => s.unit === x.unit) + 1, 0, { name: x.name, unit: x.unit, mail: x.mail })
  return out
})()

// 学生可以自己选择是否公开邮箱，冒号后面是公开了的前缀
const NAMES = `
艾可 安子昂 毕思源:bisy 蔡雨桐 蔡卓然 曹一凡 岑乐 常思远 车以安:yian_che 陈柏霖 陈嘉树:jiashu.chen 陈可心 陈墨 陈思齐 陈昱辰 陈泽宇 陈芷晴 程越 褚天佑 崔嘉怡
戴明轩 邓皓天 邓雨菲:feifei_deng 丁沐阳 丁宇航 董书涵 窦文博 杜佳宁 段逸飞 樊星 范思睿 方景明 方梓萱 冯天宇 冯可儿 傅云舒 甘霖:rain_after_drought 高梓涵 高远 葛思成
耿乐天 龚俊熙 顾一诺 关山月 管子健 郭浩宇 郭静怡 郭子谦 韩东霖 韩雪 郝佳音 何承泽 何思雨 何宇轩 贺新 洪嘉铭 侯子墨 胡嘉懿 胡俊杰 胡玥
华子墨:zimo_h 黄德文 黄海宁 黄诗琪 黄奕辰 黄宇 霍然 纪元:epoch0 季晨曦 贾明远 江一帆 姜涵 姜宇晨 蒋文轩 蒋欣怡 焦阳 金子睿 靳天成 康思哲 柯南星
孔令宇 赖俊彦 蓝天 雷雨泽 黎昕 李昂 李博文:bowenli_26 李承恩 李佳蔚 李俊驰 李明哲 李若曦 李天一 李欣然 李星河:galaxy_li 李宇飞 李子木 梁家豪 梁雨薇 廖子轩
林海潮 林可欣 林书豪:notthatjeremy 林逸 凌志 刘畅 刘浩然 刘佳琪 刘明阳 刘思彤 刘洋 刘一鸣 刘宇恒 刘子涵 柳依依 龙腾 娄晓宇 卢思远 卢俊 鲁子谦
罗浩 罗佳怡 吕文涛 马骏 马思远 毛雨晨 孟繁星 孟子轩 苗圃 莫言之 倪嘉伟 聂宇 牛犇:three_cows 欧阳雪 潘子豪 庞博 裴佳 彭宇翔 彭诗涵 戚家宁
齐修远 钱多多 钱思源 乔木 秦朗 邱泽 曲文静 饶舜 任佳乐 阮航 沙心怡 单宇 邵子昂 沈家豪 沈一凡 施文杰 石磊 史嘉欣 司徒亮 宋雨轩
宋子杰 苏婉 苏子航 孙嘉豪 孙悦 孙哲 谭可欣:tankexin 谭子俊 汤圆:tangyuan_no_sesame 唐睿 唐诗韵 陶宇 田甜 田梓豪 童乐 涂俊 万里 汪洋 王晨曦 王浩 王嘉怡 王俊凯:not_that_wjk
王梦瑶 王诗雨 王思源 王雪晴 王一博 王宇 王子轩 韦东 魏来 魏子涵 温馨 文轩 翁一鸣 吴冰 吴迪:wudi_is_my_name 吴俊杰 吴雨桐 吴子昂 武思雨 夏天 向前 肖雨 谢天 谢文博 辛然
熊子豪 徐佳慧 徐明 徐子墨 许诺 薛定 严思齐 杨帆 杨柳 杨思远 杨子涵 姚远 叶知秋 易安 尹航 应天 于洋 余晖 俞子轩 袁梦 岳峰 曾子墨 詹宇 张弛
张航 张佳怡 张明 张睿 张思琪 张天宇 张文博 张雨欣 张子轩 章程 赵嘉宁 赵一鸣 赵子龙:changshan_zhao 郑好 郑宇轩 钟灵 周舟 朱明 祝嘉豪:zhujiahao 卓越 邹凯
`.trim().split(/\s+/)

export const STUDENTS: Student[] = (() => {
  const me = Number(PLAYER.id.slice(-4))
  const list = NAMES.map((s) => s.split(':'))
  // 学号按录取次序，不按姓名
  const n = list.length
  const shuffled = list.map((x, i) => [x, (i * 83 + 41) % n] as const).sort((a, b) => a[1] - b[1]).map(([x]) => x)
  shuffled.splice(me - 1, 0, [PLAYER.name])
  return shuffled.map(([name, mail], i) => ({ name, id: PLAYER.id.slice(0, 6) + String(i + 1).padStart(4, '0'), mail: mail ? mail + '@mail.nwst.edu.cn' : '' }))
})()
