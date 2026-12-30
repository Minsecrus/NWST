import type { Page } from '@/world/parts'
import { clockOf } from '@/world/time'
import { MODULES } from './software'

/** 文档正文：## 小标题，``` 代码，| 表格，`行内代码`，[链接](地址)，空行分段 */
export interface Doc {
  slug: string
  title: string
  body: string
}
export const DOCS: Doc[] = [
  { slug: '', title: '入门', body: `
从没用过集群的，照着做一遍，十分钟。

## 1. 开账号

在[账号页面](/account)写一句打算用来做什么。一个工作日内审核，开通以后发邮件。用户名是学号小写，密码与统一身份认证相同。

## 2. 写一个脚本

作业脚本就是普通的 shell 脚本，开头几行 #SBATCH 写清楚要多少资源：

\`\`\`
#!/bin/bash
#SBATCH -J hello          # 作业名
#SBATCH -p debug          # 分区
#SBATCH -n 4              # 进程数
#SBATCH -t 00:05:00       # 最长运行时间，到点强制结束
#SBATCH -o %x-%j.out      # 输出文件，%j 是作业号

srun hostname
\`\`\`

家目录里已经放了这个脚本，叫 hello.sh。

## 3. 交上去

在网页上[提交作业](/submit)，或者登录以后敲 \`sbatch hello.sh\`。拿到的数字是作业号。

debug 分区专门留给试程序用，一般马上就跑。

## 4. 看结果

在[我的作业](/mine)里点作业号，能看到状态和输出。输出文件也在[家目录](/files)里，这个例子里是四行同样的主机名。

跑通以后，把分区换成 cpu-epyc 或 gpu-a100，把时限改成实际需要的长度，就可以交正式的作业了。` },
  { slug: 'script', title: '作业脚本', body: `
第一行写 \`#!/bin/bash\`。#SBATCH 要写在第一条命令之前，写在后面的不起作用，也不报错。

| 写法 | 意思 | 不写时 |
| -J hello | 作业名 | 脚本的文件名 |
| -p debug | 分区 | cpu-epyc |
| -n 4 | 进程数 | 1 |
| -c 8 | 每个进程几个核 | 1 |
| -N 2 | 节点数 | 按核数算，放得下就一个 |
| -t 01:30:00 | 最长运行时间 | 1 小时 |
| --mem=16G | 每个节点的内存 | 每核 2 GB |
| --gres=gpu:1 | 每个节点几张卡 | 不用卡 |
| -o %x-%j.out | 输出文件 | slurm-作业号.out |
| --mail-type=END | 结束时发邮件，也可以写 BEGIN、FAIL、ALL | 不发 |

时间可以写成 \`分钟\`、\`时:分:秒\` 或 \`天-时:分:秒\`。

## 进程和线程

程序自己会开多线程的，用 -c。同一个程序要起很多份的，用 -n，再用 srun 启动：

\`\`\`
#SBATCH -n 4
srun ./pi 100000
\`\`\`

直接写 \`./pi 100000\` 只会起一份，另外三个核空着。

## 扫参数

几十个小任务不用交几十个作业，写一个循环：

\`\`\`
for n in 1000 10000 100000; do
    ./pi $n
done | tee sweep.txt
\`\`\`

作业数组没有开。` },
  { slug: 'partitions', title: '分区与上限', body: `
| 分区 | 每个节点 | 单个作业最长 | 用途 |
| debug | 64 核，256 GB，1 张 A100 | 30 分钟 | 试程序，每人同时一个作业 |
| cpu-epyc | 128 核，512 GB | 7 天 | 普通计算 |
| gpu-a100 | 64 核，1 TB，8 张 A100 | 2 天 | 要用 GPU 的 |
| legacy | 32 核，128 GB，CentOS 7 | 不限 | 只能在旧系统上跑的程序，要先登记 |

各分区现在忙不忙，看[节点](/nodes)。

## 每个人的上限

同时占用最多 64 个核、2 张卡，排队加运行最多 20 个作业。超过的会排着，原因写 QOSMaxCpuPerUserLimit，前面的结束了自己会跑。单个作业就超过上限的，提交时直接拒绝。

## 额度

新生账号每学期 2000 核时、40 卡时。用多少核乘以跑了多久，按实际运行时间算，排队不算。32 个核跑 10 小时是 320 核时。

不够用在[答疑](/ask)里说一声用在哪。` },
  { slug: 'queue', title: '排队与状态', body: `
先来先跑。前面的大作业在等资源时，后面放得下的小作业可以先插进去，所以时限写得越准越容易排上。一律填满两天的作业，通常排得最久。

## 为什么还在排

| 原因 | 意思 |
| Priority | 前面还有别的作业 |
| Resources | 轮到了，但空闲的核或卡还不够 |
| QOSMaxCpuPerUserLimit | 自己占的核到了上限 |
| QOSMaxGRESPerUser | 自己占的卡到了上限 |
| QOSMaxJobsPerUserLimit | debug 里已经有一个自己的作业 |

作业详情里有预计开始的时间，前面的作业提早结束，它也会提前。

## 结束以后

| 状态 | 意思 |
| COMPLETED | 正常结束，退出码 0 |
| FAILED | 脚本里最后一条命令返回了非 0 |
| TIMEOUT | 到了 -t 写的时间还没跑完，被终止 |
| CANCELLED | 自己撤掉了 |` },
  { slug: 'gpu', title: '用 GPU', body: `
两行都要写：

\`\`\`
#SBATCH -p gpu-a100
#SBATCH --gres=gpu:1
#SBATCH -c 8
\`\`\`

-c 8 是给数据加载用的，一张卡配 8 个核左右。

第一次用，先跑编好的示例，确认卡是通的：

\`\`\`
module load dl-examples
nvidia-smi
mnist_train --epochs 5 --lr 0.05
\`\`\`

把 --lr 改成 5 再跑一次，看看 loss 会变成什么。

debug 节点上也有一张卡，同样要写 --gres=gpu:1。只有几行输出的测试放在那里跑，不用跟别人抢。` },
  { slug: 'software', title: '软件', body: `
用 \`module load 名字\` 加载，写在作业脚本里、用到它之前。\`module avail\` 列出全部，\`module list\` 看已经加载了哪些。

| 模块 | 版本 | |
${MODULES.map((m) => `| ${m.name} | ${m.versions.join('、')} | ${m.what}。${m.use} |`).join('\n')}

不写版本时加载排在最前面的那个。缺什么软件，在[答疑](/ask)里提，写清楚名字、版本和哪门课要用。` },
  { slug: 'python', title: 'Python', body: `
系统自带的 python3 是 3.9。要新一点的：

\`\`\`
module load python/3.12
python primes.py 5000
\`\`\`

只有标准库。计算节点连不了外网，不能在作业里 pip install。

print 的内容写进输出文件。报错也在里面，从最后一行往上看：最后一行是错在哪，上面是走到那里的路。

[示例](/files?dir=/public/examples)里有两个能直接跑的：primes.py 筛素数，collatz.py 算 3n+1 并写出一个 csv。` },
  { slug: 'files', title: '文件', body: `
家目录 20 GB，登录节点和计算节点看到的是同一份。网页的[文件](/files)里可以新建、编辑、上传和下载。

/public/examples 是公共示例，只读，用之前复制一份：

\`\`\`
cp /public/examples/pi.c .
\`\`\`

自己电脑上编译的程序拿过来不能直接跑，在这里重新编译：

\`\`\`
gcc -Wall -O2 -o pi pi.c
\`\`\`

没有备份，删掉就没了。账号随学籍走，离校后保留三个月。` },
  { slug: 'terminal', title: '命令行', body: `
\`\`\`
ssh pb26xxxxxx@next.108.nwst.edu.cn
\`\`\`

校外先连校园 VPN。登录后所在的机器是登录节点，几百个人共用，只用来编辑文件、编译和提交作业。直接在上面跑计算的进程会被清掉。

从开物社的 [Freeshell](shell.lug.nwst.edu.cn) 也能敲 squeue、sinfo 看队列，账号开通后还能 sbatch。作业在这边跑，输出写在一〇八的家目录，不在 Freeshell 上。

| 命令 | 作用 |
| sbatch hello.sh | 提交，返回作业号 |
| squeue --me | 自己的作业。R 是在跑，PD 是在排队 |
| sinfo | 各分区的节点状态 |
| scontrol show job 作业号 | 作业的完整参数 |
| scancel 作业号 | 撤销 |
| scancel --me -t PD | 只撤销自己还在排队的 |
| sacct | 自己已经结束的作业 |

## 别人的作业

squeue 和网页[队列](/queue)里能看到所有人的作业，但别人的只有这几列。工作目录、命令行这些，要用提交它的账号执行 scontrol 才能看到：

\`\`\`
scontrol show job 186120
\`\`\`

输出里 WorkDir 是提交时所在的目录，Command 是实际运行的脚本，StdOut 是输出文件的位置。

## 节点状态

idle 是整台空着，mix 是用了一部分，alloc 是核用满了，drain 是在检修，不接新作业。` },
  { slug: 'errors', title: '作业出错了', body: `
先看输出文件的最后几行。

| 看到什么 | 多半是 |
| command not found | 没有 module load，或者命令敲错了 |
| No such file or directory | 文件不在提交时的目录里，或者程序没编译出来 |
| Permission denied | 脚本没有执行权限，\`chmod +x\` 一下 |
| Killed，退出码 137 | 内存超了，或者死循环 |
| Segmentation fault，退出码 139 | 数组越界或者用了空指针 |
| DUE TO TIME LIMIT | -t 写短了 |
| CUDA out of memory | 显存不够，把 batch 调小 |
| 输出文件都没有生成 | -o 指向的目录不存在，Slurm 不会替你建目录 |

提交时就被拒绝的：

| sbatch 说 | 改哪里 |
| This does not look like a batch script | 第一行要写 #!/bin/bash |
| invalid partition specified | 分区名写错了 |
| Requested time limit is invalid | 超过了分区允许的最长时间 |
| Requested node configuration is not available | 要的核或卡比一个节点还多 |
| QOSMaxCpuPerUserLimit | 一个作业就超过了 64 核 |

还是看不出来，把作业号发到[答疑](/ask)。` },
]
export const ABOUT = `
一〇八是一〇七的下一个数。

## 一〇七

1960 年，夏培肃主持设计的 107 机研制成功，这是我国第一台自行设计的通用电子数字计算机。它占地 60 平方米，用了 1280 只电子管，平均每秒运算 250 次，装在当时位于北京玉泉路的中国科学技术大学，供教学使用，也替别的单位算题。

那时全国能运行的电子计算机屈指可数。

## 加一

消息传到南梧是那年秋天，学校派了两个人去北京学习。他们回来以后，学校成立计算教研组，一共七个人，没有计算机，只有四台手摇计算机和从北京抄回来的几本油印讲义。

教研组要报一个编号，组长填了一〇八。一〇七已经有人做出来了，就接着往下数。

程序写在方格纸上，寄到北京排队上机，一来一回大约三个星期，改错一个数再等三个星期。组里一直想自己造一台，没有造成。后来教研组几度并入别的单位，编号也不用了。

## 一〇八

2023 年学校为本科生建算力平台，要起一个名字，几位退休教师提到了这个编号。用现在的写法是这样：

\`\`\`
int n = 107;
n++;
\`\`\`

如今 cpu-epyc 分区的一个核，一秒能做几十亿次运算。从提交到出结果，慢的时候还是要排几个小时的队。

平台对全体本科生开放，不收费，不需要导师签字。`

export interface News {
  id: string
  at: number
  title: string
  body: string
}
/** 新的在前。时间还没到的不显示 */
export const NEWS: News[] = [
  { id: '20260924', at: clockOf('2026-09-24 10:30'), title: '中秋、国庆期间的值班', body: `
9 月 25 日至 27 日、10 月 1 日至 7 日，机器照常运行，账号审核和答疑停。节前交的申请尽量当天处理完。

10 月 3 日 0:00 至 6:00 网信中心升级核心设备，网络会断两到三次。已经在跑的作业不受影响，登录节点上的会话会掉。要从校外传大文件的避开这一段。` },
  { id: '20260921', at: clockOf('2026-09-21 08:40'), title: 'gpu-a100 排队变长', body: `
实验室的论文季，最近几天 gpu-a100 基本占满。

debug 节点上那张卡白天很空，三十分钟以内的测试请放到那边。另外提醒一句，--gres=gpu:4 但只用一张卡的作业，上周我们找到了十一个，都已经联系本人改掉。` },
  { id: '20260918', at: clockOf('2026-09-18 10:40'), title: 'cpu-009 检修', body: `
cpu-009 报内存校验错误，10:21 起不再接新作业，原来在上面跑的两个作业已经跑完。内存条要从厂家寄，预计国庆后恢复。` },
  { id: '20260907', at: clockOf('2026-09-07 09:00'), title: '2026 级账号开始申请', body: `
新生不再批量开通，改成自己在[账号页面](/account)申请，写一句用途就行。去年批量开了一千八百个，一学期下来有一千五百个没有登录过。

课程统一要用的，由任课教师把课堂号发给我们，全班一起开。` },
  { id: '20260902', at: clockOf('2026-09-02 17:20'), title: 'legacy 分区九月暂停接新作业', body: `
学校的历史实验课资料归档迁移借用 legacy 分区，9 月 2 日夜里开始，预计 9 月底结束。已经在跑的作业不受影响，新的先不要交。` },
  { id: '20260820', at: clockOf('2026-08-20 11:00'), title: '软件更新', body: `
新增 python/3.12、gcc/13.2、gromacs/2024.3。python/3.8 已移除，写死了版本号的脚本请改。

示例目录换到 /public/examples，原来的 /public/demo 删掉了。` },
  { id: '20260629', at: clockOf('2026-06-29 15:00'), title: '清理毕业生家目录', body: `
2025 届同学的家目录 9 月 30 日清空，今年毕业的同学保留到 9 月底。没有备份，删了找不回来，请自己取走。` },
]

export interface Thread {
  id: string
  at: number
  who: string
  title: string
  body: string
  answers: { at: number; who: string; text: string }[]
}
const q = (id: string, at: string, who: string, title: string, body: string, ...answers: [string, string, string][]): Thread => ({ id, at: clockOf(at), who, title, body, answers: answers.map(([t, w, text]) => ({ at: clockOf(t), who: w, text })) })
/** 答疑里别人问过的。平台是答疑的人 */
export const THREADS: Thread[] = [
  q('q141', '2026-09-22 21:14', 'pb23110087', 'OpenMP 开了 16 个线程，和 1 个一样慢', '#pragma omp parallel for 写了，OMP_NUM_THREADS 也设了 16，时间没变。脚本里是 -n 16。',
    ['2026-09-23 08:35', '平台', '-n 16 是十六个进程，每个进程只给一个核，十六个线程挤在一个核上。改成 -n 1 -c 16。'], ['2026-09-23 09:02', 'pb23110087', '快了十三倍，谢谢。']),
  q('q140', '2026-09-21 16:02', 'pb24110063', '作业显示 COMPLETED，但是结果文件是空的', '跑了四个小时，退出码 0。',
    ['2026-09-21 16:40', '平台', '看了你的脚本，python 后面用了 & 放到后台，又没有写 wait。脚本一秒就走到头了，作业跟着结束。去掉 &。'], ['2026-09-21 16:44', 'pb24110063', '那四个小时是在排队。']),
  q('q139', '2026-09-20 22:31', 'pb24020155', '为什么我的作业预计时间一直往后推', '早上看是今天下午，现在变成明天早上了。',
    ['2026-09-21 08:20', '平台', '预计时间按别人写的时限算。前面有人的作业没有提早结束，就会往后挪；反过来也会往前。你这个作业要 64 核，凑一整块比较慢，能拆成两个 32 核的话会快很多。']),
  q('q138', '2026-09-18 15:47', 'pb25110032', 'gcc 编译好好的，srun 说 No such file or directory', '文件明明在那里，ls 能看到。',
    ['2026-09-18 16:10', '平台', '你在 Windows 上写的脚本，行尾多了一个看不见的回车符。用 dos2unix 处理一下，或者在网页的文件里重新存一遍。']),
  q('q137', '2026-09-17 11:25', 'pb26010112', '新生现在能申请吗，还是要等老师统一开', '程序设计课的老师说后半学期会用到。',
    ['2026-09-17 11:52', '平台', '现在就能申请，写一句想用来做什么。等课程统一开也行，不冲突。']),
  q('q136', '2026-09-15 19:08', 'pb23160031', '能不能在登录节点上跑一下，就五分钟', '真的就五分钟。',
    ['2026-09-16 08:31', '平台', '昨天晚上有十四个人同时这么想，登录节点卡了二十分钟。debug 分区不用排队，同样是五分钟。']),
  q('q135', '2026-09-11 14:20', 'pb24010208', '怎么让作业跑完了告诉我', '每次都忘了看。',
    ['2026-09-11 14:33', '平台', '加一行 #SBATCH --mail-type=END，邮件发到学号对应的校内邮箱。只想知道出没出错，写 FAIL。']),
  q('q134', '2026-09-08 20:55', 'pb25020077', '两个作业写同一个输出文件，内容混在一起了', '-o 写的是 result.out。',
    ['2026-09-09 08:26', '平台', '文件名里带上 %j，每个作业一个文件。']),
  q('q133', '2026-06-20 23:40', 'pb22110145', '毕业设计的数据怎么带走', '大概 60 GB，6 月 28 号离校。',
    ['2026-06-22 09:10', '平台', '拿一块硬盘来行政楼一层服务大厅，直接拷，半小时左右。家目录 20 GB 的上限你是怎么放下 60 GB 的？'], ['2026-06-22 09:31', 'pb22110145', '放在室友那里了。']),
]

const text = (s: string) => s.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/[`#|]/g, ' ').replace(/\s+/g, ' ').trim()
const SITE = 'next.108.nwst.edu.cn'
export const PAGES: Page[] = [
  ...DOCS.map((d) => ({ title: `一〇八 ${d.title}`, url: `${SITE}/docs${d.slug && '/' + d.slug}`, text: text(d.body) })),
  { title: '关于一〇八', url: `${SITE}/about`, text: text(ABOUT) },
  { title: '一〇八账号申请', url: `${SITE}/account`, text: '算力平台账号 核时 卡时 额度 用量' },
  ...NEWS.filter((n) => n.at < clockOf('2026-09-21 00:00') && n.id !== '20260902').map((n) => ({ title: `一〇八公告：${n.title}`, url: `${SITE}/news/${n.id}`, text: text(n.body) })),
]
