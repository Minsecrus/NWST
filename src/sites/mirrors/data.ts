export interface Mirror {
  name: string
  /** 上游 */
  from: string
  /** 占多大，G。按需回源的写 0 */
  size: number
  /** 同步间隔与当天第一次同步的时刻，分钟 */
  every: number
  at: number
  help?: string
}

export const URL = 'https://mirrors.lug.nwst.edu.cn'
/** 不列目录、来了请求才去上游取的两个 */
export const LAZY = ['goproxy', 'npm']

/** 周一下午上游改了目录结构，13:18 和 15:18 两次没有同步成，15:40 手动补上。见黑板报 */
const BROKEN = { name: 'msys2', from: 798, fixed: 940 }

/** 开始同步的时刻里，不晚于 clock 的最后一次 */
const tick = (m: Mirror, clock: number) => Math.floor((clock - m.at) / m.every) * m.every + m.at
const roll = (s: string) => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261)
/** 一次同步要跑几分钟：大的久一点，再晃一晃 */
export const lasts = (m: Mirror, start: number) => Math.min(Math.ceil(m.every * 0.6), 1 + Math.round(Math.sqrt(m.size) / 6) + (roll(m.name + start) % 5))

export interface Run {
  start: number
  end: number
  state: 'ok' | 'fail' | 'running'
  files: number
  /** 传了多少，M */
  mb: number
}
/** 最近几次同步，新的在前 */
export function runs(m: Mirror, clock: number, n = 12): Run[] {
  const out: Run[] = []
  if (m.name === BROKEN.name && clock >= BROKEN.fixed - 9 && clock < BROKEN.fixed + 1440) out.push(make(m, BROKEN.fixed - 9, clock, 6349, 2710))
  for (let c = tick(m, clock); out.length < n; c -= m.every) out.push(make(m, c, clock))
  return out.sort((a, b) => b.start - a.start).slice(0, n)
}
function make(m: Mirror, start: number, clock: number, mb?: number, files?: number): Run {
  const bad = m.name === BROKEN.name && start >= BROKEN.from && start < BROKEN.fixed - 9
  const end = bad ? start + 1 : start + (mb ? 9 : lasts(m, start))
  const r = roll(`${m.name}/${start}`)
  const quiet = r % 5 === 0
  return { start, end, state: end > clock ? 'running' : bad ? 'fail' : 'ok', files: bad || quiet ? 0 : (files ?? 1 + (r % Math.max(3, Math.round(Math.sqrt(m.size) * 9)))), mb: bad || quiet ? 0 : (mb ?? 1 + (r % Math.max(4, Math.round(m.size * 1.4)))) }
}
/** 上次同步成功的时刻 */
export const lastSync = (m: Mirror, clock: number) => runs(m, clock, 6).find((r) => r.state === 'ok')!.end

export const MIRRORS: Mirror[] = [
  {
    name: 'alpine', from: 'rsync.alpinelinux.org', size: 3100, every: 360, at: 14,
    help: `
\`\`\`
sed -i 's#https\\?://dl-cdn.alpinelinux.org/alpine#${URL}/alpine#g' /etc/apk/repositories
apk update
\`\`\``,
  },
  {
    name: 'anaconda', from: 'repo.anaconda.com', size: 9800, every: 720, at: 95,
    help: `
写入 \`~/.condarc\`：

\`\`\`
channels:
  - defaults
show_channel_urls: true
default_channels:
  - ${URL}/anaconda/pkgs/main
  - ${URL}/anaconda/pkgs/r
custom_channels:
  conda-forge: ${URL}/anaconda/cloud
  pytorch: ${URL}/anaconda/cloud
\`\`\`

然后清一次索引缓存：\`conda clean -i\``,
  },
  {
    name: 'archlinux', from: 'rsync.archlinux.org', size: 420, every: 120, at: 37,
    help: `
编辑 \`/etc/pacman.d/mirrorlist\`，在最上面加一行：

\`\`\`
Server = ${URL}/archlinux/$repo/os/$arch
\`\`\`

然后 \`pacman -Syyu\`。不要只 \`-Sy\` 再装单个包，部分升级会把系统弄坏。`,
  },
  {
    name: 'archlinuxcn', from: 'repo.archlinuxcn.org', size: 62, every: 120, at: 52,
    help: `
在 \`/etc/pacman.conf\` 末尾加：

\`\`\`
[archlinuxcn]
Server = ${URL}/archlinuxcn/$arch
\`\`\`

先装钥匙，再装别的：

\`\`\`
pacman -Sy archlinuxcn-keyring
\`\`\``,
  },
  { name: 'centos-vault', from: 'archive.kernel.org', size: 1900, every: 10080, at: 1500 },
  {
    name: 'crates.io-index', from: 'index.crates.io', size: 2, every: 10, at: 3,
    help: `
需要 cargo 1.68 以上。写入 \`~/.cargo/config.toml\`：

\`\`\`
[source.crates-io]
replace-with = "nwlug"

[source.nwlug]
registry = "sparse+${URL}/crates.io-index/"
\`\`\``,
  },
  {
    name: 'coursegit-files', from: 'git.lug.nwst.edu.cn', size: 0.1, every: 60, at: 12,
    help: `
CourseGit 上几个上课用得到的仓库，每小时打一次包。一千多人同时点下载的时候，走这里不会把那边点垮。

\`\`\`
curl -O ${URL}/coursegit-files/cs1001a/oj-template/oj-template-main.tar
tar xf oj-template-main.tar
\`\`\``,
  },
  {
    name: 'CTAN', from: 'rsync.dante.ctan.org', size: 58, every: 1440, at: 215,
    help: `
\`\`\`
tlmgr option repository ${URL}/CTAN/systems/texlive/tlnet
tlmgr update --self --all
\`\`\`

第一次装 TeX Live，直接下 \`systems/texlive/Images/texlive.iso\`，大约 6G，挂载以后运行里面的 \`install-tl\`。`,
  },
  {
    name: 'debian', from: 'ftp.debian.org', size: 4600, every: 360, at: 122,
    help: `
Debian 13。写入 \`/etc/apt/sources.list.d/debian.sources\`，并清空旧的 \`/etc/apt/sources.list\`：

\`\`\`
Types: deb
URIs: ${URL}/debian
Suites: trixie trixie-updates trixie-backports
Components: main contrib non-free non-free-firmware
Signed-By: /usr/share/keyrings/debian-archive-keyring.gpg

Types: deb
URIs: https://security.debian.org/debian-security
Suites: trixie-security
Components: main contrib non-free non-free-firmware
Signed-By: /usr/share/keyrings/debian-archive-keyring.gpg
\`\`\`

安全更新建议留在官方源，镜像总会晚几个小时。Debian 12 把 trixie 换成 bookworm。`,
  },
  { name: 'debian-cd', from: 'cdimage.debian.org', size: 980, every: 1440, at: 260 },
  { name: 'debian-security', from: 'security.debian.org', size: 310, every: 240, at: 31 },
  {
    name: 'docker-ce', from: 'download.docker.com', size: 640, every: 720, at: 340,
    help: `
以 Debian 为例：

\`\`\`
install -m 0755 -d /etc/apt/keyrings
curl -fsSL ${URL}/docker-ce/linux/debian/gpg -o /etc/apt/keyrings/docker.asc
echo "deb [signed-by=/etc/apt/keyrings/docker.asc] ${URL}/docker-ce/linux/debian trixie stable" \\
  > /etc/apt/sources.list.d/docker.list
apt update && apt install docker-ce docker-ce-cli containerd.io
\`\`\`

这里只有安装包，没有 Docker Hub 的镜像。`,
  },
  { name: 'epel', from: 'dl.fedoraproject.org', size: 520, every: 720, at: 410 },
  {
    name: 'fedora', from: 'dl.fedoraproject.org', size: 3900, every: 360, at: 180,
    help: `
\`\`\`
sed -e 's|^metalink=|#metalink=|g' \\
    -e 's|^#baseurl=http://download.example/pub/fedora/linux|baseurl=${URL}/fedora|g' \\
    -i.bak /etc/yum.repos.d/fedora.repo /etc/yum.repos.d/fedora-updates.repo
dnf makecache
\`\`\`

原来的文件会留一份 \`.bak\`。`,
  },
  { name: 'flathub', from: 'dl.flathub.org', size: 5200, every: 1440, at: 505 },
  { name: 'freebsd-pkg', from: 'pkg.freebsd.org', size: 890, every: 1440, at: 545 },
  { name: 'gentoo', from: 'rsync.gentoo.org', size: 610, every: 240, at: 66 },
  {
    name: 'goproxy', from: 'proxy.golang.org', size: 0, every: 10, at: 7,
    help: `
\`\`\`
go env -w GOPROXY=${URL}/goproxy/,direct
\`\`\`

按需回源，没有目录可以列。第一次拉某个版本会慢一点。`,
  },
  { name: 'homebrew-bottles', from: 'ghcr.io/homebrew', size: 2100, every: 720, at: 20 },
  { name: 'kali', from: 'archive.kali.org', size: 1500, every: 720, at: 288 },
  { name: 'kernel', from: 'rsync.kernel.org', size: 980, every: 720, at: 150 },
  { name: 'linuxmint', from: 'rsync.linuxmint.com', size: 420, every: 1440, at: 600 },
  { name: 'manjaro', from: 'rsync.manjaro.org', size: 460, every: 360, at: 76 },
  { name: 'msys2', from: 'repo.msys2.org', size: 380, every: 120, at: 78 },
  { name: 'nix-channels', from: 'nixos.org/channels', size: 6100, every: 720, at: 390 },
  {
    name: 'npm', from: 'registry.npmjs.org', size: 0, every: 10, at: 1,
    help: `
\`\`\`
npm config set registry ${URL}/npm/
\`\`\`

yarn 和 pnpm 把命令里的 \`npm\` 换掉即可。按需回源，没有目录可以列。这个地址只读，发布自己的包之前记得换回 \`https://registry.npmjs.org/\`。`,
  },
  { name: 'openeuler', from: 'repo.openeuler.org', size: 2700, every: 1440, at: 450 },
  { name: 'opensuse', from: 'rsync.opensuse.org', size: 2300, every: 720, at: 205 },
  { name: 'openwrt', from: 'downloads.openwrt.org', size: 540, every: 1440, at: 570 },
  {
    name: 'pypi', from: 'pypi.org', size: 26400, every: 10, at: 5,
    help: `
\`\`\`
pip config set global.index-url ${URL}/pypi/web/simple
\`\`\`

uv 写入 \`~/.config/uv/uv.toml\`：

\`\`\`
[[index]]
url = "${URL}/pypi/web/simple"
default = true
\`\`\``,
  },
  { name: 'raspberrypi', from: 'archive.raspberrypi.org', size: 560, every: 1440, at: 630 },
  { name: 'rockylinux', from: 'dl.rockylinux.org', size: 1700, every: 720, at: 240 },
  {
    name: 'rust-static', from: 'static.rust-lang.org', size: 2900, every: 720, at: 360,
    help: `
装 rustup 之前先设两个变量，写进 \`~/.bashrc\`：

\`\`\`
export RUSTUP_DIST_SERVER=${URL}/rust-static
export RUSTUP_UPDATE_ROOT=${URL}/rust-static/rustup
\`\`\``,
  },
  { name: 'termux', from: 'packages.termux.dev', size: 430, every: 1440, at: 480 },
  {
    name: 'ubuntu', from: 'archive.ubuntu.com', size: 3300, every: 360, at: 45,
    help: `
Ubuntu 26.04。写入 \`/etc/apt/sources.list.d/ubuntu.sources\`：

\`\`\`
Types: deb
URIs: ${URL}/ubuntu
Suites: resolute resolute-updates resolute-backports resolute-security
Components: main restricted universe multiverse
Signed-By: /usr/share/keyrings/ubuntu-archive-keyring.gpg
\`\`\`

24.04 把 resolute 换成 noble。ARM 和 RISC-V 的包不在这里，在上游的 ubuntu-ports。`,
  },
  { name: 'ubuntu-releases', from: 'releases.ubuntu.com', size: 98, every: 1440, at: 275 },
  { name: 'videolan-ftp', from: 'download.videolan.org', size: 470, every: 1440, at: 660 },
]
