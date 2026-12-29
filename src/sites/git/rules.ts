import { MIRRORS } from '@/sites/mirrors/data'

/** 一个文件在这次请求里前后各是什么样 */
export interface Change {
  path: string
  before: string | null
  after: string | null
  plus: string[]
  minus: string[]
}
/** 仓库里还开着的一件事，改对了就合，并把议题关掉 */
export interface Ask {
  /** 对应议题的标题 */
  title: string
  path: string
  /** 改到位返回 true，差一点就说差在哪，没碰这件事返回 false */
  done(after: string, before: string): true | false | string
  thanks: string
}
export interface Topic {
  hit: RegExp
  text: string
  /** 说完就关掉 */
  end?: boolean
}
/** 一个人平时怎么说话 */
interface Person {
  /** 看到之后多久回，分钟 */
  wait: [number, number]
  typo: string
  doc: string
  code: string
  why: string
  big: string
  junk: string
  vague: string
  full: string
  bye: string
}
export interface Voice extends Person {
  by: string
  topics: Topic[]
  asks: Ask[]
  /** 这个仓库自己的规矩，不合就说一句 */
  check?(c: Change): string | null
  /** 没有人维护了：不合，也说清楚为什么 */
  asleep?: string
}

const WHO: Record<string, Person> = {
  shiyu: {
    wait: [35, 150],
    typo: '对，是写错了。谢谢，合了。',
    doc: '看过了，说得清楚，合了。',
    code: '本地跑了一遍没问题，合了。',
    why: '改动看到了，能不能在下面补一句为什么要改？以后翻历史的人只看得到这里。',
    big: '一次改得有点多，我不敢一口气合。拆成几个小的吧，一个请求只做一件事，哪个先提好我先看哪个。',
    junk: '这个看着像是在试按钮。没关系，我先关掉。想随便试，在自己名下新建一个仓库，怎么弄都行。',
    vague: '先帮你记着。能不能补三样：你在哪、敲了什么、它原样回了什么？有了这三样我能省一半时间。',
    full: '收到，写得很清楚。我今晚看，有结果在这里说。',
    bye: '好，那我关了。有问题再开。',
  },
  zhuangx: {
    wait: [30, 120],
    typo: '确实。合了。',
    doc: '核对过，数字对得上。合了。',
    code: '在 staging 上跑了 3 轮，正常。合了。',
    why: '缺说明。补一句改动的原因，有数据的话带上数据。',
    big: '改动超过 150 行，拆开。每个请求控制在一件事。',
    junk: '没有实际内容，关掉了。',
    vague: '信息不够。请补：目录名、时间（精确到分钟）、客户端、完整报错。',
    full: '收到。我查一下那个时间点的日志。',
    bye: '好，关掉。',
  },
  biran: {
    wait: [40, 180],
    typo: '哎真的写错了，讲了这么多年没有人发现！合了，谢谢',
    doc: '这么写新同学更容易看懂，合了',
    code: '我在讲台那台机器上试了一遍，可以，合了',
    why: '想问一下为什么要改这里？讲课的时候有人会问我，我得答得上来',
    big: '一下改这么多，我得对着讲稿一页一页看……能不能先提最重要的那一处？',
    junk: '是在试怎么提请求吗？会提了就好，这个我先关了',
    vague: '能再说具体一点吗？第几周、哪一段、你看到的和你以为的分别是什么',
    full: '记下了，这周备课的时候一起看',
    bye: '好的，关啦',
  },
  shaym: {
    wait: [30, 160],
    typo: '是错了，谢谢。合了。',
    doc: '合了。比原来的清楚。',
    code: '用上周的三份作业跑过，结果和原来一致。合了。',
    why: '这份模板三百多人在用，改之前得知道为什么。补一句原因。',
    big: '改动太大，模板最怕的就是和别人手里的不一样。拆小，先提必须改的。',
    junk: '没看出改了什么，先关了。',
    vague: '代码、输入、它的输出，三样贴全了再问。',
    full: '看到了，晚上给你答复。',
    bye: '关了。',
  },
  yizhou: {
    wait: [50, 260],
    typo: '对对对。合了，谢谢',
    doc: '合了合了，谢谢帮忙',
    code: '合了',
    why: '这里为什么要改？我手机上看不全，麻烦写一句',
    big: '太长了手机上翻不完……分几次提行吗',
    junk: '？是不是点错了，我先关掉',
    vague: '哪一年哪一题？写一下，我对着纸看',
    full: '记下了，等我回去对一遍草稿纸',
    bye: '好嘞',
  },
  siying: {
    wait: [40, 200],
    typo: '啊这个错在这里两年了……谢谢，合了',
    doc: '好，合了。我自己下次交报告也用得上',
    code: '在 TeX Live 2026 上编过了，没有新的警告。合了',
    why: '说一下为什么？每个老师要求不一样，我得知道是哪位老师说的',
    big: '改得太多了，用的人升级的时候会对不上。先挑一处提？',
    junk: '好像没有改东西，先关了',
    vague: '编译的报错贴一下，从第一个感叹号开始往下贴十行就够',
    full: '收到，我周末试一下',
    bye: '好的，关了',
  },
  zhangke7: {
    wait: [30, 180],
    typo: '合了，谢谢',
    doc: '合了',
    code: '拿我自己的课表跑了一遍，导进手机正常。合了',
    why: '这行是干什么的？写一句，不然下学期我自己都看不懂',
    big: '有点大，先提能单独用的那部分',
    junk: '没改到东西？关了',
    vague: '把你的 csv 贴上来（课程名可以改掉），我照着跑一遍',
    full: '好，忙完这阵看',
    bye: 'ok',
  },
  luoqi: {
    wait: [60, 240],
    typo: '……高中写的，居然现在才有人发现。合了',
    doc: '补得好，合了',
    code: '交了三道模板题都过了，合了',
    why: '为什么？给个能卡掉原来写法的数据',
    big: '我已经退役了，看不动这么长的。拆开吧',
    junk: '？关了',
    vague: '哪个文件哪一行，配一组小数据',
    full: '拿纸推一下，晚点回',
    bye: '好',
  },
  xuanyi: {
    wait: [80, 300],
    typo: '好耶，合了',
    doc: '说明比我写的像样多了，合了',
    code: '玩了两局，没有崩。合了！',
    why: '这改动是为了什么呀，写一句～',
    big: '好多……我一晚上看不完，先拆一个最小的？',
    junk: '好像是空的，先关了',
    vague: '怎么弄出来的？把棋盘贴一下',
    full: '记下了！晚上写作业写烦了就来修',
    bye: '好～',
  },
  jianghe: {
    wait: [20, 110],
    typo: '对，谢谢，合了',
    doc: '合了',
    code: '抽了二十次，没有问题，合了',
    why: '为什么要改这个？',
    big: '一次加太多了，你真的都吃过？一样一样来',
    junk: '没看到菜。关了',
    vague: '说清楚是哪个食堂几楼',
    full: '知道了，下次去看看',
    bye: '好',
  },
  weiyh: {
    wait: [60, 240],
    typo: '对，合了。',
    doc: '合了，谢谢。',
    code: '拿弹簧和光电效应两组数据跑过，结果和原来一致。合了。',
    why: '麻烦写一下原因，最好带一组能看出区别的数据。',
    big: '我在开会，长的看不了。先提最必要的一处。',
    junk: '没有实际改动，关了。',
    vague: '数据文件贴几行，还有完整的报错。',
    full: '收到，回来看。',
    bye: '好。',
  },
  huazimo: {
    wait: [15, 90],
    typo: '对！合了',
    doc: '好，合了，周四上课可以直接翻这页',
    code: '合了',
    why: '这里为什么呀？写上理由，期末复习的时候我们都会忘',
    big: '太多啦，一次一个知识点吧',
    junk: '好像没写东西？先关了',
    vague: '哪一页？贴一下你觉得不对的那句',
    full: '我翻一下书再回你',
    bye: '好～',
  },
  fengyl: {
    wait: [30, 160],
    typo: '合了，谢谢。',
    doc: '合了。',
    code: '重新编译过，版面没有跑。合了。',
    why: '说一下理由？版面这种事每个人口味不一样，我得有个依据。',
    big: '太多了，我怕已经在用的人版面全变。拆开提。',
    junk: '空的，关了。',
    vague: '贴一下最小的例子，能单独编译的那种。',
    full: '好，我写完这周作业看。',
    bye: '好。',
  },
  nieyu: {
    wait: [90, 400],
    typo: '合了。',
    doc: '合了，明年的人会感谢你。',
    code: '用我自己的论文编了一遍，页数没变。合了。',
    why: '是教务的要求还是个人偏好？是要求的话贴一下通知原文。',
    big: '这么多改动要对着通知一条一条核，拆开提。',
    junk: '没有内容，关了。',
    vague: '学院、年份、教务通知里的原话，三样都写上。',
    full: '收到。我现在上班，晚上看。',
    bye: '关了。',
  },
  momo_: {
    wait: [90, 420],
    typo: '谢谢！合啦～',
    doc: '合啦，写得比我好',
    code: '在我自己的机器上跑了两遍，没事！合了，谢谢你',
    why: '方便说一下为什么吗？我现在不太记得当时怎么想的了……',
    big: '下班以后看这么长的有点困～可以分几次吗',
    junk: '好像没有改到东西～先关啦',
    vague: '是什么系统、跑了几遍？贴一下输出～',
    full: '看到啦，周末有空就弄',
    bye: '好～',
  },
}

const word = (s: string) => new RegExp(s, 'i')
/** 每节正文，按中文题号切 */
const section = (text: string, from: string, to: string) => text.split(from)[1]?.split(to)[0] ?? ''

const NAMES = new Set(MIRRORS.map((m) => m.name))
const NIC: Topic = { hit: /校园网|wifi|无线|宿舍.{0,4}(网|断)|认证页|上不了网/i, text: '校园网和 WiFi 归网信中心管，我们没有权限动。在[网信中心](nic.nwst.edu.cn)报修，写清楼号、房号、网口编号，比在这里等快。', end: true }

const VOICES: Record<string, Omit<Voice, keyof Person> & Partial<Person>> = {
  'nwlug/wiki': {
    by: 'shiyu',
    topics: [
      { hit: /错别?字|写错|笔误|过时|不对|过期/, text: '谢谢指出来。改一下应该就一两句，你愿意的话在那篇底下点“修改”直接提，不愿意也没关系，我今晚改。' },
      { hit: /能不能(加|写)|想要一篇|缺.{0,6}(篇|内容)|没有写|建议(加|写)/, text: '可以有。先写个三五行的草稿提上来，不完整没关系，合进来以后别人会接着补。' },
    ],
    asks: [
      {
        title: 'mirrors: 没有写 uv', path: 'mirrors.md',
        done(after) {
          if (!/\buv\b/.test(after)) return false
          const tail = after.slice(after.search(/\buv\b/))
          if (!/mirrors\.lug\.nwst\.edu\.cn\/pypi\/web\/simple/.test(tail)) return 'uv 的部分有了，但是没写地址。照镜像站 pypi 那页的来，`https://mirrors.lug.nwst.edu.cn/pypi/web/simple`，补上就能合。'
          return true
        },
        thanks: '在一台新机器上照着做了一遍，能用。合了，一条挂了半年的事终于了了。',
      },
    ],
    check(c) {
      if (c.path === 'order.txt') return null
      if (c.after === null) return c.path.endsWith('.md') ? `删掉 ${c.path} 是为什么？主页上有别处链接过来，删了会变成 404。` : null
      if (/^[\w-]+\.md$/.test(c.path) && c.path !== 'README.md' && !/^# \S/.test(c.after)) return `${c.path} 的第一行要是“# 标题”，主页靠它取标题。现在第一行不是，合进去页面会没有标题。`
      if (/\//.test(c.path)) return '主页只读仓库根目录下的文件，放进文件夹里不会显示。挪到外面来吧。'
      return null
    },
  },
  'nwlug/services': {
    by: 'shiyu',
    topics: [
      { hit: /(加|同步|增加|新增).{0,12}(源|镜像)|没有.{0,10}(源|镜像)/, text: '@zhuangx\n\n加源先写清三件事：上游地址，有多大，除了你还有谁用。' },
      { hit: /镜像站|mirrors|apt|pypi|pip |同步/i, text: '@zhuangx 镜像站的。\n\n先看一眼[同步状态](mirrors.lug.nwst.edu.cn/status)，那个目录上次成功是什么时候，把时间贴上来。' },
      { hit: /(删|去掉).{0,8}(仓库|历史)|误推|推错/, text: '自己的仓库在“设置”最下面就能删。只想去掉历史里的某个文件，要改写历史，哈希全会变，把仓库名和路径写在这里，我来弄。\n\n如果里面有密码，先去改密码。' },
      { hit: /二维码|正则|绩点|json|编码转换/i, text: '工具箱里已经上线了，[去看看](tools.lug.nwst.edu.cn)。算得不对的话把输入贴上来。' },
      { hit: /freeshell|终端|tmux|登录不了|登不上/i, text: 'Freeshell 用统一认证登录，没有单独的密码。终端没反应先按 Ctrl+Q，再按 Ctrl+C。都不行就刷新页面，家目录里的东西不会丢。\n\n还是不行，把最后敲的那条命令贴上来。' },
      { hit: /10\.4\.|vlan-?404/i, text: '10.4 段不是我们的，也不要碰，这是一届一届传下来的规矩。网信中心的子网表里写着它归谁。', end: true },
      { hit: /502|504|打不开|很慢|超时/, text: '刚看了监控，这边是好的。大概几点几分、打开的哪个地址？写一下，我对日志。' },
      { hit: /会员|小聚|活动室|螺丝刀/, text: '@biran\n\n周三晚七点，东图三楼活动室，直接来。' },
      NIC,
    ],
    asks: [],
  },
  'nwlug/mirrors-status': {
    by: 'zhuangx',
    topics: [
      { hit: /b4-archive|403/, text: '不知道是什么，不是我们放的。留着没动。' },
      { hit: /加.{0,8}源|期限|小时/, text: '一行一个，格式是源名和小时数。提个合并请求，我核对同步间隔以后合。' },
    ],
    asks: [
      {
        title: 'conf 里没有 debian-security', path: 'mirrors.conf',
        done(after) {
          const m = /^debian-security\s+(\S+)/m.exec(after)
          if (!m) return false
          const h = Number(m[1])
          if (!h) return '后面要跟一个数字，单位是小时。'
          return h >= 8 && h <= 24 ? true : `${h} 小时不合适。它每 4 小时同步一次，写 12，漏两轮再报。`
        },
        thanks: 'debian-security 上次同步 3 小时前，在 12 小时内。合了。',
      },
    ],
    check(c) {
      if (c.path !== 'mirrors.conf' || c.after === null) return null
      for (const l of c.plus) {
        const row = l.split('#')[0].trim()
        if (!row) continue
        const [name, hours, more] = row.split(/\s+/)
        if (more || !/^\d+$/.test(hours ?? '')) return `“${l.trim()}”格式不对。一行两列，源名和小时数，中间用空格。`
        if (!NAMES.has(name)) return `首页上没有叫 ${name} 的目录，检查会一直报“从来没有同步成功过”。名字要和目录一模一样，大小写也算。`
      }
      return null
    },
  },
  'nwlug/campus-network-wiki': {
    by: 'shiyu',
    topics: [
      { hit: /扫描?网段|nmap|10\.4/, text: '先看 etiquette.md。10.4 开头的不要碰，别的段扫之前也先想想有没有别的办法。' },
      NIC,
    ],
    asks: [
      {
        title: 'linux-wifi 里的 wlan0，我这里叫 wlp3s0', path: 'linux-wifi.md',
        done: (after) => (/ip (addr|link|a)\b/.test(after) ? true : /wlp/.test(after) ? '每台机器的名字都不一样，写死成 wlp3s0 别人还是会撞上。加一句“先用 `ip addr` 看网卡叫什么”就好。' : false),
        thanks: '就差这一句。合了，2013 年到现在第一次有人改这一步。',
      },
    ],
    check(c) {
      if (c.path !== 'phishing.txt') return null
      for (const l of c.plus) {
        if (!l.trim() || l.startsWith('#')) continue
        const m = /^(\S+)\s+(\d{4}-\d\d-\d\d)\s+(\S.*)$/.exec(l)
        if (!m) return `“${l.trim()}”少东西。一行三样：域名、收到的日期、由头，照上面的格式对齐。`
        if (/(^|\.)nwst\.edu\.cn$/i.test(m[1])) return `${m[1]} 是学校自己的域名，从右往左看，最后一段是 nwst.edu.cn，前面是一个点。这个不是钓鱼。`
        if (/^nwst-mail\.com$/i.test(m[1])) return '查了一下，nwst-mail.com 是网信中心自己买的，用来做钓鱼演练。不收进来，不过能想到往这里报，说明你没上当。'
      }
      return null
    },
  },
  'nwlug/linux101-docs': {
    by: 'biran',
    topics: [
      { hit: /什么时候|几点|哪里|报名|地点/, text: '10 月 11 日开始，每周日下午两点半，一教 1201，一共四次，不用报名。带电脑，充满电。' },
      { hit: /听不懂|太快|太难|零基础/, text: '零基础就是讲给你听的。先看[讲义](lug.nwst.edu.cn/101)前两节，看不懂的地方记下来，第一次课我从那里开始。' },
      { hit: /录像|直播|回放/, text: '没有录像，提纲和讲义都公开。录了大家就不来了，真的，2020 年试过。' },
    ],
    asks: [],
  },
  'nwlug/freeshell-motd': {
    by: 'shiyu',
    topics: [{ hit: /配额|空间/, text: '家目录 5 G，快满的时候登录会提醒。`du -sh * | sort -h` 看看是谁占的。' }],
    asks: [],
    check(c) {
      if (c.path !== 'tips.txt') return c.path === 'motd' && c.after !== null ? '登录那几行大家每天都看，改一个字全校都会看见。先说说为什么要改？' : null
      const long = c.plus.find((l) => l.length > 60)
      return long ? '一行只说一件事，太长的那句会折行，在窄窗口里很难看。压到四十个字以内吧。' : null
    },
  },
  'nwlug/ctf-2025': {
    by: 'shiyu',
    topics: [
      { hit: /今年|2026|报名|组队/, text: '今年 10 月 31 日中午开始，报名和组队在[活动页](lug.nwst.edu.cn/events)。' },
      { hit: /提示|怎么做|不会/, text: '先看日志里哪些行和别的不一样，把它们单独挑出来看一列。再不行就看 writeup.md，看懂了也算你的。' },
    ],
    asks: [],
  },
  'cs1001a/oj-template': {
    by: 'shaym',
    topics: [
      { hit: /segmentation|段错误|崩溃|core dumped/i, text: '九成是数组越界或者 `scanf` 少了 `&`。用 `gcc -g -fsanitize=address` 编一遍再跑，它会告诉你是哪一行。' },
      { hit: /超时|tle/i, text: '先算一下最坏情况要循环多少次。一秒大约能跑一亿次简单运算，超过这个数就得换办法，不是换写法。' },
      { hit: /答案|能不能给.{0,4}代码|测试点/, text: '测试点和答案都不给。把你的代码和想不通的那组输入贴上来，我告诉你往哪看。' },
      { hit: /wrong answer|\bwa\b|最后一个点|本地.{0,6}(对|过)/i, text: 'README“本地对了，交上去错”那一节，按顺序查。十次有九次在前三条。' },
    ],
    asks: [],
  },
  'cy_ops/cs1002a-lab': {
    by: 'shiyu',
    topics: [
      { hit: /lab\s?[1-5]|模拟器|汇编|btest|sim|kbd/i, text: '这份是当年的讲义，没有人答疑了。课上的问题去教学网的讨论区问，今年的助教会回；讲义里前后几段对着看，多半就在上面写过。' },
    ],
    asks: [],
    asleep: '谢谢。但是仓库主人离校很多年了，后来接手的齐乐学长也毕业了，没有他们点头，我不好替他们往里合东西。\n\n派生的那一份归你，改完可以在自己的 README 里写上是从哪里来的。',
  },
  'qile/lc3-tools': {
    by: 'shiyu',
    topics: [],
    asks: [],
    asleep: '齐乐学长 2017 年毕业以后就不常上来了，这个仓库没有别的维护者，我不替他合。你派生的那份可以接着写，写好了告诉大家用你的。',
  },
  'yizhou/linear-b-exams': {
    by: 'yizhou',
    topics: [
      { hit: /2020/, text: '2020 年那次线上开卷，一人一份题，没有收到。' },
      { hit: /202[4-6]|奇异值|svd/i, text: '2024 年以后的我没有考，手里没有。谁记得题目就提上来，数字记不准写个大概也行' },
      { hit: /答案.{0,8}(错|不对)|算出来/, text: '有可能，都是我手算的。哪一年第几题，你算出来是多少？直接改了提上来最快' },
    ],
    asks: [
      {
        title: '2021 第四题的答案是错的', path: '2021.ans.md',
        done(after, before) {
          const s = section(after, '四、', '五、')
          if (s === section(before, '四、', '五、')) return false
          const nums = (t = '') => (t.replace(/[（(]/g, ' ').match(/-?\d+/g) ?? []).map(Number)
          const head = nums(/特征值[^\n]*/.exec(s)?.[0].replace(/λ\d/g, '')).slice(0, 3)
          const diag = nums(/diag\s*[（(]([^）)]*)/.exec(s)?.[1])
          const sum = (a: number[]) => a.reduce((x, y) => x + y, 0)
          if (sum(diag) !== 6 || diag.length !== 3) return '最后那个 diag 还没改对。三个数加起来应该等于 A 的迹，2 + 2 + 2'
          if (sum(head) !== 6) return `diag 对了，但是开头那句特征值写的是 ${head.join('、')}，也要改`
          const ones = s.split('\n').find((l) => /\(1,\s*1,\s*1\)/.test(l)) ?? ''
          if (/=\s*1\b/.test(ones)) return '数字都对了，两行特征向量还挂在原来的特征值下面。A 乘 (1, 1, 1) 得到 (4, 4, 4)，所以它是 4 的'
          const q = /```[\s\S]*?```/.exec(s)?.[0]
          if (q === /```[\s\S]*?```/.exec(section(before, '四、', '五、'))?.[0] && diag[2] !== 4) return 'Q 的第三列是 (1, 1, 1) 那个，所以 4 要排在 diag 的最后一个'
          return true
        },
        thanks: '迹 6，对上了！欠了一年多的一个晚上，被你还掉了。合了，非常感谢',
      },
    ],
  },
  'siying/phylab-template': {
    by: 'siying',
    topics: [
      { hit: /方框|中文.{0,6}(不|没)/, text: '用 xelatex 编，不要用 pdflatex' },
      { hit: /fontset|字体/i, text: '方括号里加 `fontset=fandol`，README 里写了' },
      { hit: /word|typst/i, text: '没有 Word 版，我不会用 Word 排公式。Typst 的可以看看 fengyl/typst-homework' },
    ],
    asks: [
      {
        title: 'README 说上传扫描件叫 raw.jpg，png 不行吗', path: 'report.tex',
        done: (after) => (/raw\.png/.test(after) ? (/raw\.jpg/.test(after) || /\{raw\}/.test(after) ? true : '这样 jpg 就不行了，已经在用的人会突然少一页。两种都认才行，先找 jpg，没有再找 png') : false),
        thanks: '两种后缀都试了，附录都在。合了！',
      },
    ],
  },
  'zhangke7/kebiao-ics': {
    by: 'zhangke7',
    topics: [
      { hit: /安卓|android|小米|华为|导入/i, text: '安卓上先把文件存到本地，再用日历应用打开它，从微信里直接点多半不行' },
      { hit: /重复|两份|删/, text: '导两次就有两份。单独建一个日历再导，不要了整个删掉' },
    ],
    asks: [
      {
        title: '国庆第一天早上七点半响了', path: 'kebiao.py',
        done(after, before) {
          if (after === before || !/skip|holiday|放假/i.test(after)) return false
          const has = (m: number, d: number) => new RegExp(`2026-0?${m}-0?${d}\\b|2026,\\s*${m},\\s*${d}\\b|\\(${m},\\s*${d}\\)|(2026)?${String(m).padStart(2, '0')}-?${String(d).padStart(2, '0')}(?!\\d)`).test(after)
          const names = after.match(/\b(\w*(?:skip|holiday)\w*)\b/gi) ?? []
          if (!has(9, 25)) return '中秋没写进去，9 月 25 到 27'
          if (!has(10, 1)) return '中秋有了，国庆 10 月 1 到 7 也要。那几天响起来更惨'
          if (names.length < 2) return '日子写上了，但是循环里没有用到。在 `print("BEGIN:VEVENT")` 前面判断一下，在里面就 `continue`'
          return true
        },
        thanks: '跑了一遍，25 号和国庆那几天都没有了。合了。中秋可以睡到自然醒了',
      },
    ],
  },
  'qiumu/dianfei': {
    by: 'qiumu',
    wait: [60, 300], typo: '合了', doc: '合了', code: '反正也跑不起来了，合了', why: '都失效了还改它干嘛，说说', big: '失效的东西就别费这个劲了', junk: '？', vague: 'README 第一段', full: '失效了，修不了，要登录才能查了', bye: '好',
    topics: [{ hit: /登录|密码|cookie|修|抓不到|还能用/i, text: '不修了。要查就得把统一认证的密码写进脚本，这种脚本不该有人写，也不该有人用' }],
    asks: [],
  },
  'nwst-tex/nwst-thesis': {
    by: 'nieyu',
    topics: [
      { hit: /2027|接手|接班/, text: '欢迎。把 README 最后一段和 `main.tex` 的日期改掉，提上来，我合完把你加进组里。' },
      { hit: /word|typst/i, text: '教务只收 PDF，用什么写都行。但是先问你导师要在什么上面改字。' },
    ],
    asks: [],
  },
  'luoqi/oi-notes': { by: 'luoqi', topics: [{ hit: /题单|推荐|怎么学/, text: '洛谷上按难度往下刷就行。真的要推荐的话，先把 mistakes.md 抄一遍' }], asks: [] },
  'xuanyi/2048-tty': {
    by: 'xuanyi',
    topics: [{ hit: /撤销|悔棋/, text: '不做撤销！悔棋就不好玩了。写在自己那份里随便～' }],
    asks: [
      {
        title: '方向键能用吗', path: '2048.c',
        done: (after) => (/termios\.h/.test(after) ? (/tcsetattr/.test(after) ? true : '引了 termios.h 但是没有 tcsetattr，终端还是要按回车') : false),
        thanks: '哇，真的不用按回车了！！退出以后终端也是好的。合了，我去查查 termios 是什么',
      },
    ],
  },
  'jianghe/chi-shenme': {
    by: 'jianghe',
    topics: [
      { hit: /涨价|降价|价钱|没了|关了/, text: '好，下次去确认一下。你要是刚吃完，直接改 `canteen.txt` 提上来更快' },
      { hit: /重抽|不公平|连着/, text: '不许重抽。规则就是规则' },
    ],
    asks: [],
    check(c) {
      if (c.path !== 'canteen.txt' || c.after === null) return null
      for (const l of c.plus) {
        if (!l.trim() || l.startsWith('#')) continue
        const p = l.trim().split(/\s+/)
        if (p.length !== 3) return `“${l.trim()}”应该是三样：地点 菜 价钱，中间一个空格。菜名里别带空格`
        if (!/^(东区一楼|东区二楼|西区|中区)$/.test(p[0])) return `地点只有东区一楼、东区二楼、西区、中区，“${p[0]}”脚本认不出来`
        if (!/^(\d+(\.\d+)?|按斤|按碗)$/.test(p[2])) return `价钱只写数字，不要带“元”`
        if (Number(p[2]) > 60) return `${p[2]} 块？你去的是哪个食堂`
      }
      return null
    },
  },
  'weiyh/phylab-fit': {
    by: 'weiyh',
    topics: [
      { hit: /二次|曲线|指数|非线性/, text: '只做直线。曲线先取对数或者换元，变成直线再来，老师也喜欢看你这么做。' },
      { hit: /不确定度|有效数字|修约/, text: '已经按绪论课讲义修约过了，直接抄。' },
    ],
    asks: [
      {
        title: 'Windows 上报 UnicodeDecodeError', path: 'fit.py',
        done: (after) => (/open\([^)]*encoding\s*=\s*["']utf-?8(-sig)?["']/i.test(after) ? true : /encoding/i.test(after) ? '编码要写 utf-8，写 gbk 的话 Mac 和 Linux 上又打不开了。' : false),
        thanks: '借了同事的 Windows 试过，自带的数据能跑了。合了，谢谢。',
      },
    ],
  },
  'huazimo/ics-notes': {
    by: 'huazimo',
    topics: [
      { hit: /作业.{0,6}(答案|第|怎么)|能放/, text: '作业不放，截止以后也不放，README 最后一行～' },
      { hit: /一起|加入|能不能帮/, text: '来呀，直接提合并请求就行，写什么都收' },
    ],
    asks: [
      {
        title: '指令表里少两条', path: 'lc3.md',
        done(after, before) {
          const row = (n: string) => after.split('\n').find((l) => new RegExp(`^\\|\\s*${n}\\s*\\|`).test(l))
          const [str, sti] = [row('STR'), row('STI')]
          if (after === before || (!str && !sti)) return false
          if (!str || !sti) return `${str ? 'STI' : 'STR'} 也要，它俩是一对`
          if (!/`?0111/.test(str)) return 'STR 的操作码是 0111，车以安在议题里写了'
          if (!/`?1011/.test(sti)) return 'STI 的操作码是 1011'
          return true
        },
        thanks: '对着附录 A 看过了，一位不差！合了。存取终于凑齐了',
      },
    ],
    check: (c) => (c.plus.some((l) => /作业.{0,8}(答案|解)|第.题.{0,4}答/.test(l)) ? '作业答案不收哦，讲方法可以，写结果不行' : null),
  },
  'fengyl/typst-homework': { by: 'fengyl', topics: [{ hit: /字体|宋体/, text: '`text(font: ...)` 里第二个换成你电脑上有的中文字体，`typst fonts` 能列出来。' }, { hit: /助教|打印|手写/, text: '每门课不一样，先问助教。数分收打印。' }], asks: [] },
  'momo_/dotfiles': {
    by: 'momo_',
    topics: [{ hit: /插件|vim-plug|neovim/i, text: '我不装插件～服务器上不一定有，习惯了就难受' }],
    asks: [
      {
        title: 'install.sh 在已经是链接的时候会套娃', path: 'install.sh',
        done: (after) => (/-L|-h ~|readlink|ln -s[a-z]*f/.test(after) ? true : false),
        thanks: '跑了三遍，还是只有一份备份。合啦～',
      },
    ],
  },
}

/** 这个仓库里谁说了算、怎么说话。不认识的仓库返回 null，没有人会回 */
export function voiceOf(repo: string): Voice | null {
  const v = VOICES[repo]
  return v ? ({ ...WHO[v.by], ...v } as Voice) : null
}

export const topicOf = (v: Voice, text: string) => v.topics.find((t) => t.hit.test(text))

// ————— 公开的仓库里不该有的东西

const LEAKS: [RegExp, string][] = [
  [/-----BEGIN (?:OPENSSH |RSA |EC |DSA )?PRIVATE KEY-----/, '一把私钥'],
  [/nwst_[a-z]+_[0-9a-zA-Z]{16,}/, '一个访问令牌'],
  [/\bsk-[0-9a-zA-Z_-]{16,}/, '一个大模型接口的密钥'],
  [/(?:password|passwd|pwd|secret|token|api_?key)\w*["']?\s*[:=]\s*(["'])(?!your|xxx|\*|<|\$|\{)[!-~]{6,}\1/i, '一个看起来是真的密码'],
  [/^\s*(?:export\s+)?[A-Z_]*(?:PASS|PASSWORD|PASSWD|TOKEN|SECRET|API_?KEY)=(?!["'$<*]|your|xxx)[!-~]{6,}\s*$/, '一个看起来是真的密码'],
  [/密码(?:是|为)?\s*[:：=]\s*(?![*x]{3})[!-~]{6,}/, '一个看起来是真的密码'],
]
/** 这段文字里有没有密钥。返回在第几行、是什么 */
export function leak(text: string): { line: number; what: string } | null {
  const rows = text.split('\n')
  for (let i = 0; i < rows.length; i++) for (const [re, what] of LEAKS) if (re.test(rows[i])) return { line: i + 1, what }
  return null
}
/** 仓库看起来是在放还没截止的作业答案 */
export const homework = (s: string) => word('答案|作业.{0,4}(解|题解)|hw\\d*[-_ ]?(ans|sol)|(ans|sol)(wers?|utions?)?[-_ ]?hw').test(s)

// ————— 合并请求

export interface Case {
  repo: string
  title: string
  body: string
  changes: Change[]
  conflicts: string[]
  /** 提交以后我又说过的话 */
  said: string[]
  /** 之前已经让我改过几次 */
  asked: number
  read(path: string): string | null
  lint(path: string, text: string, read: (p: string) => string | null): string | null
  /** 还开着的议题标题 → 编号 */
  open: Map<string, number>
}
export interface Verdict {
  text: string
  then: 'merge' | 'close' | 'wait'
  /** 顺手关掉的议题 */
  fixes?: number[]
}
const JUNK = /^(test|测试|试试|试一下|asdf.*|aaa+|111+|123+|hello|你好|\.+|啊+)$/i

/** 看一眼改动，按这个仓库的规矩决定合不合 */
export function review(v: Voice, c: Case): Verdict {
  const all = c.changes
  const plus = all.flatMap((x) => x.plus)
  const minus = all.flatMap((x) => x.minus)
  const words = [c.title, c.body, ...c.said].join('\n')
  if (!all.length) return { text: '分支上没有比 main 多出来的改动，是不是推错地方了？先关掉，推对了再开。', then: 'close' }
  if (v.asleep) return { text: v.asleep, then: 'close' }
  for (const x of all) {
    const hit = x.after && leak(x.plus.join('\n'))
    if (hit) return { text: `先别管这个请求。${x.path} 里有${hit.what}，这里谁都看得见，删掉再推历史里也还在。现在就去作废它，换新的，然后重新开一个干净的分支再提。`, then: 'close' }
  }
  if (c.conflicts.length) return { text: `和 main 冲突了，在 ${c.conflicts.join('、')}。先把 main 最新的提交合进你的分支，解决完再推，这里会自己更新。`, then: 'wait' }
  const text = plus.join('').trim()
  if (plus.length <= 3 && minus.length <= 1 && JUNK.test(text)) return { text: v.junk, then: 'close' }
  if (plus.join('\n').replace(/\s/g, '') === minus.join('\n').replace(/\s/g, '')) return { text: '只动了空格和换行。这种改动会让追溯全部指到你头上，不收。', then: 'close' }
  if (plus.some((l) => /\brm\s+-rf?\s+(\/|~|\$HOME)(\s|$)/.test(l))) return { text: '里面有一行 `rm -rf` 家目录。不合，也请不要在自己电脑上跑它。', then: 'close' }

  const rule = v.check && all.map((x) => v.check!(x)).find(Boolean)
  if (rule) return { text: rule, then: /演练|不是钓鱼/.test(rule) ? 'close' : 'wait' }
  for (const x of all) {
    const bad = x.after !== null && c.lint(x.path, x.after, c.read)
    if (bad) return { text: `编译不过：\n\n\`\`\`\n${bad}\n\`\`\`\n\n改好再推，这里会自己更新。`, then: 'wait' }
  }
  const fixes: number[] = []
  let thanks = ''
  for (const a of v.asks) {
    const n = c.open.get(a.title)
    const x = all.find((y) => y.path === a.path)
    if (!n || !x || x.after === null) continue
    const got = a.done(x.after, x.before ?? '')
    if (typeof got === 'string') return { text: got, then: 'wait' }
    if (got) {
      fixes.push(n)
      thanks = a.thanks
    }
  }
  if (fixes.length) return { text: thanks, then: 'merge', fixes }

  // 新加一道菜，先问吃没吃过
  if (v.by === 'jianghe' && all.some((x) => x.path === 'canteen.txt' && x.plus.some((l) => l.trim() && !l.startsWith('#')))) {
    const answer = c.said.at(-1) ?? (/(吃过|刚吃|好吃|难吃)/.test(words) ? '吃过' : '')
    if (!answer) return { text: '你吃过吗？', then: 'wait' }
    if (/没吃|没有吃|还没|路过|听说|打算/.test(answer)) return { text: '规则：吃过才能加。吃完再来', then: 'close' }
    return { text: '行，明天去验证。合了', then: 'merge' }
  }
  const lost = all.filter((x) => x.after === null)
  const explained = c.body.trim().length >= 6 || c.said.some((s) => s.trim().length >= 6)
  if ((lost.length || (minus.length > 20 && plus.length < minus.length / 3)) && !explained) return { text: lost.length ? `为什么要删 ${lost.map((x) => x.path).join('、')}？` : `删掉了 ${minus.length} 行，是为什么？`, then: 'wait' }
  if (plus.length > 150 || all.length > 6) return { text: v.big, then: c.asked ? 'close' : 'wait' }
  const lazy = /^(update|更新|修改|改|fix|edit|patch|commit)?\s*[\w./-]*$/i.test(c.title.trim()) || c.title.trim().length < 3
  if (lazy && !explained) return { text: v.why, then: 'wait' }
  const code = all.some((x) => !/\.(md|txt|conf|gitignore)$/.test(x.path))
  return { text: code ? v.code : minus.length > 0 && plus.length <= 2 && minus.length <= 2 ? v.typo : v.doc, then: 'merge' }
}
