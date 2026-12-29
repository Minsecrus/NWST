/** 机构设置。人名和邮箱与蓝鲸教学网通讯录一致；这里列出的每个邮箱都要能收信，见 world.ts 的 CONTACTS */
export interface Person {
  role: string
  name: string
  room?: string
  /** 校内分机 */
  tel?: string
  mail?: string
}
export interface Section {
  name: string
  room: string
  tel: string
  work: string
}
export interface Unit {
  slug: string
  name: string
  /** 只有学院有代码 */
  code?: string
  place: string
  tel: string
  mail?: string
  hours?: string
  site?: string
  about: string[]
  people: Person[]
  sections?: Section[]
  majors?: string[]
  /** 2026 级本科生人数 */
  freshmen?: number
}
const DAY = '工作日 8:00–12:00、14:00–17:30'

export const SCHOOLS: Unit[] = [
  {
    slug: 'math', code: '01', name: '数学科学学院', place: '东区数学楼', tel: '3101', mail: 'sxy@nwst.edu.cn', hours: DAY, freshmen: 156,
    majors: ['数学与应用数学', '信息与计算科学', '统计学'],
    about: ['前身是1958年建校时设立的数学系，2003年改为学院。承担全校数学分析、线性代数、概率统计等通修课程，每学期约四十个课堂。', '数学楼一层东侧的讨论室全天开着，黑板两面，粉笔自取。周一至周四19:30–21:05，二教2104有数学分析、线性代数答疑，不用预约。'],
    people: [
      { role: '院长', name: '罗建平', room: '数学楼 401', tel: '3102', mail: 'jpluo' },
      { role: '教学副院长', name: '曾令仪', room: '数学楼 403', tel: '3104', mail: 'lyzeng' },
      { role: '教学秘书', name: '阮文静', room: '数学楼 206', tel: '3106', mail: 'wjruan' },
      { role: '2026级辅导员', name: '季鹏飞', room: '数学楼 208', tel: '3108', mail: 'pfji' },
    ],
  },
  {
    slug: 'phys', code: '02', name: '物理学院', place: '西区物理实验楼', tel: '3201', mail: 'wlxy@nwst.edu.cn', hours: DAY, freshmen: 241,
    majors: ['物理学', '应用物理学', '光电信息科学与工程'],
    about: ['1958年建校时的物理系，2003年改为学院。承担力学、电磁学、大学物理等通修课程和全校的大学物理实验。', '大学物理实验从第二学期开始，选课前要先通过安全考试。实验报告箱在实验楼一层楼梯口，每周一早上八点开箱。'],
    people: [
      { role: '院长', name: '唐志强', room: '物理实验楼 512', tel: '3202', mail: 'zqtang' },
      { role: '教学副院长', name: '严立新', room: '物理实验楼 510', tel: '3204', mail: 'lxyan' },
      { role: '教学秘书', name: '龚海燕', room: '物理实验楼 302', tel: '3206', mail: 'hygong' },
      { role: '2026级辅导员', name: '白杨', room: '物理实验楼 304', tel: '3208', mail: 'ybai' },
    ],
  },
  {
    slug: 'chem', code: '03', name: '化学与材料学院', place: '东区化学与材料楼', tel: '3301', mail: 'hcxy@nwst.edu.cn', hours: DAY, freshmen: 198,
    majors: ['化学', '应用化学', '材料科学与工程'],
    about: ['1958年设化学系，1996年与材料科学研究室合并。实验室夜间和周末进出须刷卡，实验室里不能吃东西，包括口香糖。', '废液每周三下午统一回收，桶上写清楚成分和日期。写“废液”两个字的，一律不收。'],
    people: [
      { role: '院长', name: '俞国栋', room: '化材楼 420', tel: '3302', mail: 'gdyu' },
      { role: '教学副院长', name: '黎敏', room: '化材楼 418', tel: '3304', mail: 'mli' },
      { role: '教学秘书', name: '尤佳', room: '化材楼 205', tel: '3306', mail: 'jyou' },
      { role: '2026级辅导员', name: '焦永年', room: '化材楼 207', tel: '3308', mail: 'ynjiao' },
    ],
  },
  {
    slug: 'bio', code: '05', name: '生命科学学院', place: '东区生物楼', tel: '3501', mail: 'smxy@nwst.edu.cn', hours: DAY, freshmen: 112,
    majors: ['生物科学', '生物技术'],
    about: ['1979年由化学系生物化学专业分出。学院动物房不对外开放，预约参观请找学院办公室。', '标本馆在生物楼一层，每周三下午14:00–16:00开放，可以摸的标本贴了绿色标签。'],
    people: [
      { role: '院长', name: '夏雨生', room: '生物楼 408', tel: '3502', mail: 'ysxia' },
      { role: '教学秘书', name: '管晓彤', room: '生物楼 212', tel: '3506', mail: 'xtguan' },
      { role: '2026级辅导员', name: '柳青', room: '生物楼 214', tel: '3508', mail: 'qliu' },
    ],
  },
  {
    slug: 'eng', code: '06', name: '工程学院', place: '西区工科实验楼', tel: '3601', mail: 'gcxy@nwst.edu.cn', hours: DAY, freshmen: 305,
    majors: ['机械设计制造及其自动化', '能源与动力工程', '工程力学', '测控技术与仪器'],
    about: ['2009年9月由力学与机械工程系、热科学系合并组建。进工科实验楼的车间要穿长裤、束头发、不戴手套上车床。', '工程训练中心在西区，对全校开放，外专业同学通过安全培训后可以用激光切割机和3D打印机，只收材料费。'],
    people: [
      { role: '院长', name: '岳中天', room: '工科实验楼 601', tel: '3602', mail: 'ztyue' },
      { role: '教学副院长', name: '宓秋云', room: '工科实验楼 603', tel: '3604', mail: 'qymi' },
      { role: '教学秘书', name: '蒲志勇', room: '工科实验楼 210', tel: '3606', mail: 'zypu' },
      { role: '2026级辅导员', name: '滕欣', room: '工科实验楼 212', tel: '3608', mail: 'xteng' },
    ],
  },
  {
    slug: 'ess', code: '07', name: '地球与空间学院', place: '西区地空楼', tel: '3701', mail: 'dkxy@nwst.edu.cn', hours: DAY, freshmen: 96,
    majors: ['地球物理学', '空间科学与技术', '地质学'],
    about: ['前身是1960年设立的地球物理专业，1984年设天文与地球物理系，2012年3月更名为地球与空间学院。', '楼南小山上有天文观测台，每月第一个周五19:00–21:30开放，阴天取消，下午四点在楼门口贴条子。'],
    people: [
      { role: '院长', name: '庾清源', room: '地空楼 305', tel: '3702', mail: 'qyyu' },
      { role: '教学秘书', name: '甄淑兰', room: '地空楼 201', tel: '3706', mail: 'slzhen' },
      { role: '2026级辅导员', name: '骆安', room: '地空楼 203', tel: '3708', mail: 'aluo' },
    ],
  },
  {
    slug: 'info', code: '10', name: '信息学院', place: '西区信息楼', tel: '3001', mail: 'xxxy@nwst.edu.cn', hours: DAY, freshmen: 236,
    majors: ['电子信息工程', '通信工程', '自动化'],
    about: ['1972年设无线电电子学系，1998年改为信息学院。2015年6月，原信息与系统联合实验中心并入本院。', '开放实验室在信息楼四层，示波器和焊台随便用，走的时候把烙铁拔掉。'],
    people: [
      { role: '院长', name: '岑远志', room: '信息楼 602', tel: '3002', mail: 'yzcen' },
      { role: '教学副院长', name: '计红梅', room: '信息楼 604', tel: '3004', mail: 'hmji' },
      { role: '教学秘书', name: '麦秀英', room: '信息楼 203', tel: '3006', mail: 'xymai' },
      { role: '2026级辅导员', name: '宗昊', room: '信息楼 205', tel: '3008', mail: 'hzong' },
    ],
  },
  {
    slug: 'cs', code: '11', name: '计算机学院', place: '第五教学楼二层东侧', tel: '3801', mail: 'jsjxy@nwst.edu.cn', hours: DAY, freshmen: 253,
    majors: ['计算机科学与技术', '软件工程', '人工智能'],
    about: ['1982年由数学系计算数学专业和学校计算站合并设立计算机科学与技术系，2005年改为学院。', '本院学生的选课、成绩、重修、毕业资格审核找教学秘书；请假、奖助学金、宿舍调整找辅导员。来之前先发邮件说清楚事情，能少跑一趟。', '毕业设计展示每年六月在五教一层大厅，低年级同学也可以来看。'],
    people: [
      { role: '院长', name: '贺维', room: '五教 5209', tel: '3802', mail: 'whe' },
      { role: '教学副院长', name: '安知夏', room: '五教 5210', tel: '3804', mail: 'zxan' },
      { role: '教学秘书', name: '钱玉琴', room: '五教 5206', tel: '3806', mail: 'yqqian' },
      { role: '2026级辅导员', name: '方晓岚', room: '五教 5208', tel: '3808', mail: 'xlfang' },
      { role: '2025级辅导员', name: '尹凡', room: '五教 5208', tel: '3809', mail: 'fyin' },
    ],
  },
  {
    slug: 'sec', code: '14', name: '网络空间安全学院', place: '西区信息楼五层', tel: '3401', mail: 'wakyxy@nwst.edu.cn', hours: DAY, freshmen: 159,
    majors: ['信息安全', '网络空间安全'],
    about: ['2019年7月由计算机学院、信息学院相关学科组建。', '在校内网络上做任何扫描和渗透练习，都要先在学院靶场里做。对着教务系统练手的，按违纪处理，也不会因为你找到了漏洞就免掉。发现漏洞请写信到 noc@nwst.edu.cn，学校有奖励办法。'],
    people: [
      { role: '院长', name: '关若海', room: '信息楼 510', tel: '3402', mail: 'rhguan' },
      { role: '教学秘书', name: '冼秋月', room: '信息楼 503', tel: '3406', mail: 'qyxian' },
      { role: '2026级辅导员', name: '褚子谦', room: '信息楼 505', tel: '3408', mail: 'zqchu' },
    ],
  },
  {
    slug: 'mh', code: '16', name: '管理与人文学院', place: '东区文科楼', tel: '3901', mail: 'grxy@nwst.edu.cn', hours: DAY, freshmen: 38,
    majors: ['工商管理类', '科学技术史'],
    about: ['2025年7月由管理学院与人文社科系合并组建。自2026级起按大类招生，每年38人，第二学年分流。', '全校通识选修课中的人文、艺术、经济类课程由本院开设。学院资料室有一套1958年以来的校报合订本，凭学生证阅览，不外借。'],
    people: [
      { role: '院长', name: '戴永强', room: '文科楼 401', tel: '3902', mail: 'yqdai' },
      { role: '教学副院长', name: '温如海', room: '文科楼 403', tel: '3904', mail: 'rhwen' },
      { role: '教学秘书', name: '乔珊', room: '文科楼 203', tel: '3906', mail: 'sqiao' },
      { role: '2026级辅导员', name: '段宏', room: '文科楼 205', tel: '3908', mail: 'hduan' },
    ],
  },
]

export const OFFICES: Unit[] = [
  {
    slug: 'office', name: '党政办公室', place: '东区行政楼五层', tel: '2101', mail: 'dzb@nwst.edu.cn', hours: DAY,
    about: ['负责学校公文、会议、印章、信息公开和校长信箱。学生组织用章，先由指导单位签字，再到503室。', '校长信箱每个工作日上午九点、下午三点各取一次，由专人转到承办部门，答复期限五个工作日。来信可以[在网上写](/letters/write)。'],
    people: [{ role: '主任', name: '郗明远', room: '行政楼 501', tel: '2102', mail: 'myxi' }, { role: '信访与信息公开', name: '祁素', room: '行政楼 505', tel: '2105', mail: 'suqi' }],
  },
  {
    slug: 'xcb', name: '党委宣传部', place: '东区行政楼四层', tel: '2115', mail: 'xcb@nwst.edu.cn', hours: DAY,
    about: ['负责学校新闻、校报和本网站。校报每两周一期，周五放在各食堂门口。', '同学投稿写到邮箱就行，写身边的人和事，不用写意义。用了的每篇付稿费50元，打到校园卡里。'],
    people: [{ role: '部长', name: '竺青岚', room: '行政楼 401', tel: '2116', mail: 'qlzhu' }],
  },
  {
    slug: 'jwc', name: '教务处', place: '东区行政楼二层，对外科室在一层', tel: '3020', mail: 'jw_help@nwst.edu.cn', hours: DAY, site: 'jw.nwst.edu.cn/timetable',
    about: ['负责本科生培养方案、排课选课、考试、成绩、学籍和转专业。学生的问题先找本学院教学秘书，秘书办不了的再来教务处，这样最快。'],
    people: [{ role: '处长', name: '金秋实', room: '行政楼 201', tel: '3021', mail: 'qsjin' }],
    sections: [
      { name: '选课管理科', room: '行政楼 105', tel: '3027', work: '排课、选课、教室借用。负责人邢玉洁' },
      { name: '学籍管理科', room: '行政楼 106', tel: '3024', work: '注册、休学复学、转专业、毕业资格' },
      { name: '考务科', room: '行政楼 107', tel: '3025', work: '期末考试、缓考补考、四六级。负责人万芳' },
      { name: '系统值班', room: '行政楼 109', tel: '3029', work: '教务系统故障，工作日到21:00' },
    ],
  },
  {
    slug: 'xsc', name: '学生工作处', place: '东区行政楼二层', tel: '2131', mail: 'xsc@nwst.edu.cn', hours: DAY,
    about: ['负责奖助学金、助学贷款、勤工助学、宿舍管理、违纪处理、学生社团和心理健康教育。', '学生事务大厅在行政楼一层东侧，工作日8:00–12:00、14:00–17:30，中午不开。[窗口办事可以预约](/book?d=hall)，到了直接叫号。', '心理健康教育中心在校医院三层，从东侧小门上楼，不用挂号，不经过门诊。'],
    people: [{ role: '处长', name: '祁连山', room: '行政楼 221', tel: '2132', mail: 'lsqi' }, { role: '资助管理', name: '施雯', room: '行政楼 225', tel: '2133', mail: 'wshi' }, { role: '心理健康教育中心', name: '蒲若兰', room: '校医院 302', tel: '2140', mail: 'xinli' }],
    sections: [
      { name: '1号窗口', room: '行政楼一层东侧', tel: '2134', work: '学生证、火车票优惠卡、在读证明、成绩单' },
      { name: '2号窗口', room: '行政楼一层东侧', tel: '2135', work: '困难认定、助学贷款、临时补助' },
      { name: '3号窗口（卡务中心）', room: '行政楼一层东侧', tel: '2136', work: '校园卡补办、解挂、余额转移' },
      { name: '4号窗口', room: '行政楼一层东侧', tel: '2137', work: '医保参保、转诊报销' },
    ],
  },
  {
    slug: 'bwc', name: '保卫处', place: '东区行政楼三层，值班室在东门门岗', tel: '2110', mail: 'bwc_zb@nwst.edu.cn', hours: '值班室24小时',
    about: ['负责校园治安、消防、交通、户籍和大型活动审批。', '晚上被锁在教学楼里、走在路上觉得有人跟着、宿舍里闻到焦味，都可以打2110，不用先想清楚这算不算事。'],
    people: [{ role: '处长', name: '雷刚', room: '行政楼 321', tel: '2111', mail: 'glei' }],
    sections: [
      { name: '校园110值班室', room: '东门门岗', tel: '2110', work: '报警、求助、失物' },
      { name: '户籍室', room: '行政楼 325', tel: '2113', work: '集体户口、身份证。周二、周四下午办公' },
      { name: '消防科', room: '行政楼 327', tel: '2114', work: '消防检查、灭火器更换' },
    ],
  },
  {
    slug: 'zwc', name: '总务基建处', place: '东区行政楼三层，办事在后勤服务大厅', tel: '2160', mail: 'baoxiu@nwst.edu.cn', hours: DAY, site: 'campus.nwst.edu.cn',
    about: ['负责楼宇、水电、绿化、食堂、班车和工程建设。报修在[数字校园](campus.nwst.edu.cn/repair)办理，急事打2161。'],
    people: [{ role: '处长', name: '傅长林', room: '行政楼 301', tel: '2162', mail: 'clfu' }, { role: '维修管理', name: '滕小军', room: '后勤大厅 103', tel: '2163', mail: 'xjteng' }],
    sections: [
      { name: '报修值班', room: '后勤大厅 一层', tel: '2161', work: '水、电、门窗、电梯。24小时' },
      { name: '能源管理科', room: '后勤大厅 205', tel: '2165', work: '电表、水表、供暖' },
      { name: '运行科', room: '后勤大厅 107', tel: '2166', work: '配电、换热、人防设施运行' },
      { name: '基建档案室', room: '行政楼 305', tel: '2168', work: '1958年以来的竣工图纸。查阅须单位介绍信' },
    ],
  },
  {
    slug: 'nic', name: '网络信息中心', place: '东区行政楼一层西侧', tel: '2150', mail: 'noc@nwst.edu.cn', hours: DAY, site: 'nic.nwst.edu.cn',
    about: ['负责校园网、统一身份认证、邮箱、大模型公共平台和“一〇八”算力平台的运行。宿舍断网可以在[自助服务](nic.nwst.edu.cn/self)里报修。'],
    people: [{ role: '主任', name: '沙志明', room: '行政楼 131', tel: '2151', mail: 'zmsha' }, { role: '网络运行部', name: '路远', room: '行政楼 133', tel: '2152', mail: 'ylu' }, { role: '平台运行部', name: '任晓东', room: '行政楼 135', tel: '2153', mail: 'xdren' }],
  },
  {
    slug: 'met', name: '现代教育技术中心', place: '第二教学楼一层', tel: '2170', mail: 'learn@nwst.edu.cn', hours: '工作日 7:30–21:30', site: 'learn.nwst.edu.cn',
    about: ['负责蓝鲸教学网、教室多媒体设备和课程录像。教室话筒、投影坏了，直接打2171，上课时间五分钟内有人到。', '下课铃也归这里管。现在用的是1991年的一套，芯片型号已经查不到了。'],
    people: [{ role: '主任', name: '柯俊杰', room: '二教 2110', tel: '2172', mail: 'jjke' }, { role: '教学平台', name: '赖诗雨', room: '二教 2112', tel: '2173', mail: 'sylai' }],
  },
  {
    slug: 'lib', name: '图书馆', place: '东区图书馆', tel: '2180', mail: 'lib@nwst.edu.cn', hours: '总服务台 8:00–21:00', site: 'lib.nwst.edu.cn',
    about: ['东区图书馆共四层：一层总服务台、报告厅和培训室，二层文史，三层社科，四层科技。1980年以前的O类、TP类图书在地下密集书库，不开架。'],
    people: [{ role: '馆长', name: '耿树声', room: '东图 305', tel: '2181', mail: 'shsgeng' }, { role: '流通部', name: '庄敏', room: '东图一层', tel: '2182', mail: 'mzhuang' }, { role: '典藏部', name: '费慧', room: '东图 307', tel: '2183', mail: 'hfei' }],
  },
  {
    slug: 'xyy', name: '校医院', place: '东区南门内', tel: '2120', mail: 'xyy@nwst.edu.cn', hours: '门诊 8:00–11:30、14:00–17:30，急诊 24 小时',
    about: ['设全科、内科、外科、皮肤科、口腔科、眼科、中医科和急诊。学生凭校园卡挂号，挂号费一元。门诊在数字校园[预约挂号](campus.nwst.edu.cn/clinic)，急诊不用。', '救护车打2120。要转到校外医院又想报销的，先开转诊单；急诊可以事后补。'],
    people: [{ role: '院长', name: '柏青', room: '校医院 301', tel: '2121', mail: 'qbai' }],
  },
  {
    slug: 'marx', name: '马克思主义学院', place: '东区文科楼五层', tel: '3951', mail: 'mkszy@nwst.edu.cn', hours: DAY,
    about: ['承担全校本科生思想政治理论课。思想道德与法治期末开卷，可以带书和笔记，不能带别人的答卷。'],
    people: [{ role: '院长', name: '胡秀兰', room: '文科楼 501', tel: '3952', mail: 'xlhu' }, { role: '教学秘书', name: '廖志远', room: '文科楼 503', tel: '3956', mail: 'zyliao' }],
  },
  {
    slug: 'pe', name: '体育教学部', place: '中区体育馆二层', tel: '3961', mail: 'tyb@nwst.edu.cn', hours: DAY,
    about: ['承担全校体育课程、体质健康测试和校运动队。体育馆9:00–22:00开放，羽毛球场提前一天中午12:00放号。', '伤病不能上体育课的，带校医院证明来办免修或改上保健课，不要直接不来。'],
    people: [{ role: '主任', name: '武建军', room: '体育馆 201', tel: '3962', mail: 'jjwu' }, { role: '体育（一）课程组', name: '仇大勇', room: '体育馆 203', tel: '3964', mail: 'dyqiu' }, { role: '体育（一）课程组', name: '康丽', room: '体育馆 203', tel: '3964', mail: 'lkang' }],
  },
  {
    slug: 'fl', name: '外语教学中心', place: '东区文科楼三层', tel: '3971', mail: 'wyzx@nwst.edu.cn', hours: DAY,
    about: ['承担全校大学英语和第二外语课程。入学分级考试A级的同学可以免修大学英语（一），学分照给。', '写作辅导室在三教3C308，周二、周四下午，一对一，每次半小时。带上打印好的稿子。'],
    people: [{ role: '主任', name: '倪雪', room: '文科楼 301', tel: '3972', mail: 'xni' }, { role: '大学英语（一）课程组', name: '冯婧', room: '文科楼 305', tel: '3974', mail: 'jfeng' }, { role: '写作辅导室', name: 'Daniel Hart', room: '3C308', tel: '3976', mail: 'dhart' }],
  },
  {
    slug: 'archive', name: '档案馆', place: '东区档案馆', tel: '2190', mail: 'dag@nwst.edu.cn', hours: '工作日 8:30–11:30、14:30–17:00',
    about: ['保管学校文书、人事、学籍和基建档案。查档室在二层，本人查学籍、成绩档案凭身份证，查别人的须公函。一层是校史陈列室，随便看。', '2018年8月以前撤并单位的代码和印模也在这里，还没有整理完，暂不提供查阅。'],
    people: [{ role: '馆长', name: '房学勤', room: '档案馆 201', tel: '2191', mail: 'xqfang' }],
  },
]

/** 成立、更名与撤并 */
export const MERGES: [string, string][] = [
  ['1996年5月', '化学系与材料科学研究室合并为化学与材料系，2003年改为学院。'],
  ['2003年6月', '数学系、物理系、化学与材料系、生命科学系改为学院。'],
  ['2009年9月', '力学与机械工程系、热科学系合并组建工程学院。'],
  ['2012年3月', '天文与地球物理系更名为地球与空间学院。'],
  ['2015年6月', '信息与系统联合实验中心并入信息学院。'],
  ['2019年7月', '由计算机学院、信息学院相关学科组建网络空间安全学院。'],
  ['2025年7月', '管理学院与人文社科系合并为管理与人文学院。'],
]
export const UNITS = [...SCHOOLS, ...OFFICES]
export const unitOf = (name: string) => UNITS.find((u) => u.name === name)
export const mailOf = (m: string) => (m.includes('@') ? m : `${m}@nwst.edu.cn`)
