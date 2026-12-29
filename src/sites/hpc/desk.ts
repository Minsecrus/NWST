/** 平台只有两个人管答疑，按问的是什么回。mins 是办公时间里过多少分钟 */
const TOPICS: [RegExp, number, string][] = [
  [/184209|svc_teach|sync_cs|legacy|历史|旧系统|centos/i, 95, 'legacy 分区这学期借给学校的历史课程归档迁移用，作业是迁移组提交的，参数只有提交的账号看得到，我们也不经手内容。\n\n预计 9 月底迁完。这期间这个分区不接新作业，你有只能在 CentOS 7 上跑的程序，写清楚是什么软件，我们另想办法。'],
  [/账号|申请|开通|登录|密码|permission denied/i, 40, '账号在[账号页面](next.108.nwst.edu.cn/account)申请，一个工作日内审核，开通以后会发邮件。用户名是学号小写，密码与统一身份认证相同，改密码也在那边改。\n\n开通前可以先看[入门](next.108.nwst.edu.cn/docs)，把脚本写好。'],
  [/机时|核时|卡时|配额|quota|不够用|加.{0,3}时/i, 70, '额度可以加。回这封信写三样东西：什么课或者什么项目，大概要跑多少个作业，一个作业多少核、多久。\n\n一次加 2000 核时起，不用签字。先看一眼[用量](next.108.nwst.edu.cn/account)，把申请的时限和核数写准，往往就够了。'],
  [/numpy|torch|pandas|pip|conda|装.{0,6}(包|库|软件)|module/i, 60, '公共的 python/3.12 只带标准库。计算节点连不了外网，不能在作业里 pip install。\n\n要用别的软件，告诉我们名字、版本、哪门课要用。课程统一要的我们装成模块，一般两三天。已经有的在[软件](next.108.nwst.edu.cn/docs/software)里。'],
  [/排队|排.{0,4}久|priority|resources|pending|一直.{0,3}pd|不跑/i, 45, '先看排队原因。Priority 是前面有人，Resources 是轮到了但还没有空出来的核或卡，都只能等。\n\n想早点跑，把时限写短，写准。一律填满两天的作业插不进空档。只是试一下程序的，交到 debug，三十分钟以内基本不用排。'],
  [/oom|内存|killed|137/i, 50, '退出码 137 是被系统终止的，一般是内存超了，或者死循环一直不停。\n\n内存不够就加 --mem。先在 debug 里跑个小规模的，看看实际用了多少再放大。'],
  [/gpu|显卡|cuda|a100/i, 55, '用卡要写两行：-p gpu-a100 和 --gres=gpu:1。每人同时最多两张。\n\n程序里看不到卡，先在作业里加一行 nvidia-smi。显示 No devices were found，就是忘了写 --gres。'],
  [/报错|error|失败|failed|没有输出|command not found/i, 45, '光看这句看不出来。把作业号发来，或者把输出文件最后二十行贴上来。\n\n大多数是三种：没有 module load；-o 写的目录不存在；程序在自己电脑上编译的，拿过来不能直接跑，要在节点上重新编译。'],
  [/传文件|上传|下载|scp|sftp/i, 40, '网页上的[文件](next.108.nwst.edu.cn/files)可以直接传，也能下载。大的用 scp。家目录 20 GB，放满了作业写不出输出，会直接失败。'],
  [/毕业|离校|保留/i, 80, '账号跟着学籍走，离校后保留三个月，到期清空。重要的东西自己提前拿走，我们没有备份。'],
]
export function reply(title: string, body: string): { text: string; mins: number } {
  const s = `${title}\n${body}`
  const hit = TOPICS.find(([re]) => re.test(s))
  if (hit) return { mins: hit[1], text: hit[2] }
  if (/谢|好的|解决了|可以了/.test(s) && s.length < 40) return { mins: 30, text: '好。' }
  return { mins: 120, text: '收到。写得再具体一点会快很多：哪个作业号，期望是什么，实际是什么，输出文件最后几行贴上来。\n\n急的话来网络信息中心，东区行政楼一层服务大厅，工作日都有人。' }
}
