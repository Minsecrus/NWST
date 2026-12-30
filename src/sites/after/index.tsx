import { useTitle } from '@/kernel/site'
import { replaceSave, useGame } from '@/kernel/store'
import { NetError } from '@/shell/NetError'
import '@/styles/modern.css'
import './after.css'

const NOTES: [string, string][] = [
  ['提交过的密钥删不掉', '陈屿三分钟就 revert 了，内容仍在历史里。真的泄露了密钥，要做的是立刻作废它，而不是撤回提交。'],
  ['哈希只能告诉你“不一样”', '两份《清场报告》的 SHA-256 不同，只说明有一份不是原样。谁改的、为什么改，要靠审计记录和文件属性。'],
  ['先看时区，再看时间', '电表写的是 16:30 UTC，北京时间是第二天 00:30。跨系统排查时，先把所有时间换到同一个时区。'],
  ['四个人里有一个说谎', '四人、一个说谎者，正好卡在拜占庭容错 N ≥ 3f + 1 的下界上，一轮举手表决会得到二比二。让每个人拿出无法伪造的原图，相当于给消息签名；剩下三份再取多数，就是三模冗余。'],
  ['错的可能是自己的屏幕', '最难推翻的错值，是你自己看到的那一个，尤其当还有人附和你。'],
  ['信号强度就是距离', 'RSSI(d) = P0 − 10·n·log₁₀(d)。三个已知位置的基站，足够在地图上圈出一格。'],
  ['说得流畅，不等于是现在的事', '许清和没有编造那两张照片。她检索到的是 2014 年的资料，然后把它说成了今天中午。'],
  ['squeue 与 scontrol', '公共队列能看到谁在跑什么；命令行和工作目录，要用提交者的身份执行 scontrol show job 才看得到。'],
  ['点开头的文件', 'ls 默认不列出 .override_letter.asc 这样的文件，要用 ls -a。陈屿没有把信藏起来，只是没有放在门口。'],
  ['先看网址，再看内容', '9 月 16 日那封“邮箱停用”是网信中心的演练，发件域名是 nwst-mail.com。写得再像，域名也改不了。'],
  ['O231', '中图法里 O 是数理科学，O23 是控制论、信息论，O231 是控制论。旧书不在架上时，看馆藏状态有没有写密集书库。'],
]
/** 真的开发者工具里放着的东西 */
const PANELS: [string, string][] = [
  ['控制台', '印着开物社的社徽。敲 nwlug_help() 和 d04_diag() 有回应。'],
  ['元素', '课表上那一格带着 data-legacy-ref="011400"，旁边有一条 2018 年 8 月留下的迁移注释。'],
  ['网络', '点退课和打开《实验 0》都是真的请求，响应头里有 X-Legacy-Course 和 X-D04-Observation-Slot。'],
  ['应用程序', '打开《实验 0》以后，Cookie 里多了 nwst_uid 和 d04_lab_slot=A。你从那时起就在 A 组。'],
  ['源代码', '全部源码都在，没有混淆。封存档案的正文是加密的，要用通关时的那把钥匙才打得开。'],
]
const LINKS: [string, string, string][] = [
  ['Linux 101', 'https://101.lug.ustc.edu.cn', '中国科大 LUG 编写的 Linux 入门讲义'],
  ['Hackergame', 'https://hack.lug.ustc.edu.cn', '每年秋天的信息安全新手赛，题解全部公开'],
  ['Slurm 文档', 'https://slurm.schedmd.com/documentation.html', '集群作业调度系统的官方手册'],
  ['Pro Git', 'https://git-scm.com/book/zh/v2', '第 10 章讲对象库，看完就知道为什么删不掉'],
]
const BOOKS = [
  '艾什比：《控制论导论》，张理京译，科学出版社，1965。原著 W. Ross Ashby, An Introduction to Cybernetics, 1956。',
  'Norbert Wiener, Cybernetics: or Control and Communication in the Animal and the Machine, MIT Press, 1948.',
  'Yale N. Patt, Sanjay J. Patel, Introduction to Computing Systems.',
  'L. Lamport, R. Shostak, M. Pease, The Byzantine Generals Problem, 1982.',
  'FIPS 180-4, Secure Hash Standard. RFC 2324（418）。RFC 7725（451）。',
]

export default function After() {
  useTitle('课后')
  const ending = useGame((s) => s.flags.ending)
  const read = useGame((s) => !!s.flags.letterRead)
  if (!ending) return <NetError kind="dns" host="课后" />
  const back = () => {
    const before = localStorage.getItem('nwst-before')
    if (before) replaceSave(before)
  }
  return (
    <div className="m after">
      <main className="m-main narrow">
        <h1>课后</h1>
        <dl>
          {NOTES.map(([t, d]) => (
            <div key={t}>
              <dt>{t}</dt>
              <dd>{d}</dd>
            </div>
          ))}
        </dl>
        <h2>F12 里还有</h2>
        <dl className="panels">
          {PANELS.map(([t, d]) => (
            <div key={t}>
              <dt>{t}</dt>
              <dd>{d}</dd>
            </div>
          ))}
        </dl>
        <h2>还想接着玩</h2>
        <ul>
          {LINKS.map(([n, u, d]) => (
            <li key={u}>
              <a href={u} target="_blank" rel="noreferrer">{n}</a>
              {d}
            </li>
          ))}
        </ul>
        <h2>参考</h2>
        <ul className="refs">
          {BOOKS.map((b) => (
            <li key={b}>{b}</li>
          ))}
        </ul>
        <p>一〇八算力平台的名字是 107 加一，致敬夏培肃先生主持研制的 107 机，我国第一台自主设计的通用电子计算机。</p>
        <p>谢谢所有维护镜像站、写避坑指南、整理旧讲义的学生社团志愿者。</p>
        <div className="after-act">
          {localStorage.getItem('nwst-before') && <button className="btn" onClick={back}>回到处置之前</button>}
          {!read && <span>陈屿毕业那天，还往 cs1002a-lab 里推过一样东西。</span>}
        </div>
      </main>
    </div>
  )
}
