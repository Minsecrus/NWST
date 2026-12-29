// 自动玩家：开一个真的 Chrome，只用玩家能用的办法（点、敲、截屏、发消息），从开局玩到两个结局。
// 用法：node scripts/playthrough.mjs [地址，缺省 http://localhost:5178] [截图目录]
// 开发服务器上对话会加速；对着正式构建跑就是真实速度，约六分钟。
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'

const base = process.argv[2] ?? 'http://localhost:5178'
const shots = process.argv[3]
if (shots) mkdirSync(shots, { recursive: true })
const exe = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', `${process.env.LOCALAPPDATA}/Google/Chrome/Application/chrome.exe`, '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((p) => p && existsSync(p))
const dir = mkdtempSync(tmpdir() + '/play-')
const PORT = Number(process.env.PORT ?? 9333)
const chrome = spawn(exe, ['--headless=new', '--mute-audio', `--remote-debugging-port=${PORT}`, `--user-data-dir=${dir}`, '--no-first-run', '--window-size=1440,900', 'about:blank'], { stdio: 'ignore' })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const t0 = Date.now()
const log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(0).padStart(4) + 's', ...a)
const quit = async (code) => {
  chrome.kill()
  await sleep(400)
  try {
    rmSync(dir, { recursive: true, force: true })
  } catch {}
  process.exit(code)
}

let tab
for (let i = 0; i < 80 && !tab; i++) {
  await sleep(200)
  tab = (await fetch(`http://127.0.0.1:${PORT}/json`).then((r) => r.json()).catch(() => []))?.find((x) => x.type === 'page')
}
const ws = new WebSocket(tab.webSocketDebuggerUrl)
await new Promise((r) => (ws.onopen = r))
let id = 0
const waiting = new Map()
const errors = new Set()
ws.onmessage = (e) => {
  const m = JSON.parse(e.data)
  if (m.id) waiting.get(m.id)?.(m.result ?? m)
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.add(m.params.args.map((x) => x.description ?? x.value).join(' ').slice(0, 600))
  if (m.method === 'Runtime.exceptionThrown') errors.add((m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text).slice(0, 300))
}
const cdp = (method, params = {}) => new Promise((r) => (waiting.set(++id, r), ws.send(JSON.stringify({ id, method, params }))))
const js = async (expression) => {
  const r = await cdp('Runtime.evaluate', { expression: `(async()=>{${expression}})()`, awaitPromise: true, returnByValue: true, userGesture: true })
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? 'js')
  return r.result?.value
}
const page = `(document.querySelector('.page:not([hidden])')??document.body)`
const text = () => js(`return ${page}.innerText`)
const chat = () => js(`return document.querySelector('.chat .log')?.innerText??''`)
let slow = 1
let snaps = 0
const snap = async (name) => {
  if (!shots) return
  const r = await cdp('Page.captureScreenshot', { format: 'jpeg', quality: 80 })
  writeFileSync(`${shots}/${String(++snaps).padStart(2, '0')}-${name}.jpg`, Buffer.from(r.data, 'base64'))
}
/** 等到某个条件成立；等不到就是卡关 */
async function until(what, f, secs = 90) {
  // 正式构建里不能加速，等得久一些
  const end = Date.now() + secs * 1000 * slow
  while (Date.now() < end) {
    if (await f()) return
    await sleep(250)
  }
  await snap('卡在-' + what.slice(0, 12))
  log('卡住了：', what)
  log('页面：', (await text()).slice(0, 400).replace(/\n+/g, ' / '))
  log('校聊：', (await chat()).slice(-400).replace(/\n+/g, ' / '))
  if (errors.size) log('报错：', [...errors].join('\n'))
  await quit(1)
}
const heard = (words, secs) => until(`听到“${words}”`, async () => (await chat()).includes(words), secs)
const sees = (words, secs = 20) => until(`看到“${words}”`, async () => (await text()).includes(words), secs)

const key = async (k, code = k, vk = 0, mod = 0) => {
  for (const type of ['keyDown', 'keyUp']) await cdp('Input.dispatchKeyEvent', { type, key: k, code, windowsVirtualKeyCode: vk, modifiers: mod, ...(k === 'Enter' && type === 'keyDown' ? { text: '\r' } : {}) })
}
const enter = () => key('Enter', 'Enter', 13)
const type = (s) => cdp('Input.insertText', { text: s })
async function click(sel, words) {
  const at = await js(`const all=[...document.querySelectorAll(${JSON.stringify(sel)})].filter(e=>e.offsetParent!==null${words ? `&&e.textContent.includes(${JSON.stringify(words)})` : ''});const e=all[0];if(!e)return null;e.scrollIntoView({block:'center'});await new Promise(r=>setTimeout(r,60));const b=e.getBoundingClientRect();return [b.x+b.width/2,b.y+Math.min(b.height/2,20)]`)
  if (!at) {
    await snap('点不到')
    log('点不到', sel, words ?? '')
    log('页面：', (await text()).slice(0, 300).replace(/\n+/g, ' / '))
    await quit(1)
  }
  for (const t of ['mousePressed', 'mouseReleased']) await cdp('Input.dispatchMouseEvent', { type: t, button: 'left', clickCount: 1, x: at[0], y: at[1] })
  await sleep(120)
}
/** 在地址栏里敲网址 */
async function go(url, words) {
  await click('.addr')
  await type(url)
  await enter()
  await sleep(300)
  if (words) await sees(words)
  log('去', url)
}
const shoot = async () => {
  await click('.toolbar [aria-label="截屏"]')
  await sleep(150)
  // 头一次会弹出截屏记录，关掉它
  if (await js(`return !!document.querySelector('.drawer')`)) await click('.drawer [aria-label="关闭"]')
}
async function openChat(name) {
  if ((await js(`return document.querySelector('.chat h2')?.textContent??''`)).startsWith(name)) return
  if (await js(`return !!document.querySelector('.chat [aria-label="返回会话列表"]')`)) await click('.chat [aria-label="返回会话列表"]')
  if (await js(`return !!document.querySelector('.chat-nav')`)) await click('.chat-nav button', '消息')
  await until('会话 ' + name, () => js(`return [...document.querySelectorAll('.chat-list li button')].some(b=>b.textContent.includes(${JSON.stringify(name)}))`))
  await click('.chat-list li button', name)
}
async function say(name, words) {
  await openChat(name)
  await click('.chat form input')
  await type(words)
  await enter()
  log(name, '←', words)
}
async function send(name) {
  await openChat(name)
  await click('.chat form [aria-label="发送截屏或文件"]')
  await click('.chat .picker > button')
  log(name, '← [截屏]')
}
const show = async (name) => (await shoot(), await send(name))
/** 终端里敲一行 */
async function cmd(line, words, secs = 20) {
  await click('.page:not([hidden]) .term')
  await type(line)
  await enter()
  log('$', line)
  if (words) await sees(words, secs)
}

await cdp('Runtime.enable')
await cdp('Page.enable')
await cdp('Page.navigate', { url: base })
await until('开始页', () => js(`return !!document.querySelector('.start-act button')`), 40)
await snap('开始页')
await click('.start-act button', '开始')
await js(`if(window.__nwst)__nwst.speed.factor=0.12;return 1`)

slow = (await js(`return !!window.__nwst`)) ? 1 : 5
log('—— 第一幕')
await sees('CS1000A.00')
await click('.page td a', 'CS1000A.00')
await sees('退课')
await click('.page button', '退课')
await sleep(1500)
await click('.page button', '退课')
await sees('同步日志')
await click('.page summary', '同步日志')
await sees('011400')
await go('teahouse.nwst.edu.cn', 'CS1000A.00')
await click('.page a', 'CS1000A.00')
await sees('加入群聊')
await click('.page button', '加入群聊')
await heard('哪步卡住了')
await go('learn.nwst.edu.cn/course/CS1000A.00', '讨论')
await click('.page .learn-reply textarea')
await type('我也有这门课，群号 884102')
await click('.page .learn-reply button', '回复')
await openChat('4102 退课群')
await heard('沈念加入了群聊')
await heard('截个图发群里')
await go('rate.nwst.edu.cn/?q=011400', '控制论与校园系统反馈实验')
await show('4102 退课群')
await heard('效率好高', 150)
await snap('第一幕结束')

log('—— 第二幕')
await go('learn.nwst.edu.cn/archive?year=2014&code=011400', '011400')
await go('lug.nwst.edu.cn/servers-log?year=2014', '中区无线普查')
await click('.page a', '中区无线普查')
await sees('RSSI')
await go('tools.lug.nwst.edu.cn/coverage', '半径')
const cells = { P0: '-40', n: '2.8', 'AP1 E': '258', 'AP1 N': '72', 'AP1 RSSI': '-62', 'AP2 E': '244', 'AP2 N': '81', 'AP2 RSSI': '-71', 'AP3 E': '246', 'AP3 N': '49', 'AP3 RSSI': '-78' }
for (const [k, v] of Object.entries(cells)) {
  await click(`.page input[aria-label="${k}"]`)
  await type(v)
}
await show('4102 退课群')
await heard('格号是多少')
await say('4102 退课群', '应该是 M列04行')
await heard('学校的能耗是公开的', 150)
await snap('铭牌')
await go('git.lug.nwst.edu.cn/cy_ops/cs1002a-lab', 'eof-4102')
if (await js(`const b=[...${page}.querySelectorAll('select')].find(x=>x.textContent.includes('eof-4102'));if(!b)return false;b.value=[...b.options].find(o=>o.textContent.includes('eof-4102')).value;b.dispatchEvent(new Event('change',{bubbles:true}));return true`));
else await click('.page a', 'eof-4102')
await sees('.override_letter.asc')
await click('.page a', '.override_letter.asc')
await sees('BEGIN PGP MESSAGE')
await go('git.lug.nwst.edu.cn/cy_ops/cs1002a-lab/commits/main', 'lab3: update handout')
await js(`[...document.querySelectorAll('.page:not([hidden]) a')].find(a=>a.textContent.trim()==='lab3: update handout').click();return 1`)
await sees('ops/b4-notes.md')
await click('.page a', 'ops/b4-notes.md')
await until('备忘算看到了', async () => (await text()).includes('ops_key'))
await openChat('4102 退课群')
await heard('种子末四位是什么', 150)
await go('learn.nwst.edu.cn/course/CS1000A.00/lab0', '你的接入配置')
await js(`document.querySelector('.learn-sheet').scrollIntoView();return 1`)
await say('4102 退课群', '7C8E')
await heard('二比二')
await show('4102 退课群')
await heard('怕你们周四晚上白跑一趟', 120)
await snap('对账')

log('—— 第三幕')
await go('10.4.0.2:4102', 'login:')
for (const [s, next] of [['svc_teach_old', 'vlan:'], ['VLAN-404', 'seed:'], ['0114-M04-7C3E', 'ops_key:'], ['d04-ops-9f3a71cce20b', '$']]) await cmd(s, next)
await openChat('沈念')
await heard('别发群里')
for (const [line, words, reply] of [
  ['cat /srv/b4/roster.txt', 'agent0', '不意外'],
  ['cat /srv/b4/protocol-v2014.10.txt', '促成到课', '她不想让我们签到'],
  ['clear', '', ''],
  ['tail /var/log/d04/r3_watch.log', 'user unknown', '她以为他还在下面'],
]) {
  await cmd(line, words)
  await sleep(400)
  if (reply) (await show('沈念'), await heard(reply))
}
await openChat('三个人')
await heard('我们都不去会怎么样', 120)
await cmd('cat /srv/b4/queue/next_batch.txt', '2026')
await sleep(400)
await show('三个人')
await heard('我今晚先练一下怎么开口', 120)
await heard('到了说一声', 180)
await snap('出发前')

async function basement(choice) {
  await sees('处置>', 60)
  log('处置', choice)
  await click('.tab-new')
  await go('10.4.0.2:4102', '控制台在另一个标签页里')
  await click('.page button', '切换过去')
  await sees('处置>')
  await cmd(choice, choice)
  await cmd(choice, 'exit')
  await cmd('exit')
  await until('回到地面', async () => (await js(`return document.querySelector('.chat h2')?.textContent??''`)).startsWith('许清和'), 90)
  await heard('出来了吗')
  await say('许清和', '出来了，三个人都出来了')
  await heard(choice === 'HALT' ? '该账号已注销' : '已归档')
  await openChat('三个人')
  await heard('跑。', 60)
  const once = (await chat()).split('跑。').length - 1
  if (once !== 1) (log('同一句话说了', once, '遍'), await quit(1))
  await until('课后页', async () => (await text()).includes('课后'), 60)
  await snap('结局-' + choice)
  log('结局', choice, '走完')
}

log('—— 第四幕')
await say('三个人', '我到了')
await until('下井', () => js(`return !!document.querySelector('.page:not([hidden]) .term')&&document.querySelector('.sysbar').textContent.includes('10.4.1.22')`), 120)
await sees('点名', 60)
await until('轮到我', async () => (await text()).includes('答“到”'), 60)
await cmd('到', '实到 4', 40)
await until('可以仲裁', async () => (await text()).includes('b4ctl --quorum-halt'), 60)
await cmd('b4ctl --quorum-halt', '仲裁驳回')
await cmd('b4ctl checkout', '补录离场')
await cmd('b4ctl --quorum-halt', '未离场 1')
await until('沈念递来记录', async () => (await text()).includes('刚传到 /media/clips'), 60)
await cmd('b4ctl checkout --evidence /media/clips/servers-log-20141115-0110.txt', '出 4')
await snap('在场3')
await until('她答话', async () => (await text()).includes('我问了很久'), 60)
await cmd('b4ctl --quorum-halt', '处置权移交 4102')
await until('两个人的意见', async () => (await text()).includes('我俩都行'), 60)
await cmd('OVERRIDE')
await sees('学弟，或者学妹', 40)
await snap('留信')
await js(`[...document.querySelectorAll('.tab')].find(t=>t.textContent.trim()==='4102').dispatchEvent(new MouseEvent('mousedown',{bubbles:true,button:0}));return 1`)
await sleep(500)
await basement('HALT')
await click('.page button', '回到处置之前')
await until('开始页', () => js(`return !!document.querySelector('.start-act button')`), 30)
await js(`if(window.__nwst)__nwst.speed.factor=0.12;return 1`)
await click('.start-act button', '继续')
await basement('PASS')
await go('jw.nwst.edu.cn/timetable', '通过（P）')
if (errors.size) log('过程中页面报过错：\n' + [...errors].join('\n---\n'))
log(errors.size ? '走完了，但有报错' : '两个结局都走通，没有卡住，没有报错')
await quit(errors.size ? 2 : 0)
