import { T } from '@/kernel/clock'
import { at, cap, card, f, flag, has, net, open, past, pause, pic, say, sys, type Beat } from './kit'
import { boardShot, sheetB, sheetC } from './story'

/** 剧情节拍。每条只触发一次，按顺序检查。 */
export const beats: Beat[] = [
  // ————— 周一
  {
    id: 'join',
    when: (s) => f(s, 'joined'),
    run: (s) => [
      ...say('group', 'qinghe', '来啦，欢迎～你也是周四晚上那节对吧'),
      ...say('group', 'mingche', '第三个了，看来不是我一个人的课表坏了', '我上午刚从教务大厅白跑一趟，让我清缓存'),
      ...say('group', 'qinghe', '出来了吗？'),
      ...say('group', 'mingche', '？早出来了，在三教上课呢'),
      ...say('group', 'qinghe', '那就好～我建这个群就是想，人多一起去说，比较好退掉'),
      ...(f(s, 'cache') ? [...say('group', 'mingche', '你也清缓存了没', '我清了，它还在，而且感觉加载更快了'), flag('said:cache')] : []),
      ...say('group', 'mingche', '哪步卡住了就在群里直接问，别自己闷头查'),
      ...say('group', 'mingche', '选课人数写的 4 / 4，还差一个没找到'),
      ...(f(s, 'learn.asked')
        ? say('group', 'mingche', '蓝鲸讨论区里那个沈念应该就是第四个。你回她一句，把群号发过去，884102')
        : say('group', 'mingche', '茶馆没人回了。蓝鲸那门课底下有个讨论区，你去看看，有人的话把群号发过去，884102')),
      ...say('qinghe', 'qinghe', '刚加的群～我是清和，住东区 228 旁边那片老宿舍，你住哪边呀'),
    ],
  },
  {
    id: 'nian',
    when: (s) => f(s, 'nian') && f(s, 'joined'),
    run: (s) => [
      sys('group', '沈念加入了群聊'),
      ...say('group', 'shennian', '你们好。'),
      ...say('group', 'qinghe', '人齐啦！那我们周四就一起当没这节课，好不好？'),
      ...say('group', 'mingche', '旷课算缺勤吧，两个学分呢'),
      ...(f(s, 'shared')
        ? say('group', 'mingche', s.chats.group.some((m) => m.shot?.tag === 'course2014') ? '不急着退，行舟查到课名了，在上面那张截图里' : '不急着退，行舟查到课名了，叫什么控制论')
        : [
            ...say('group', 'shennian', '先弄清楚这是什么课。谁查到东西了？'),
            ...say('group', 'mingche', '行舟你那边呢？截个图发群里，工具栏上那个相机'),
          ]),
    ],
  },
  {
    id: 'shared',
    when: (s) => f(s, 'shared') && f(s, 'nian'),
    run: () => [
      ...say('group', 'shennian', '《控制论与校园系统反馈实验》。2014 年的课，开课单位已经并撤了。'),
      ...say('group', 'mingche', '十二年前的课，排到我们头上？', '那 4102 呢？咱学校有四教吗'),
      ...say('group', 'qinghe', '没有吧，一二三五。很多学校都忌讳四的'),
      ...say('group', 'shennian', '没有的楼，不会有教室号。'),
      ...past('square', 1, '18:47', '郭宇航', '3B 找到了，在 3A 和 3C 中间那个洞里'),
      ...past('square', 1, '18:49', '韦立', '那叫连廊'),
      ...past('square', 1, '22:10', '钟琳', '有没有人数分第三次作业第 7 题做出来了，求个思路，不是答案'),
      ...past('square', 1, '22:31', '林可欣', '先证有界。我只会这一句'),
      ...past('square', 2, '08:02', '韦立', '早八，全班到了一半，老师说看见的都是真爱'),
      ...past('square', 2, '11:52', '林可欣', '东区二楼鲜肉月饼限购四个，有没有人跟我拼单'),
      at(2, '12:20'),
      cap(2, '17:40'),
      pause(1200),
      ...say('group', 'shennian', '蓝鲸有历史作业归档，这门课 2014 年有人交过作业。', '本院的归档只有本院学生能看全。行舟，你是计院的，你查一下。'),
      ...say('group', 'mingche', '我在茶馆翻到个 2014 年的老帖，有个叫 zero_index 的在 D04 看过机房'),
      ...say('group', 'shennian', '那门课的大纲里列了一本参考书，1965 年的《控制论导论》。'),
      ...say('group', 'qinghe', '我就在东图四楼诶，等我一下'),
      pic('group', 'qinghe', 'bookpage'),
      pic('group', 'qinghe', 'bookcard'),
      ...say('group', 'qinghe', '刚拍的～第 19 页有人写过批注，封底的借书卡也还在'),
      ...say('group', 'mingche', '效率好高'),
    ],
  },
  // ————— 周二，两条线
  {
    id: 'grid',
    when: (s) => f(s, 'grid') && s.fired.includes('shared') && !f(s, 'ops'),
    run: (s) => [
      ...say('group', 'mingche', 'M04……中心绿地的东北角？那边就一片草坪啊', s.clock < T(2, '19:30') ? '我吃完饭骑过去看看' : '我骑过去看一眼，反正也睡不着'),
      ...say('group', 'qinghe', '你一个人去吗？拍完就走，别往里进'),
      ...(s.clock < T(2, '18:20') ? [at(2, '18:20'), cap(2, '19:10')] : [at(2, '20:50'), cap(2, '23:30')]),
      pause(1500),
      pic('group', 'mingche', 'plate'),
      ...say('group', 'mingche', '草坪里有个排风亭，铭牌上写的就是 GRID-M04', '排风口是热的，还嗡嗡响。九月份谁给绿地吹热风'),
      pic('group', 'mingche', 'bill'),
      ...say('group', 'mingche', '停了两分钟，扣我两块'),
      ...say('group', 'qinghe', '出来了吗？'),
      ...say('group', 'mingche', '我就没进去，口子上着锁呢'),
      ...(f(s, 'got.energy')
        ? say('group', 'shennian', 'GRID-M04，就是你查到的那条支路。底下有机器在跑。')
        : say('group', 'shennian', '底下有东西在用电。学校的能耗是公开的，应该能查到那条支路。')),
      flag('plate'),
    ],
  },
  {
    id: 'book',
    when: (s) => s.fired.includes('shared') && !f(s, 'ops') && s.clock >= T(2, '12:20') && (f(s, 'plate') || has(s, 'memo')),
    run: () => [
      pic('shennian', 'shennian', 'shelf'),
      ...say('shennian', 'shennian', '我下课去了东图四楼。O231 这一格没有那本书。', '你查一下它的馆藏状态。'),
      ...say('group', 'qinghe', '沈念你从东图出来了吗？'),
      ...say('group', 'shennian', '……出来了。'),
    ],
  },
  {
    id: 'lab0',
    // 看完照片先留一段空，让玩家去查用电；翻到备忘、查到用电，或者逛了一阵之后再下发
    when: (s) => s.fired.includes('book') && !f(s, 'ops') && (has(s, 'memo') || f(s, 'got.energy') || f(s, 'got.job') || s.clock >= T(2, '18:50')),
    run: () => [
      at(2, '19:30'),
      cap(2, '23:30'),
      flag('lab0'),
      pause(1500),
      ...say('group', 'mingche', '蓝鲸那门课刚才自己弹了个东西出来，叫《实验 0》'),
      ...say('group', 'shennian', '周四晚七点半之前要核验，不做记缺勤。'),
      ...say('group', 'mingche', '我照着填，连不上。你们端口是 4106 吗'),
      ...say('group', 'shennian', '4102。'),
      ...say('group', 'qinghe', '我也是 4106 呀'),
      ...say('group', 'mingche', '主机 10.4.0.2 对吧'),
      ...say('group', 'shennian', '我是 10.4.0.12。'),
      ...say('group', 'qinghe', '对，12，我也是'),
      ...say('group', 'mingche', '？？？'),
      ...say('group', 'shennian', '行舟，你的种子末四位是什么？'),
    ],
  },
  {
    id: 'seed',
    when: (s) => f(s, 'seedTold') && s.fired.includes('lab0') && !f(s, 'ops'),
    run: (s) => [
      ...say('group', 'qinghe', '我跟行舟的一样呀，7C8E'),
      ...say('group', 'mingche', '我是 7C3E 啊'),
      ...say('group', 'shennian', '我也是 7C3E。二比二。'),
      ...(f(s, 'sheetSent') ? [] : say('group', 'shennian', '别光嘴上报了。每个人把带右上角学号的整页截图发出来。')),
    ],
  },
  {
    id: 'sheets',
    when: (s) => f(s, 'sheetSent') && f(s, 'seedTold') && s.fired.includes('seed') && !f(s, 'ops'),
    run: () => [
      card('group', 'mingche', sheetB()),
      card('group', 'shennian', sheetC()),
      ...say('group', 'qinghe', '我平板分屏，截不到上面那一条诶……反正我报的跟行舟是一样的'),
      ...say('group', 'shennian', '没有原图的不算。'),
      ...say('group', 'qinghe', '那就三个人里二比一？把少数的那个当成错的，是不是太武断啦', '行舟那份说不定才是对的呢'),
      ...say('group', 'mingche', '我怎么觉得你特别不想让我们连上'),
      ...say('group', 'qinghe', '哪有～我是怕你们周四晚上白跑一趟'),
      flag('sheets'),
    ],
  },
  {
    id: 'account',
    when: (s) => f(s, 'sheets') && has(s, 'memo') && !f(s, 'ops'),
    run: () => [
      ...say('shennian', 'shennian', '每一行取两张图里一样的那个，拼出来才是真的。', '浏览器里打开主机和端口。login 填学号只能签到，想看里面，得用陈屿备忘里的账号和 ops_key。'),
    ],
  },
  {
    id: 'nomemo',
    when: (s) => f(s, 'signin') && !f(s, 'ops') && !has(s, 'memo'),
    run: () => [
      ...say('group', 'mingche', '核验是过了，可光签个到什么也看不见啊'),
      ...say('group', 'shennian', '那台机器总得有人维护。zero_index 当年应该有自己的账号。'),
    ],
  },
  // ————— 周三凌晨
  {
    id: 'ops',
    eager: true,
    when: (s) => f(s, 'ops'),
    run: () => [
      ...past('square', 2, '19:20', '郭宇航', '体测在国庆后第一周，学长说现在开始跑也来不及了'),
      ...past('square', 2, '21:44', '韦立', '东图九点以后居然还有位置，四楼'),
      at(3, '00:32'),
      cap(3, '01:40'),
      pause(4000),
      ...say('shennian', 'shennian', '还没睡。你进去了？', '我一直觉得她不对。她拍的书根本不在架上。', '你在里面看看她是谁。敲 ls /srv/b4 看有哪些文件，用 cat 加完整路径打开，比如 cat /srv/b4/README.txt 这样。', '看到什么截给我，别发群里。'),
    ],
  },
  {
    id: 'truth',
    when: (s) => f(s, 'who') && f(s, 'what') && f(s, 'why'),
    run: () => [
      flag('truth'),
      at(3, '01:20'),
      cap(3, '02:30'),
      sys('three', '沈念邀请你和周明彻加入了群聊'),
      ...say('three', 'shennian', '这个群没有她。我把截图都发给明彻了。'),
      ...say('three', 'mingche', '我看完了，睡不着', '她天天问我出来了吗，我还以为是关心我', '那周四咱仨谁都别去，不就完了？'),
      ...say('three', 'shennian', '行舟，你在那台机器上看看，我们都不去会怎么样。'),
    ],
  },
  {
    id: 'pact',
    when: (s) => f(s, 'batchTold') && f(s, 'truth'),
    run: (s) => [
      // 一直没报过格号的，明彻自己去看过了
      ...(f(s, 'plate')
        ? []
        : [
            ...say('three', 'mingche', '对了，备忘里那个 M04 我晚上骑过去看了，在中区草坪，里头有个排风亭'),
            pic('three', 'mingche', 'plate'),
            ...say('three', 'mingche', '口子锁着，底下嗡嗡响'),
            flag('plate'),
          ]),
      ...say('three', 'mingche', '所以躲得掉我们，躲不掉后面那三个', '十月一号，国庆。学校里一个人都没有'),
      ...say('three', 'shennian', '三个大一的，被叫去一个没人知道的地下室。'),
      ...say('three', 'mingche', '……去。'),
      ...say('three', 'shennian', '陈屿的备忘最后一行，仲裁只认 4102 里那台控制台。三个人都要到场。', '排风亭有张风机的报修单，挂了两个星期没人接。我天亮了去后勤大厅催，让师傅周四晚上七点来开门。'),
      ...say('three', 'mingche', '你？去大厅？当面说？'),
      ...say('three', 'shennian', '我今晚先练一下怎么开口。'),
      pause(1500),
      ...past('square', 3, '09:55', '钟琳', '谁把伞落在 5201 了，蓝色格子的，挂在讲台边上'),
      at(3, '12:10'),
      ...say('group', 'qinghe', '大家吃饭了吗～', '周四晚上有别的安排没有呀，要不一起去看电影'),
      ...say('group', 'mingche', '再说吧，力学作业还没写'),
      pause(1200),
      at(3, '16:10'),
      cap(3, '18:00'),
      ...say('three', 'shennian', '约好了，周四晚上七点。师傅说这单他看见过，以为没人管。', '授权书我写好了，签了我的名字。你们也签。'),
      ...say('three', 'mingche', '签了'),
      sys('three', '沈念把你的签名合并进了联合授权书'),
      flag('ticketBooked'),
      flag('pact'),
      ...past('square', 3, '18:20', '郭宇航', '3B 我终于走明白了'),
      ...past('square', 3, '18:21', '韦立', '恭喜，听说下周换教室'),
      ...past('square', 4, '10:40', '林可欣', '社团招新是这周末吧，东图前面那个广场'),
      at(4, '12:20'),
      ...say('group', 'qinghe', '今天都早点回宿舍好不好'),
      pause(1500),
      ...past('square', 4, '17:00', '钟琳', '赶高铁的出发了，大家中秋快乐'),
      at(4, '17:40'),
      cap(4, '18:40'),
      pause(2500),
      ...say('qinghe', 'qinghe', '今晚别下去。', '上一次进去四个人，出来三个。', '我一直在问，没有人回我。'),
      flag('warned'),
      pause(6000),
      at(4, '18:52'),
      cap(4, '18:59'),
      ...say('three', 'mingche', '我和沈念在排风亭了，师傅也到了'),
      ...say('three', 'shennian', '带上电脑和网线。到了说一声。'),
    ],
  },
  // ————— 周四
  {
    id: 'down',
    when: (s) => f(s, 'depart'),
    run: () => [
      at(4, '19:00'),
      cap(4, '19:19'),
      ...say('three', 'mingche', '等等', '下面灯自己亮了'),
      pic('three', 'mingche', 'hatch'),
      ...say('three', 'mingche', '师傅说这路闸他来了十年没见合过'),
      ...say('three', 'shennian', '师傅在上面守着，盖子不关。'),
      ...say('three', 'mingche', '我先下'),
      pause(8000),
      at(4, '19:20'),
      cap(4, '19:29'),
      { t: 'net', to: 'lab' },
      open('10.4.0.2:4102'),
      pause(3500),
      ...say('room', 'mingche', '下面没信号，得用这个说话。看得见吗'),
      ...say('room', 'shennian', '看得见。墙上的计数器变成 7 了。'),
      pause(3000),
      at(4, '19:30'),
      cap(4, '21:05'),
      flag('lab.phase', 'roll'),
      pause(2500),
      ...say('room', 'shennian', '它在点名，第一个是你。答“到”。'),
    ],
  },
  {
    id: 'rolled',
    eager: true,
    when: (s) => f(s, 'lab.rolled'),
    run: () => [
      pause(4200),
      ...say('room', 'guide_node', '到。'),
      flag('lab.phase', 'halt'),
      pause(1500),
      ...say('room', 'mingche', '……她真答到了'),
      ...say('room', 'shennian', '可以仲裁了。陈屿备忘的最后一行：b4ctl --quorum-halt'),
    ],
  },
  {
    id: 'reject1',
    eager: true,
    when: (s) => ((f(s, 'lab.rejects') as number) ?? 0) >= 1,
    run: () => [...say('room', 'shennian', '它数出来四个人。'), ...say('room', 'mingche', '可这屋就我们三个')],
  },
  {
    id: 'reject2',
    eager: true,
    when: (s) => ((f(s, 'lab.rejects') as number) ?? 0) >= 2 && !f(s, 'lab.checkout'),
    run: (s) => [
      ...say('room', 'mingche', '那年进来四个，出去三个。剩那个后来到底出去了吗，有人写过没有？'),
      ...say('room', 'shennian', '他当晚在开物社的黑板报上写过一条。'),
      ...(s.shots.some((x) => x.tag === 'board0110')
        ? say('room', 'shennian', '你截过那一页。截屏都在 /media/clips，servers-log 开头的那个。')
        : [{ t: 'shot', shot: boardShot() } as const, ...say('room', 'shennian', '我下来之前把那一页存在手机里了，刚传到 /media/clips，servers-log 开头的那个。')]),
    ],
  },
  {
    id: 'checkout',
    eager: true,
    when: (s) => f(s, 'lab.checkout'),
    run: () => [
      pause(2600),
      ...say('room', 'guide_node', '在场 3。', '原来他出来了。', '我问了很久。', '你们上去的时候，也数一下人。'),
      pause(1200),
      ...say('room', 'shennian', '好。'),
      flag('lab.answered'),
    ],
  },
  {
    id: 'choice',
    eager: true,
    when: (s) => f(s, 'lab.quorum'),
    run: () => [
      ...say('room', 'mingche', '停掉它，还是留着？'),
      ...say('room', 'shennian', '停掉，这些记录就再也没人能看到。留着，我们三个的名字也留在里面。'),
      ...say('room', 'mingche', '你坐在键盘前面，你敲。我俩都行'),
    ],
  },
  {
    id: 'go',
    eager: true,
    when: (s) => f(s, 'lab.choice'),
    run: () => [...say('room', 'shennian', '走吧。'), ...say('room', 'mingche', '一个一个上，我数着')],
  },
  // ————— 地面上
  {
    id: 'end-reply',
    eager: true,
    when: (s) => f(s, 'ending') && f(s, 'replied'),
    run: (s) => [
      pause(1500),
      flag('lastRead'),
      pause(2600),
      f(s, 'ending') === 'HALT' ? sys('qinghe', '该账号已注销') : sys('qinghe', '引导节点已归档，不再接收新消息'),
      flag('closed:qinghe'),
      pause(1800),
      flag('home'),
    ],
  },
  {
    id: 'end-group',
    when: (s) => f(s, 'ending') && (f(s, 'home') || f(s, 'timeout')),
    run: (s) => [
      ...say('three', 'mingche', '月亮好大。明天中秋', '食堂一楼九点半关门'),
      ...say('three', 'shennian', '现在九点十分。'),
      ...say('three', 'mingche', '跑？'),
      ...say('three', 'shennian', '跑。'),
      ...(f(s, 'ending') === 'HALT' ? [sys('group', '许清和已退出群聊')] : []),
      flag('done'),
    ],
  },
  // 方老师自己来跟进
  {
    id: 'fang',
    when: (s) => s.clock >= T(2, '15:00') && !f(s, 'warned') && !f(s, 'ending') && s.net === 'wlan',
    run: (s) => [
      ...past('counselor', 2, '15:00', 'counselor', '中秋离校的同学，周四 18:00 前把去向和返校时间发我，邮件或者这里都行。', ...(f(s, 'said:c.course') ? [] : ['你那门课教务回了吗？'])),
    ],
  },
  {
    id: 'credits',
    when: (s) => f(s, 'done'),
    run: () => [pause(10000), open('课后')],
  },
]
void net
