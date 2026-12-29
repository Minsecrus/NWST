import type { Repo } from '@/kernel/git'
import { sha1 } from '@/kernel/git/object'
import { game } from '@/kernel/store'
import { archive } from '@/sites/git/tar'
import { clockOf, stamp } from '@/world/time'
import { lastSync, MIRRORS, URL } from './data'
import { SHAPES, TEMPLATES, VERSIONS } from './shapes'

/** 目录里的一项。size 只有文件才有 */
export interface Entry {
  name: string
  dir: boolean
  size: number
  /** 修改时间，时钟分钟 */
  at: number
}
interface Node {
  dir: boolean
  size: number
  kids?: () => Map<string, Node>
}

const enc = new TextEncoder()
export const hash = (s: string) => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261)
const UNIT: Record<string, number> = { B: 1, K: 1024, M: 1024 ** 2, G: 1024 ** 3 }

/** a{b,c}d → abd acd，可以嵌在一起写几组 */
export function expand(s: string): string[] {
  const m = /\{([^{}]*)\}/.exec(s)
  if (!m) return [s]
  return m[1].split(',').flatMap((x) => expand(s.slice(0, m.index) + x + s.slice(m.index + m[0].length)))
}

/** shapes.ts 里的缩进写法 → 树。目录用到时才展开 */
function grow(lines: string[], path: string): Map<string, Node> {
  const out = new Map<string, Node>()
  for (let i = 0; i < lines.length; ) {
    const from = i++
    while (i < lines.length && lines[i].startsWith('  ')) i++
    const kids = lines.slice(from + 1, i).map((l) => l.slice(2))
    const m = /^(\S+?)(\/)?(?: (?:<(\w+)|(\d+(?:\.\d+)?)([BKMG])))*$/.exec(lines[from])
    if (!m) throw new Error(`${path}: 看不懂 ${lines[from]}`)
    // $ 是目录自己的名字，$v 是它的版本号，^ 和 ^^ 是上面一层、两层
    const up = path.split('/').reverse()
    const own = up[0]
    const uses = [...lines[from].matchAll(/<(\w+)/g)].map((x) => x[1])
    const size = m[4] ? Number(m[4]) * UNIT[m[5]] : 2048
    for (const raw of expand(m[1])) {
      const name = raw.replace(/\$v/g, versionOf(own)).replace(/\$/g, own).replace(/\^\^/g, up[2]).replace(/\^/g, up[1])
      const here = path + '/' + name
      if (m[2]) {
        let made: Map<string, Node> | undefined
        const body = [...uses.flatMap((u) => TEMPLATES[u].trim().split('\n')), ...kids]
        out.set(name, { dir: true, size: 0, kids: () => (made ??= grow(body, here)) })
      } else out.set(name, { dir: false, size: Math.max(1, Math.round(size * (0.86 + (hash(here) % 280) / 1000))) })
    }
  }
  return out
}
const versionOf = (name: string) => VERSIONS[name] ?? `${1 + (hash(name) % 4)}.${hash(name + 'b') % 20}.${hash(name + 'c') % 9}-${1 + (hash(name + 'd') % 3)}`
const roots = new Map<string, Map<string, Node>>()
const rootOf = (name: string) => {
  if (!roots.has(name) && SHAPES[name] !== undefined) roots.set(name, grow(SHAPES[name].trim().split('\n').filter(Boolean), '/' + name))
  return roots.get(name)
}

/** 自动生成内容的几个目录 */
const COURSE = 'coursegit-files'
const PACKS = ['cs1001a/oj-template', 'cy_ops/cs1002a-lab', 'nwlug/linux101-docs', 'siying/phylab-template', 'nwst-tex/nwst-thesis', 'yizhou/linear-b-exams']
const refsOf = (r: Repo) => ['main', ...Object.keys(r.tags).filter((t) => /^(20\d\d(fall|spring)|v20\d\d)$/.test(t))]
function course(repos: Repo[]): Map<string, Node> {
  const leaf = (size: number): Node => ({ dir: false, size })
  const owners = new Map<string, Node>()
  for (const p of PACKS) {
    const r = repos.find((x) => x.path === p)
    if (!r) continue
    const [o, n] = p.split('/')
    const had = owners.get(o)?.kids?.() ?? new Map<string, Node>()
    had.set(n, { dir: true, size: 0, kids: () => new Map(refsOf(r).map((t) => [`${n}-${t}.tar`, leaf(enc.encode(archive(r, r.branches[t] ?? r.tags[t], `${n}-${t}`)).length)])) })
    owners.set(o, { dir: true, size: 0, kids: () => had })
  }
  owners.set('README', leaf(214))
  return owners
}

function find(path: string, repos: Repo[]): Node | null {
  const [name, ...rest] = path.split('/').filter(Boolean)
  const top = name === COURSE ? course(repos) : name ? rootOf(name) : undefined
  if (!top) return null
  let node: Node = { dir: true, size: 0, kids: () => top }
  for (const s of rest) {
    const next = node.kids?.().get(s)
    if (!next) return null
    node = next
  }
  return node
}

/** 每次同步都会变的那些文件，时间就是上次同步的时间；其余的是当年发布的日子 */
const LIVE = /^(InRelease|Release(\.gpg)?|lastsync|lastupdate|last-updated|Packages\.\w+|Sources\.xz|repomd\.xml|.*\.db|.*\.files|APKINDEX\.tar\.gz|ls-lR\.gz|summary(\.sig)?|FILES\.byname|texlive\.tlpdb|channel-rust-\w+\.toml|timestamp\.\S+|fullfiletimelist-\S+)$/
/** 名字里看得出哪天发布的 */
const BORN: [RegExp, string][] = [
  [/ubuntu-26\.04-|\/26\.04\//, '2026-04-23'], [/24\.04\.3/, '2025-08-07'], [/22\.04\.5/, '2024-09-12'], [/debian-13\.5|debian-cd/, '2026-07-11'], [/centos-vault\/6/, '2020-12-02'], [/centos-vault\/7/, '2024-06-30'], [/centos-vault\/8/, '2021-12-31'],
  [/archlinux\/iso\/latest/, '2026-09-01'], [/texlive/, '2026-03-01'], [/linux-2\.6\.32/, '2009-12-03'], [/linux-5\./, '2025-10-29'], [/fedora\/releases\/43/, '2025-10-23'], [/fedora\/releases\/42/, '2025-04-09'], [/linuxmint-22\.3/, '2026-01-12'], [/2026-08-20|rust-1\.98/, '2026-08-20'],
]
function mtime(path: string, clock: number) {
  const [name, ...rest] = path.split('/').filter(Boolean)
  const m = MIRRORS.find((x) => x.name === name)
  const sync = m ? lastSync(m, clock) : clock
  const wob = hash(path + 't') % 1440
  if (!rest.length || LIVE.test(rest.at(-1)!)) return sync
  const day = /(20\d\d)[.-]?(\d\d)[.-]?(\d\d)/.exec(path)
  const born = day ? `${day[1]}-${day[2]}-${day[3]}` : BORN.find(([re]) => re.test(path))?.[1]
  if (born) return clockOf(born) + wob
  // 目录跟着里面的东西变，都比较新
  const dir = !/\.\w+$/.test(rest.at(-1)!)
  return sync - 1440 * (1 + (hash(path) % (dir ? 20 : 260))) - wob
}

function names(path: string, clock: number, repos: Repo[]): Entry[] | null {
  const node = find(path, repos)
  if (!node?.dir) return null
  return [...node.kids!()]
    .map(([name, n]) => ({ name, dir: n.dir, size: n.size, at: mtime(`${path.replace(/\/$/, '')}/${name}`, clock) }))
    .sort((a, b) => Number(b.dir) - Number(a.dir) || a.name.localeCompare(b.name, 'en', { numeric: true }))
}
/** 目录内容，文件夹在前。不是目录或者没有返回 null。写得出内容的小文件按内容算大小 */
export function list(path: string, clock: number, repos: Repo[] = []): Entry[] | null {
  return names(path, clock, repos)?.map((e) => (e.dir || e.size > 1024 ** 2 ? e : { ...e, size: fetchFile(`${path}/${e.name}`, clock, repos)!.size })) ?? null
}
export const isDir = (path: string, repos: Repo[] = []) => !!find(path, repos)?.dir

/** 看着像 SHA-256 的一串，同一个文件永远一样。小文件是真的算出来的，见 fetchFile */
const digest = (path: string) => sha1(enc.encode('a' + path)) + sha1(enc.encode('b' + path)).slice(0, 24)

export interface Got {
  size: number
  at: number
  /** 文字内容；二进制和大文件是 null，只有大小 */
  text: string | null
}
/** 取一个文件。终端里的 curl 和 wget 也用它 */
export function fetchFile(path: string, clock = game().clock, repos: Repo[] = []): Got | null {
  const p = '/' + path.split('/').filter(Boolean).join('/')
  const node = find(p, repos)
  const made = !node && onDemand(p)
  if (made) return { size: enc.encode(made).length, at: clock, text: made }
  if (!node || node.dir) return null
  const text = write(p, clock, repos)
  return { size: text === null ? node.size : enc.encode(text).length, at: mtime(p, clock), text }
}
export const sumOf = digest

/** 按需回源的两个：没有目录，但是写得出地址就取得到 */
const NPM: Record<string, string> = { react: '19.3.1', vue: '3.6.0', typescript: '7.1.2', vite: '8.4.6', express: '5.2.0', lodash: '4.17.21' }
const GO: Record<string, string[]> = { 'golang.org/x/text': ['v0.30.0', 'v0.31.0'], 'golang.org/x/net': ['v0.47.0', 'v0.48.0'], 'github.com/gin-gonic/gin': ['v1.10.0', 'v1.11.0'] }
function onDemand(p: string): string | null {
  const npm = /^\/npm\/([\w.-]+)$/.exec(p)
  if (npm && NPM[npm[1]]) {
    const [n, v] = [npm[1], NPM[npm[1]]]
    return JSON.stringify({ name: n, 'dist-tags': { latest: v }, versions: { [v]: { name: n, version: v, dist: { tarball: `${URL}/npm/${n}/-/${n}-${v}.tgz` } } } }, null, 2) + '\n'
  }
  const go = /^\/goproxy\/(.+)\/@v\/list$/.exec(p)
  return go && GO[go[1]] ? GO[go[1]].join('\n') + '\n' : null
}

const pad = (s: string | number, n: number) => String(s).padStart(n)
/** 清单文件里列同目录下的东西 */
const siblings = (p: string, clock: number, ok: RegExp) => {
  const dir = p.slice(0, p.lastIndexOf('/'))
  return (names(dir, clock, []) ?? []).filter((e) => !e.dir && ok.test(e.name)).map((e) => ({ ...e, path: `${dir}/${e.name}` }))
}
const armor = (path: string) => {
  const rows = Array.from({ length: 18 }, (_, i) => btoa(String.fromCharCode(...digest(path + i).match(/../g)!.map((x) => parseInt(x, 16)))) + digest(path + 'x' + i).slice(0, 20))
  return `-----BEGIN PGP PUBLIC KEY BLOCK-----\n\n${rows.join('\n')}\n=${digest(path).slice(0, 4)}\n-----END PGP PUBLIC KEY BLOCK-----\n`
}

const DEB: Record<string, [origin: string, suite: string, version: string]> = {
  bullseye: ['Debian', 'oldoldstable', '11.11'], bookworm: ['Debian', 'oldstable', '12.12'], trixie: ['Debian', 'stable', '13.5'], forky: ['Debian', 'testing', ''], sid: ['Debian', 'unstable', ''],
  jammy: ['Ubuntu', 'jammy', '22.04'], noble: ['Ubuntu', 'noble', '24.04'], resolute: ['Ubuntu', 'resolute', '26.04'], 'kali-rolling': ['Kali', 'kali-rolling', '2026.3'],
}
/** 写得出内容的小文件 */
function write(p: string, clock: number, repos: Repo[]): string | null {
  const parts = p.split('/').filter(Boolean)
  const [name] = parts
  const file = parts.at(-1)!
  const at = mtime(p, clock)
  const iso = `${stamp(at)}:00 +0800`
  const unix = String(Math.floor(Date.UTC(2026, 8, 20, 16) / 1000) + at * 60)
  if (name === COURSE) {
    if (file === 'README') return '课程附件。CourseGit 上几个上课用得到的仓库，每小时打一次包，放在这里下，不挤那边。\n\n只有 main 和学期标签。要看历史，去 git.lug.nwst.edu.cn。\n\n    tar xf cs1002a-lab-main.tar\n'
    const r = repos.find((x) => x.path === `${parts[1]}/${parts[2]}`)
    const ref = file.slice(parts[2].length + 1, -4)
    return r ? archive(r, r.branches[ref] ?? r.tags[ref], `${parts[2]}-${ref}`) : null
  }
  if (/^(lastsync|lastupdate)$/.test(file)) return unix + '\n'
  if (file === 'last-updated') return iso + '\n'
  if (file === 'timestamp.dev-local') return iso + '\n'
  if (/^(SHA256SUMS|CHECKSUM|sha256sums?\.txt|SHA512SUMS)$/i.test(file)) return siblings(p, clock, /\.(iso|img|gz|xz|sh|exe|pkg)$/).map((e) => `${digest(e.path)}  ${e.name}`).join('\n') + '\n'
  if (/\.sha256$/.test(file)) return `${digest(p.slice(0, -7))}  ${file.slice(0, -7)}\n`
  if (/^(InRelease|Release)$/.test(file)) {
    const suite = parts[2]
    const [origin, alias, version] = DEB[suite.replace(/-(updates|backports|security)$/, '')] ?? [name, suite, '']
    const comps = (names(p.slice(0, p.lastIndexOf('/')), clock, []) ?? []).filter((e) => e.dir && !/^by-/.test(e.name)).map((e) => e.name)
    const body = [`Origin: ${origin}`, `Label: ${origin}`, `Suite: ${alias}`, ...(version ? [`Version: ${version}`] : []), `Codename: ${suite}`, `Date: ${iso}`, 'Acquire-By-Hash: yes', 'Architectures: amd64 arm64', `Components: ${comps.join(' ')}`, 'SHA256:', ...comps.map((c) => ` ${digest(p + c)} ${pad(8_000_000 + (hash(p + c) % 2_000_000), 8)} ${c}/binary-amd64/Packages.xz`)].join('\n')
    return file === 'Release' ? body + '\n' : `-----BEGIN PGP SIGNED MESSAGE-----\nHash: SHA256\n\n${body}\n-----BEGIN PGP SIGNATURE-----\n\n${digest(p)}\n-----END PGP SIGNATURE-----\n`
  }
  if (/^(RPM-GPG-KEY\S*|gpg|\S+\.(asc|gpg\.key))$/.test(file) || file === 'Release.gpg') return armor(p)
  if (file === 'repomd.xml') return `<?xml version="1.0" encoding="UTF-8"?>\n<repomd xmlns="http://linux.duke.edu/metadata/repo">\n  <revision>${unix}</revision>\n${['primary', 'filelists', 'other'].map((t) => `  <data type="${t}">\n    <checksum type="sha256">${digest(p + t)}</checksum>\n    <location href="repodata/${t}.xml.zst"/>\n    <timestamp>${unix}</timestamp>\n  </data>`).join('\n')}\n</repomd>\n`
  if (file === 'config.json') return `{\n  "dl": "https://static.crates.io/crates",\n  "api": "https://crates.io"\n}\n`
  if (name === 'crates.io-index' && /^[a-z_0-9-]+$/.test(file)) {
    const v = ['1.0.1', '1.2.0', '1.3.4']
    return v.map((x) => JSON.stringify({ name: file, vers: x, deps: [], cksum: digest(file + x), features: {}, yanked: false })).join('\n') + '\n'
  }
  if (name === 'pypi' && parts[2] === 'json') {
    const pkg = parts[3]
    return JSON.stringify({ info: { name: pkg, summary: '', requires_python: '>=3.10' }, urls: siblings(`/pypi/web/simple/${pkg}/x`, clock, /./).map((e) => ({ filename: e.name, size: e.size, digests: { sha256: digest(e.path) } })) }, null, 2) + '\n'
  }
  if (file === 'flathub.flatpakrepo') return `[Flatpak Repo]\nTitle=Flathub\nUrl=${URL}/flathub/\nHomepage=https://flathub.org/\nComment=Central repository of Flatpak applications\n`
  if (file === 'channel-rust-stable.toml') return `manifest-version = "2"\ndate = "2026-08-20"\n\n[pkg.rust]\nversion = "1.98.0 (stable)"\n\n[pkg.rust.target.x86_64-unknown-linux-gnu]\navailable = true\nurl = "${URL}/rust-static/dist/2026-08-20/rust-1.98.0-x86_64-unknown-linux-gnu.tar.xz"\nhash = "${digest('/rust-static/dist/2026-08-20/rust-1.98.0-x86_64-unknown-linux-gnu.tar.xz')}"\n`
  if (file === 'release-stable.toml') return `schema-version = '1'\nversion = '1.29.0'\n`
  if (file === 'mirrorlist-repo') return `Server = ${URL}/archlinuxcn/$arch\n`
  if (file === 'CTAN.sites' || file === 'MIRRORS.txt') return `${URL}/${name}/\n`
  if (/^README(\.\w+)?$/i.test(file) || file === 'readme.txt') return README[name] ?? `${parts.slice(0, -1).join('/')}/\n\n上游的说明见上游网站。这里每隔一阵子原样同步一次，不做任何改动。\n`
  return null
}
const README: Record<string, string> = {
  debian: '这是 Debian 的归档镜像。\n\npool/   全部软件包，按源码包名的首字母分开\ndists/  每个发行版有哪些包，apt 读的是这里\ndoc/    文档\n\n装系统要的光盘镜像不在这里，在 debian-cd/。\n',
  'centos-vault': 'CentOS 已经全部停止维护，这里的东西不会再更新，只为了让还在跑的机器装得上旧包。\n\n新机器请用 rockylinux/ 或者 openeuler/。\n',
  CTAN: 'CTAN 镜像。\n\nsystems/texlive/tlnet/   tlmgr 用的在线仓库\nsystems/texlive/Images/  整张光盘，第一次装用这个\nmacros/latex/            LaTeX 宏包\n\n装好以后 texdoc 宏包名 就能看文档，不用来这里翻。\n',
  kali: 'Kali 软件仓库。装它之前想清楚要拿它做什么，校园网里扫别人会被断网。\n',
}

/** 全部文件和目录的路径，搜索用。只走一遍 */
let paths: string[] | null = null
export function walk(): string[] {
  if (paths) return paths
  const out: string[] = []
  const go = (at: string, kids: Map<string, Node>) => {
    for (const [n, k] of kids) {
      out.push(`${at}/${n}`)
      if (k.kids) go(`${at}/${n}`, k.kids())
    }
  }
  for (const name of Object.keys(SHAPES)) go('/' + name, rootOf(name)!)
  return (paths = out)
}
