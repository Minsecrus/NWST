# 源码约定

玩家坐在陆行舟的电脑前，看到的是一个模拟浏览器和右侧的校聊。每个站点是 `src/sites/<名字>/` 下的一个 React 组件。

## 界面规则（最重要）

每放一个元素之前，先问：**一个真实的读者为什么需要它？** 答不上来就不放。默认答案是不放。

不要出现：

- 标题上方的小标签、标题下方的一句话介绍、口号、欢迎语、功能说明。
- 状态标识、彩色小药丸、圆点、徽章。确实要表达状态时，用正文里的一个词。
- 重复信息：标签页、站名、导航、标题、正文，同一件事只说一次。列表里每行都一样的字段直接删掉。
- “共 N 条”“最后更新于”“数据来源”“加载完成”“暂无更多”、版权页脚、联系方式页脚、返回顶部。
- 用 `·` 串起来的一排小字。帖子需要作者和时间，那就只写作者和时间。
- 给玩家的提示：“点击查看”“线索”“可截屏”。界面里的字只能是这个网站的开发者会写的字。
- 表情符号当图标，装饰性图标，卡片套卡片，每块内容都加边框圆角阴影。
- 套话和凑数内容。五十个帖子要像五十个人写的，不是一个模板换名词。

字号不小于 13px。层级靠字号、字重和留白，不靠颜色和线框。

## 年代

同一年代的站点必须看起来出自同一批人之手，直接用现成骨架，不另起风格：

| 年代 | 骨架 | 用于 |
| :--- | :--- | :--- |
| 2026 学生平台 | `<Modern>`（`ui/modern.tsx`，`styles/modern.css`）：一条色带、一张白纸，只换 `accent`；`hero` 接在色带下面，`bare` 去掉白纸 | teahouse rate learn hpc llm mail so |
| 2026 社团技术站 | `<Modern geek>`，accent 用缺省绿 | lug git tools mirrors freeshell |
| 2010–2018 行政系统 | `<Legacy>`（`ui/legacy.tsx`，`styles/legacy.css`）：校徽页头、居中版心、14px 宋体、细线表格 | jw nic campus lib www |
| 2014 地下终端 | `<Terminal era="2014">` | 10.4.0.2、4102 |
| 纸面公文与旧书 | `<Desk><Paper>`（`ui/doc.tsx`） | 封存令、清场报告 |

每个站在 `ui/logo.tsx` 里有一个自己的图标，用在书签栏和标签页上，18px 下要认得出。

骨架不够用时在自己站点里写 `<站名>.css`，选择器加站点前缀。不要改 `styles/` 和 `ui/`。

内容区宽度在 640–1100px 之间变化（右侧校聊会占掉一块），两端都要能看。

## 站点接口

默认导出一个无 props 组件：

```tsx
import { A, useSite, useTitle, usePageShot, useSeen, useFlag, useClue } from '@/kernel/site'

export default function Site() {
  const { path, query, go } = useSite()   // path 形如 '/course/CS1000A.00'，query 是 URLSearchParams
  ...
}
```

- 站内外跳转都用 `<A href>`：`/abs`、`?q=`、`lug.nwst.edu.cn/history/staff` 都行。搜索要进地址栏（`go('?q=...')`），这样能后退。
- `useTitle('...')` 设标签页标题，每个页面都要设，短，具体。
- `usePageShot({ title, lines, tag?, file?, student? })` 登记玩家按下截屏时会截到的内容：`lines` 是这一页最关键的几行原文，按页面上的样子写。每个有内容的页面都登记；每个页面同时只登记一个。
- `useSeen('线索名', 条件)`：玩家真的看到那块内容时标记。
- `useFlag('名字')` 读剧情状态。玩家的操作记流水账（见下），不要再用 `flag` 存。
- 游戏内时间：`useGame(s => s.clock)` 配合 `@/kernel/clock`。剧情从 2026-09-21（周一）09:40 到 09-24（周四）21:08。09-25 是中秋。
- 编号、人名、参数一律从 `@/kernel/facts` 引入，不要手写。
- 未知路径给出这个网站会给的“找不到页面”，一句话即可。

## 每个站都是能用的系统

玩家能看见的每个按钮、每个入口，都要真的能办成事，而且办完有后果、留得下来。判断标准：**换成真的学生来办这件事，走得通吗？**

### 流水账

玩家做过的每件有后果的事，都记成一笔，只增不改（`src/world/ledger.ts`，存在存档的 `acts` 里）。站点不存“当前状态”，每次从 **基础数据 + 流水账 + 当前时间** 推出来。

```ts
// src/sites/lib/world.ts —— 本站对外的那一面。进首屏，只写纯函数，不要静态引入大数据
import { of, type World } from '@/world/ledger'
import { addr } from '@/world/mail'
import { ME } from '@/world/me'
import type { Part } from '@/world/parts'

declare module '@/world/ledger' {
  interface ActMap {
    'lib.renew': { copy: string; title: string }   // 键名加站点前缀；带上显示要用的文字，别的站才不用加载你的数据
  }
}
export function loans(w: World) { /* 基础借阅 + 流水账 → 此刻在借的书 */ }
export default {
  mails: (w) => of(w, 'lib.renew').map((a) => ({ id: 'lib.renew.' + a.id, at: a.at, from: addr('图书馆', 'lib'), to: ME.mail, subject: `续借成功：${a.title}`, body: '…' })),
} satisfies Part
```

```tsx
// 页面里
const w = useWorld()
<button onClick={() => act('lib.renew', { copy, title })}>续借</button>
```

- `act(k, data)` 记一笔并过一分钟；`of(w, ...kinds)` 取账；`useWorld()` 订阅；`worldNow()` 取当下。
- **时间会跳。** 剧情把时钟从周一上午一路推到周四晚上。凡是真实世界要等的事（审核、派单、批改、回信、预约到书），都用“`at` 在将来”来表达，时间一到自己就出现。老师和办事员按办公时间回复，用 `office(at, 分钟)`；同学几分钟到几小时。玩家在同一段剧情里时钟每翻一页只走一分钟，所以**立刻要有一个可见的结果**（“已提交，待审核”），不能让人干等。
- 同一封邮件、同一条通知的 `id` 必须稳定，由触发它的那笔账推出来。
- `Part` 里还有：`answer`（有人给你管的邮箱写信时怎么回）、`txns`（一卡通流水）、`beats`（支线对白，由玩家的操作触发，口吻照 `03-characters.md`，不碰主线状态）、`pages`（校内搜索收录的页面，动态引入数据；**推进主线的关键页面不要收录**）。
- 我是谁：`src/world/me.ts`。我选了什么课：`taken(w)`（`src/world/courses.ts`）。下载文件：`saveFile(...)`（`src/world/files.ts`），会出现在浏览器的“下载内容”里，发邮件、交作业时可以选它当附件。时间换算：`src/world/time.ts`。
- 需要用户确认的危险操作（退课、删除、取消预约）在页面里就地确认，不要用 `window.confirm`。
- 每个站的 `world.ts` 和关键推导都要有测试（`<站>/world.test.ts`）：账记下去、时间跳过去，状态对不对。

### 不能动的

主线的线索名、截屏标记、谜题数据、剧情文案不能变；加功能不能让主线多出捷径，也不能让玩家以为某个支线是必须做的。站外找不到的东西不要在文案里提。

## 单站预览

开发服务器已在 5178 端口运行，不要另开。

`http://localhost:5178/?only=jw.nwst.edu.cn/timetable&clues=receipt&flags=lab0,drop:2&clock=1170`

`only` 模式不读写存档，可以多开互不影响。`clock` 是从周一 00:00 起的分钟数。

## 线索与截屏标记

`tag` 供剧情识别截屏内容，`clue` 供剧情判断玩家见过什么。名字不能改。

| 页面 | clue | tag |
| :--- | :--- | :--- |
| jw 退课回执（展开日志后） | `receipt` | `receipt` |
| rate 011400 | `course2014` | `course2014` |
| teahouse zero_index 旧帖 | `zeroindex` | `zeroindex` |
| teahouse 消失地标图鉴 | `lou228` | `lou228` |
| learn 2014 作业归档 | `ip2014` | `ip2014` |
| learn 实验 0 | `lab0` | `lab0` |
| lug 历届负责人 | `staff` | `staff` |
| lug 黑板报 2014 无线普查 | `survey` | `survey` |
| lug 黑板报 2014-11-15 | `board0110` | `board0110`，`file` 用 `BOARD_LINE.file` |
| tools 画出三个正确的圆 | `circles` | `plot` |
| campus 总平图（看到 2009 图层） | `map2009` | `map` |
| campus 能耗，4 号排风亭支路 | `energy` | `energy` |
| campus 风机异响工单 | `ticket` | `ticket` |
| hpc 队列里看到 184209 | `job` | `job` |
| nic 子网表 | `subnet` | `subnet` |
| lib 1965 年《控制论导论》 | `opac` | `opac` |
| git 被撤回的运维备忘 | `memo` | `memo` |
| git / freeshell 看到留信密文 | `letter` | `letter` |
