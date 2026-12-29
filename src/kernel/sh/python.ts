// python3 命令。解释器与一〇八共用（sites/hpc/py.ts），它一口气跑到底，不会停下来等。
// 这里补上终端才有的事：向键盘要输入、真的睡、Ctrl+C、>>>。
// 办法是记下每段输出发生在第几秒，要输入时停住，拿到以后从头再跑一遍，前面打过的跳过；
// 时间和随机数的种子固定，所以每一遍都一样。
import type { PyHost } from '@/sites/hpc/py'
import { execute } from './cc'
import { contents } from './build'
import { hex, sha256 } from './digest'
import { md5 } from './files'
import type { Ctx, ShellImpl } from './shell'
import { Interrupt } from './tty'
import { sha1 } from '../git/object'
import { byteLength } from './vfs'

class Wait {
  constructor(public why: 'input' | 'time') {}
}
const VERSION = '3.11.2'
const utf8 = new TextEncoder()

/** 解释器自己没有的模块，用 Python 写。读 "\\0名字:参数" 这样的假文件就是在叫下面的 native */
const LIB: Record<string, string> = {
  hashlib: `
class _Hash:
    def __init__(self, name, data):
        self.name = name
        self._d = data
    def update(self, data):
        self._d += data
    def hexdigest(self):
        with open("\\0" + self.name + ":" + self._d) as f:
            return f.read()
def sha256(data=""):
    return _Hash("sha256", data)
def sha1(data=""):
    return _Hash("sha1", data)
def md5(data=""):
    return _Hash("md5", data)
def new(name, data=""):
    return _Hash(name, data)
`,
  subprocess: `
import json as _json
class TimeoutExpired(Exception):
    pass
class CalledProcessError(Exception):
    pass
class CompletedProcess:
    def __init__(self, args, r):
        self.args = args
        self.returncode = r["code"]
        self.stdout = r["out"]
        self.stderr = r["err"]
def run(args, input="", capture_output=False, text=False, timeout=None, check=False, shell=False, stdout=None, stderr=None):
    if isinstance(args, str):
        args = args.split()
    with open("\\0run:" + _json.dumps({"args": args, "input": input or ""})) as f:
        r = _json.loads(f.read())
    if r["code"] == -1:
        raise FileNotFoundError("[Errno 2] No such file or directory: '" + args[0] + "'")
    if r["code"] == 137 and timeout is not None:
        raise TimeoutExpired("Command '" + str(args) + "' timed out after " + str(timeout) + " seconds")
    p = CompletedProcess(args, r)
    if not capture_output and stdout is None:
        print(p.stdout, end="")
        p.stdout = None
    if check and p.returncode:
        raise CalledProcessError("Command '" + str(args) + "' returned non-zero exit status " + str(p.returncode) + ".")
    return p
def check_output(args, input="", text=False, timeout=None):
    return run(args, input=input, capture_output=True, timeout=timeout, check=True).stdout
PIPE = -1
DEVNULL = -3
`,
  re: `
import json as _json
I = IGNORECASE = 2
M = MULTILINE = 8
S = DOTALL = 16
class Match:
    def __init__(self, m):
        self._m = m
        self.string = m["s"]
    def group(self, *n):
        if len(n) == 0:
            return self._m["g"][0]
        if len(n) == 1:
            return self._m["n"][n[0]] if isinstance(n[0], str) else self._m["g"][n[0]]
        return tuple([self.group(i) for i in n])
    def groups(self):
        return tuple(self._m["g"][1:])
    def groupdict(self):
        return self._m["n"]
    def start(self):
        return self._m["i"]
    def end(self):
        return self._m["i"] + len(self._m["g"][0])
    def span(self):
        return (self.start(), self.end())
def _all(p, s, flags):
    if isinstance(p, Pattern):
        flags = p.flags
        p = p.pattern
    with open("\\0re:" + _json.dumps({"p": p, "s": s, "f": flags})) as f:
        r = _json.loads(f.read())
    if "error" in r:
        raise ValueError(r["error"])
    return [Match(m) for m in r["all"]]
class Pattern:
    def __init__(self, p, flags):
        self.pattern = p
        self.flags = flags
    def findall(self, s):
        return findall(self, s)
    def search(self, s):
        return search(self, s)
    def match(self, s):
        return match(self, s)
    def fullmatch(self, s):
        return fullmatch(self, s)
    def sub(self, r, s, count=0):
        return sub(self, r, s, count)
    def split(self, s):
        return split(self, s)
    def finditer(self, s):
        return finditer(self, s)
def compile(p, flags=0):
    return Pattern(p, flags)
def finditer(p, s, flags=0):
    return _all(p, s, flags)
def findall(p, s, flags=0):
    out = []
    for m in _all(p, s, flags):
        g = m.groups()
        out.append(m.group() if len(g) == 0 else g[0] if len(g) == 1 else g)
    return out
def search(p, s, flags=0):
    a = _all(p, s, flags)
    return a[0] if a else None
def match(p, s, flags=0):
    a = _all(p, s, flags)
    return a[0] if a and a[0].start() == 0 else None
def fullmatch(p, s, flags=0):
    a = _all(p, s, flags)
    return a[0] if a and a[0].span() == (0, len(s)) else None
def sub(p, r, s, count=0, flags=0):
    out = ""
    at = 0
    n = 0
    for m in _all(p, s, flags):
        if count and n >= count:
            break
        if isinstance(r, str):
            t = r
            for i in range(len(m.groups()), -1, -1):
                t = t.replace("\\\\" + str(i), m.group(i) or "").replace("\\\\g<" + str(i) + ">", m.group(i) or "")
        else:
            t = r(m)
        out += s[at:m.start()] + t
        at = m.end()
        n += 1
    return out + s[at:]
def split(p, s, maxsplit=0, flags=0):
    out = []
    at = 0
    for m in _all(p, s, flags):
        if maxsplit and len(out) >= maxsplit:
            break
        out.append(s[at:m.start()])
        at = m.end()
    out.append(s[at:])
    return out
`,
  datetime: `
import time as _time
_DAYS = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334]
_WD = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
_MN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
MINYEAR = 1
MAXYEAR = 9999
def _leap(y):
    return y % 4 == 0 and (y % 100 != 0 or y % 400 == 0)
def _ord(y, m, d):
    p = y - 1
    return p * 365 + p // 4 - p // 100 + p // 400 + _DAYS[m - 1] + (1 if m > 2 and _leap(y) else 0) + d
def _ymd(n):
    y = n // 366 + 1
    while _ord(y + 1, 1, 1) <= n:
        y += 1
    m = 12
    while _ord(y, m, 1) > n:
        m -= 1
    return y, m, n - _ord(y, m, 1) + 1
class timedelta:
    def __init__(self, days=0, seconds=0, microseconds=0, milliseconds=0, minutes=0, hours=0, weeks=0):
        t = int(round((days + weeks * 7) * 86400 + seconds + minutes * 60 + hours * 3600 + milliseconds / 1000 + microseconds / 1000000))
        self.days = t // 86400
        self.seconds = t % 86400
    def total_seconds(self):
        return float(self.days * 86400 + self.seconds)
    def __str__(self):
        s = self.seconds
        t = str(s // 3600) + ":" + str(s // 60 % 60).zfill(2) + ":" + str(s % 60).zfill(2)
        return (str(self.days) + " day" + ("" if abs(self.days) == 1 else "s") + ", " if self.days else "") + t
    def __repr__(self):
        return "datetime.timedelta(days=" + str(self.days) + (", seconds=" + str(self.seconds) if self.seconds else "") + ")"
class _DT:
    def __init__(self, year, month, day, hour=0, minute=0, second=0, whole=True):
        if month < 1 or month > 12:
            raise ValueError("month must be in 1..12")
        if day < 1 or _ymd(_ord(year, month, day))[1] != month:
            raise ValueError("day is out of range for month")
        self.year = year
        self.month = month
        self.day = day
        self.hour = hour
        self.minute = minute
        self.second = second
        self.microsecond = 0
        self._w = whole
    def _s(self):
        return _ord(self.year, self.month, self.day) * 86400 + self.hour * 3600 + self.minute * 60 + self.second
    def __add__(self, o):
        return _make(self._s() + int(o.total_seconds()), self._w)
    def __sub__(self, o):
        if isinstance(o, _DT):
            return timedelta(seconds=self._s() - o._s())
        return _make(self._s() - int(o.total_seconds()), self._w)
    def __eq__(self, o):
        return isinstance(o, _DT) and self._s() == o._s()
    def __lt__(self, o):
        return self._s() < o._s()
    def __le__(self, o):
        return self._s() <= o._s()
    def __gt__(self, o):
        return self._s() > o._s()
    def __ge__(self, o):
        return self._s() >= o._s()
    def weekday(self):
        return (_ord(self.year, self.month, self.day) + 6) % 7
    def isoweekday(self):
        return self.weekday() + 1
    def toordinal(self):
        return _ord(self.year, self.month, self.day)
    def timestamp(self):
        return float(self._s() - _ord(1970, 1, 1) * 86400 - 28800)
    def date(self):
        return _DT(self.year, self.month, self.day, 0, 0, 0, False)
    def replace(self, year=None, month=None, day=None, hour=None, minute=None, second=None):
        p = lambda a, b: b if a is None else a
        return _DT(p(year, self.year), p(month, self.month), p(day, self.day), p(hour, self.hour), p(minute, self.minute), p(second, self.second), self._w)
    def isoformat(self, sep="T"):
        d = str(self.year).zfill(4) + "-" + str(self.month).zfill(2) + "-" + str(self.day).zfill(2)
        return d + sep + str(self.hour).zfill(2) + ":" + str(self.minute).zfill(2) + ":" + str(self.second).zfill(2) if self._w else d
    def strftime(self, f):
        z = lambda n: str(n).zfill(2)
        w = _WD[self.weekday()]
        m = _MN[self.month - 1]
        t = {"Y": str(self.year), "m": z(self.month), "d": z(self.day), "H": z(self.hour), "M": z(self.minute), "S": z(self.second), "y": z(self.year % 100), "A": w, "a": w[:3], "B": m, "b": m[:3], "I": z(self.hour % 12 or 12), "p": "AM" if self.hour < 12 else "PM", "j": str(self.toordinal() - _ord(self.year, 1, 1) + 1).zfill(3), "w": str((self.weekday() + 1) % 7), "%": "%"}
        t["F"] = t["Y"] + "-" + t["m"] + "-" + t["d"]
        t["T"] = t["H"] + ":" + t["M"] + ":" + t["S"]
        out = ""
        i = 0
        while i < len(f):
            if f[i] == "%" and i + 1 < len(f):
                out += t.get(f[i + 1], "%" + f[i + 1])
                i += 2
            else:
                out += f[i]
                i += 1
        return out
    def __str__(self):
        return self.isoformat(" ")
    def __repr__(self):
        a = [self.year, self.month, self.day] + ([self.hour, self.minute] + ([self.second] if self.second else []) if self._w else [])
        return "datetime." + ("datetime" if self._w else "date") + "(" + ", ".join([str(x) for x in a]) + ")"
def _make(s, whole):
    y, m, d = _ymd(s // 86400)
    s = s % 86400
    return _DT(y, m, d, s // 3600, s // 60 % 60, s % 60, whole)
def _parse(s, f):
    v = {"Y": 1900, "m": 1, "d": 1, "H": 0, "M": 0, "S": 0}
    f = f.replace("%F", "%Y-%m-%d").replace("%T", "%H:%M:%S")
    i = 0
    j = 0
    while j < len(f):
        if f[j] == "%":
            k = f[j + 1]
            n = ""
            while i < len(s) and s[i].isdigit() and len(n) < (4 if k == "Y" else 2):
                n += s[i]
                i += 1
            if not n or k not in v:
                raise ValueError("time data " + repr(s) + " does not match format " + repr(f))
            v[k] = int(n)
            j += 2
        else:
            if i >= len(s) or s[i] != f[j]:
                raise ValueError("time data " + repr(s) + " does not match format " + repr(f))
            i += 1
            j += 1
    if i < len(s):
        raise ValueError("unconverted data remains: " + s[i:])
    return _DT(v["Y"], v["m"], v["d"], v["H"], v["M"], v["S"])
class _DateTime:
    def __call__(self, year, month, day, hour=0, minute=0, second=0):
        return _DT(year, month, day, hour, minute, second)
    def now(self):
        return _make(int(_time.time()) + 28800 + _ord(1970, 1, 1) * 86400, True)
    def utcnow(self):
        return _make(int(_time.time()) + _ord(1970, 1, 1) * 86400, True)
    def fromtimestamp(self, t):
        return _make(int(t) + 28800 + _ord(1970, 1, 1) * 86400, True)
    def strptime(self, s, f):
        return _parse(s, f)
    def fromisoformat(self, s):
        return _parse(s.replace("T", " "), "%Y-%m-%d" if len(s) == 10 else "%Y-%m-%d %H:%M" if len(s) == 16 else "%Y-%m-%d %H:%M:%S")
class _Date:
    def __call__(self, year, month, day):
        return _DT(year, month, day, 0, 0, 0, False)
    def today(self):
        return datetime.now().date()
    def fromisoformat(self, s):
        return _parse(s, "%Y-%m-%d").date()
datetime = _DateTime()
date = _Date()
`,
  this: `
print("""The Zen of Python, by Tim Peters

Beautiful is better than ugly.
Explicit is better than implicit.
Simple is better than complex.
Complex is better than complicated.
Flat is better than nested.
Sparse is better than dense.
Readability counts.
Special cases aren't special enough to break the rules.
Although practicality beats purity.
Errors should never pass silently.
Unless explicitly silenced.
In the face of ambiguity, refuse the temptation to guess.
There should be one-- and preferably only one --obvious way to do it.
Although that way may not be obvious at first unless you're Dutch.
Now is better than never.
Although never is often better than *right* now.
If the implementation is hard to explain, it's a bad idea.
If the implementation is easy to explain, it may be a good idea.
Namespaces are one honking great idea -- let's do more of those!""")
`,
}

/** 解释器从假文件里读到的东西 */
function native(sh: ShellImpl, spec: string): string | null {
  const i = spec.indexOf(':')
  const [name, arg] = [spec.slice(1, i), spec.slice(i + 1)]
  if (name === 'sha256') return hex(sha256(utf8.encode(arg)))
  if (name === 'sha1') return sha1(utf8.encode(arg))
  if (name === 'md5') return md5(utf8.encode(arg))
  if (name === 're') {
    const { p, s, f } = JSON.parse(arg) as { p: string; s: string; f: number }
    try {
      const re = new RegExp(p.replace(/\(\?P</g, '(?<').replace(/\(\?P=(\w+)\)/g, '\\k<$1>').replace(/\\Z/g, '$').replace(/\\A/g, '^'), 'gu' + (f & 2 ? 'i' : '') + (f & 8 ? 'm' : '') + (f & 16 ? 's' : ''))
      return JSON.stringify({ all: [...s.matchAll(re)].map((m) => ({ g: m.map((x) => x ?? null), n: { ...m.groups }, i: [...s.slice(0, m.index)].length, s })) })
    } catch (e) {
      return JSON.stringify({ error: (e as Error).message })
    }
  }
  if (name === 'run') {
    const { args, input } = JSON.parse(arg) as { args: string[]; input: string }
    const path = sh.path(args[0])
    if (args[0] === 'echo') return JSON.stringify({ code: 0, out: args.slice(1).join(' ') + '\n', err: '' })
    if (sh.vfs.stat(path)?.type !== 'file' || !args[0].includes('/')) return JSON.stringify({ code: -1 })
    const bin = contents(sh.vfs.read(path))
    if (!bin?.exe) return JSON.stringify({ code: 126, out: '', err: 'Exec format error' })
    const r = execute(bin.units, args, input, false, { read: () => null, write: () => false, now: () => sh.now() })
    const text = (fd: number) => r.log.filter(([n]) => (n === 3) === (fd === 2)).map(([, s]) => s).join('')
    return JSON.stringify({ code: r.code, out: text(1), err: text(2) })
  }
  return null
}

interface Job {
  c: Ctx
  src: string
  file: string
  argv: string[]
  /** 已经知道的标准输入，以及还能不能再要 */
  input: string
  more: boolean
  /** 这么多个字之前的输出不用再打（>>> 里跑过的） */
  skip?: number
  t0: number
}
/** 跑一段程序。返回退出码、一共输出了多少字、用掉了多少输入 */
async function drive(j: Job): Promise<{ code: number; size: number; input: string }> {
  const { python } = await import('@/sites/hpc/py')
  const { c } = j
  const { sh } = c
  const start = Date.now()
  let input = j.input
  let more = j.more
  let shown = j.skip ?? 0
  let horizon = 20
  const dir = j.file.includes('/') ? j.file.slice(0, j.file.lastIndexOf('/')) : '.'
  const look = (p: string) => {
    try {
      return sh.vfs.read(sh.path(p))
    } catch {
      return null
    }
  }
  for (;;) {
    const log: [at: number, err: boolean, text: string][] = []
    const disk = new Map<string, string>()
    let clock = 0
    let rest = input
    let wait: Wait | null = null
    let code = 0
    const host: PyHost = {
      read: (p) => (p[0] === '\0' ? native(sh, p) : (disk.get(sh.path(p)) ?? look(p))),
      write(p, text) {
        const path = sh.path(p)
        const st = sh.vfs.stat(path)
        const dir = sh.vfs.stat(path.slice(0, path.lastIndexOf('/')) || '/')
        if (st?.type === 'dir' || dir?.type !== 'dir') return false
        disk.set(path, text)
        return true
      },
      exists: (p) => disk.has(sh.path(p)) || !!sh.vfs.stat(sh.path(p)),
      out: (t) => void log.push([clock, false, t]),
      err: (t) => void log.push([clock, true, t]),
      sleep(s) {
        clock += Math.max(0, s)
        if (clock > horizon) throw (wait = new Wait('time'))
      },
      time: () => j.t0 + clock,
      env: { ...sh.env, PWD: sh.cwd, SLURM_CPUS_ON_NODE: String(sh.opts.box?.cpus ?? 2) },
      argv: j.argv,
      stdin: {
        get text() {
          if (!rest && more) throw (wait = new Wait('input'))
          return rest
        },
        set text(v) {
          rest = v
        },
      },
      load: (n) => look(`${dir}/${n.replace(/\./g, '/')}.py`) ?? look(`${dir}/${n}/__init__.py`) ?? LIB[n] ?? null,
    }
    try {
      code = python(j.src, j.file, host)
    } catch (e) {
      if (!(e instanceof Wait)) throw e
    }
    // 跑满了步数：真机器上它还在转，等人来按 Ctrl+C
    const stuck = !wait && code === 137 && log[log.length - 1]?.[2] === 'Killed\n'
    if (stuck) log.pop()
    for (const [p, text] of disk) {
      try {
        sh.vfs.write(p, text)
      } catch (e) {
        c.err(`OSError: ${(e as Error).message}: '${p}'`)
      }
    }
    let at = 0
    const until = async (t: number) => c.io.sleep(Math.max(0, t * 1000 - (Date.now() - start)))
    for (const [t, err, text] of log) {
      at += text.length
      if (at <= shown) continue
      if (t) await until(t)
      ;(err ? c.fds.err : c.fds.out).write(at - shown < text.length ? text.slice(text.length - (at - shown)) : text)
      shown = at
    }
    if (stuck) {
      await c.io.sleep(30_000)
      c.fds.err.write('Killed\n')
      return { code, size: at, input }
    }
    if (!wait) {
      if (clock) await until(clock)
      return { code, size: at, input }
    }
    if ((wait as Wait).why === 'time') {
      horizon *= 3
      continue
    }
    const l = c.term ? await c.term.line('') : null
    if (l === null) more = false
    else input += l + '\n'
  }
}

const INTERRUPTED = 'Traceback (most recent call last):\nKeyboardInterrupt\n'

/** 括号、三引号或以冒号开头的块还没写完 */
function open(src: string): boolean {
  const bare = src.replace(/("""|''')[\s\S]*?\1/g, '""').replace(/"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g, '""').replace(/#.*/g, '')
  if (/"""|'''/.test(bare)) return true
  const n = (re: RegExp) => bare.match(re)?.length ?? 0
  if (n(/[([{]/g) > n(/[)\]}]/g) || /\\$/.test(bare)) return true
  const lines = src.split('\n')
  return /^(if|for|while|def|class|with|try|elif|else|except|finally)\b/.test(lines[0]) && (/:\s*$/.test(bare.split('\n')[0]) || lines.length > 1) && lines[lines.length - 1] !== ''
}

async function repl(c: Ctx, version: string) {
  const term = c.term!
  c.out(`Python ${version} (main, Nov 30 2024, 21:22:50) [GCC 12.2.0] on linux\nType "help", "copyright", "credits" or "license" for more information.`)
  let past = ''
  let size = 0
  let input = ''
  const t0 = c.sh.now().getTime() / 1000
  const history: string[] = []
  while (!c.io.closed) {
    let src: string
    try {
      const l = await term.line('>>> ', { history })
      if (l === null) return c.out('')
      if (!l.trim()) continue
      history.push(l)
      src = l
      while (open(src)) {
        const m = await term.line('... ', { history })
        if (m === null) break
        src += '\n' + m
      }
    } catch (e) {
      if (!(e instanceof Interrupt)) throw e
      c.sh.rearm(c.fds)
      c.fds.err.write('KeyboardInterrupt\n')
      continue
    }
    const line = src.trim()
    if (/^(exit|quit)\(\)$/.test(line)) return
    if (/^(exit|quit)$/.test(line)) {
      c.out(`Use ${line}() or Ctrl-D (i.e. EOF) to exit`)
      continue
    }
    const said: string[] = []
    const quiet: Ctx = Object.assign(Object.create(c), { fds: { ...c.fds, err: { tty: true, write: (t: string) => void said.push(t) } } })
    const go = (code: string) => drive({ c: quiet, src: past + code, file: '<stdin>', argv: [''], input, more: true, skip: size, t0 })
    const stmt = src.includes('\n') || /^(if|for|while|def|class|with|try|import|from|return|raise|pass|break|continue|del|global|nonlocal|assert|print\()\b/.test(line) || /^[\w\s,.()[\]'"*]+(?:[-+*/%&|^]|\*\*|\/\/|<<|>>)?=(?!=)/.test(line)
    try {
      let code = src + '\n'
      let r = await go(stmt ? code : `_ = (${src})\nif _ is not None: print(repr(_))\n`)
      if (!stmt && said.some((x) => x.includes('SyntaxError'))) {
        said.length = 0
        r = await go(code)
      } else if (!stmt) code = `_ = (${src})\nif _ is not None: print(repr(_))\n`
      input = r.input
      if (r.code) c.fds.err.write(said.join('').replace(/File "<stdin>", line \d+(, in <module>)?\n(    .*\n)?/g, (_, m?: string) => `File "<stdin>", line 1${m ?? ''}\n`))
      else {
        past += code
        size = r.size
      }
    } catch (e) {
      if (!(e instanceof Interrupt)) throw e
      c.sh.rearm(c.fds)
      c.fds.err.write(INTERRUPTED)
    }
  }
}

export async function python3(c: Ctx, version = VERSION): Promise<number> {
  const args = [...c.args]
  while (/^-[uBEsSOiqI]+$/.test(args[0] ?? '')) args.shift()
  if (args[0] === '-V' || args[0] === '--version') return c.out(`Python ${version}`), 0
  if (args[0] === '-h' || args[0] === '--help') return c.out('usage: python3 [option] ... [-c cmd | -m mod | file | -] [arg] ...'), 0
  const t0 = c.sh.now().getTime() / 1000
  let src: string
  let file = '<stdin>'
  if (args[0] === '-m') {
    const [, mod, ...rest] = args
    if (mod === 'pip') return c.sh.exec(['pip', ...rest], c.fds)
    if (mod === 'json.tool') {
      const text = rest[0] ? c.sh.vfs.read(c.sh.path(rest[0])) : c.stdin
      try {
        return c.out(JSON.stringify(JSON.parse(text), null, 4)), 0
      } catch {
        return c.err('Expecting value: line 1 column 1 (char 0)'), 1
      }
    }
    if (mod === 'venv') return c.err("The virtual environment was not created successfully because ensurepip is not\navailable.  On Debian/Ubuntu systems, you need to install the python3-venv\npackage using the following command.\n\n    apt install python3.11-venv\n"), 1
    if (mod === 'http.server') {
      c.out(`Serving HTTP on 0.0.0.0 port ${rest[0] ?? 8000} (http://0.0.0.0:${rest[0] ?? 8000}/) ...`)
      try {
        for (;;) await c.io.sleep(60_000)
      } catch (e) {
        if (e instanceof Interrupt) c.err('\nKeyboard interrupt received, exiting.')
        throw e
      }
    }
    return c.err(`/usr/bin/python3: No module named ${mod ?? ''}`), 1
  }
  if (args[0] === '-c') {
    if (args[1] === undefined) return c.err('Argument expected for the -c option'), 2
    src = args[1]
    file = '<string>'
    args.splice(0, 2, '-c')
  } else if (args[0] && args[0] !== '-') {
    file = args[0]
    const st = c.sh.vfs.stat(c.sh.path(file))
    if (!st) return c.err(`python3: can't open file '${c.sh.path(file)}': [Errno 2] No such file or directory`), 2
    if (st.type === 'dir') return c.err(`/usr/bin/python3: can't find '__main__' module in '${c.sh.path(file)}'`), 1
    try {
      src = c.sh.vfs.read(c.sh.path(file))
    } catch {
      return c.err(`python3: can't open file '${c.sh.path(file)}': [Errno 13] Permission denied`), 2
    }
  } else if (c.fds.feed.tty && c.term) return (await repl(c, version)), 0
  else src = c.stdin
  if (byteLength(src) > 400_000) return c.err('MemoryError'), 1
  const { feed } = c.fds
  try {
    const r = await drive({ c, src, file, argv: args.length ? args : [''], input: file === '<stdin>' ? '' : feed.text, more: !!feed.tty && !!c.term && file !== '<stdin>', t0 })
    if (!feed.tty) feed.text = ''
    return r.code
  } catch (e) {
    if (e instanceof Interrupt) c.fds.err.write(INTERRUPTED)
    throw e
  }
}
