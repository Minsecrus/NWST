/** 目录内容：以 / 结尾的是目录。值为数组时可以再点进去一层。 */
export type Tree = Record<string, string[] | null>

export interface Mirror {
  name: string
  /** 同步间隔与当天第一次同步的时刻，分钟 */
  every: number
  at: number
  tree: Tree
  help?: string
}

const URL = 'https://mirrors.lug.nwst.edu.cn'
const t = (dirs: string, files = ''): Tree =>
  Object.fromEntries([...dirs.split(' ').filter(Boolean).map((d) => d + '/'), ...files.split(' ').filter(Boolean)].map((k) => [k, null]))
const deep = (sub: Record<string, string>, rest: Tree = {}): Tree => ({
  ...Object.fromEntries(Object.entries(sub).map(([k, v]) => [k + '/', v.split(' ')])),
  ...rest,
})

export const MIRRORS: Mirror[] = [
  {
    name: 'alpine', every: 360, at: 14,
    tree: deep({ 'latest-stable': 'community/ main/ releases/', edge: 'community/ main/ releases/ testing/' }, t('v3.20 v3.21 v3.22 v3.23', 'MIRRORS.txt last-updated')),
    help: `
\`\`\`
sed -i 's#https\\?://dl-cdn.alpinelinux.org/alpine#${URL}/alpine#g' /etc/apk/repositories
apk update
\`\`\``,
  },
  {
    name: 'anaconda', every: 720, at: 95,
    tree: deep({ archive: 'Anaconda3-2025.06-1-Linux-x86_64.sh Anaconda3-2025.06-1-MacOSX-arm64.pkg Anaconda3-2025.06-1-Windows-x86_64.exe', miniconda: 'Miniconda3-latest-Linux-aarch64.sh Miniconda3-latest-Linux-x86_64.sh Miniconda3-latest-MacOSX-arm64.sh Miniconda3-latest-Windows-x86_64.exe', cloud: 'bioconda/ conda-forge/ nvidia/ pytorch/', pkgs: 'free/ main/ msys2/ r/' }),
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
    name: 'archlinux', every: 120, at: 37,
    tree: deep({ core: 'os/', extra: 'os/', multilib: 'os/', iso: '2026.07.01/ 2026.08.01/ 2026.09.01/ latest/' }, t('core-testing extra-testing multilib-testing images pool', 'lastsync lastupdate')),
    help: `
编辑 \`/etc/pacman.d/mirrorlist\`，在最上面加一行：

\`\`\`
Server = ${URL}/archlinux/$repo/os/$arch
\`\`\`

然后 \`pacman -Syyu\`。不要只 \`-Sy\` 再装单个包，部分升级会把系统弄坏。`,
  },
  {
    name: 'archlinuxcn', every: 120, at: 52,
    tree: t('aarch64 any x86_64', 'lastupdate mirrorlist-repo'),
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
  { name: 'centos-vault', every: 10080, at: 1500, tree: t('6.10 7.6.1810 7.7.1908 7.8.2003 7.9.2009 8.3.2011 8.4.2105 8.5.2111 RPM-GPG-KEYS altarch', 'readme.txt') },
  {
    name: 'crates.io-index', every: 10, at: 3,
    tree: t('1 2 3 a_ ab ac ad', 'config.json'),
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
    name: 'CTAN', every: 1440, at: 215,
    tree: deep({ systems: 'doc/ mac/ texlive/ win32/' }, t('biblio digests dviware fonts graphics indexing info language macros obsolete support usergrps web', 'CTAN.sites FILES.byname README')),
    help: `
\`\`\`
tlmgr option repository ${URL}/CTAN/systems/texlive/tlnet
tlmgr update --self --all
\`\`\`

第一次装 TeX Live，直接下 \`systems/texlive/Images/texlive.iso\`，大约 6G，挂载以后运行里面的 \`install-tl\`。`,
  },
  {
    name: 'debian', every: 360, at: 122,
    tree: deep({ dists: 'bookworm/ bookworm-backports/ bookworm-updates/ bullseye/ experimental/ forky/ sid/ stable/ testing/ trixie/ trixie-backports/ trixie-updates/', pool: 'contrib/ main/ non-free/ non-free-firmware/' }, t('doc indices project tools', 'README README.mirrors.html ls-lR.gz')),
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
  { name: 'debian-cd', every: 1440, at: 260, tree: deep({ current: 'amd64/ arm64/ armhf/ ppc64el/ riscv64/ s390x/ source/' }, t('project', 'ls-lR.gz')) },
  { name: 'debian-security', every: 240, at: 31, tree: t('dists pool project', 'README.security ls-lR.gz') },
  {
    name: 'docker-ce', every: 720, at: 340,
    tree: deep({ linux: 'centos/ debian/ fedora/ raspbian/ rhel/ static/ ubuntu/' }, t('mac win')),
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
  { name: 'epel', every: 720, at: 410, tree: t('7 8 9 10 next testing', 'RPM-GPG-KEY-EPEL-9 RPM-GPG-KEY-EPEL-10 fullfiletimelist-epel') },
  {
    name: 'fedora', every: 360, at: 180,
    tree: t('development releases updates', 'fullfiletimelist-fedora'),
    help: `
\`\`\`
sed -e 's|^metalink=|#metalink=|g' \\
    -e 's|^#baseurl=http://download.example/pub/fedora/linux|baseurl=${URL}/fedora|g' \\
    -i.bak /etc/yum.repos.d/fedora.repo /etc/yum.repos.d/fedora-updates.repo
dnf makecache
\`\`\`

原来的文件会留一份 \`.bak\`。`,
  },
  { name: 'flathub', every: 1440, at: 505, tree: t('config deltas objects refs summaries', 'flathub.flatpakrepo summary summary.sig') },
  { name: 'freebsd-pkg', every: 1440, at: 545, tree: t('FreeBSD:13:amd64 FreeBSD:14:aarch64 FreeBSD:14:amd64 FreeBSD:15:amd64') },
  { name: 'gentoo', every: 240, at: 66, tree: t('distfiles experimental releases snapshots', 'timestamp.dev-local') },
  {
    name: 'goproxy', every: 10, at: 7,
    tree: {},
    help: `
\`\`\`
go env -w GOPROXY=${URL}/goproxy/,direct
\`\`\`

按需回源，没有目录可以列。第一次拉某个版本会慢一点。`,
  },
  { name: 'homebrew-bottles', every: 720, at: 20, tree: t('api bottles bottles-portable-ruby') },
  { name: 'kali', every: 720, at: 288, tree: t('dists pool', 'README') },
  { name: 'kernel', every: 720, at: 150, tree: deep({ linux: 'daemons/ kernel/ network/ utils/' }, t('scm software tools')) },
  { name: 'linuxmint', every: 1440, at: 600, tree: t('debian iso linuxmint-packages') },
  { name: 'manjaro', every: 360, at: 76, tree: t('arm-stable arm-unstable stable stable-staging testing unstable') },
  { name: 'msys2', every: 1440, at: 318, tree: t('distrib mingw msys', 'lastupdate') },
  { name: 'nix-channels', every: 720, at: 390, tree: t('nixos-25.11 nixos-26.05 nixos-unstable nixpkgs-unstable store') },
  {
    name: 'npm', every: 10, at: 1,
    tree: {},
    help: `
\`\`\`
npm config set registry ${URL}/npm/
\`\`\`

yarn 和 pnpm 把命令里的 \`npm\` 换掉即可。按需回源，没有目录可以列。这个地址只读，发布自己的包之前记得换回 \`https://registry.npmjs.org/\`。`,
  },
  { name: 'openeuler', every: 1440, at: 450, tree: t('openEuler-20.03-LTS-SP4 openEuler-22.03-LTS-SP4 openEuler-24.03-LTS openEuler-24.03-LTS-SP2 security') },
  { name: 'opensuse', every: 720, at: 205, tree: t('distribution ports source tumbleweed update') },
  { name: 'openwrt', every: 1440, at: 570, tree: t('packages-24.10 releases snapshots') },
  {
    name: 'pypi', every: 10, at: 5,
    tree: { 'web/': ['simple/', 'json/'] },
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
  { name: 'raspberrypi', every: 1440, at: 630, tree: t('dists pool') },
  { name: 'rockylinux', every: 720, at: 240, tree: t('8 9 10', 'RPM-GPG-KEY-Rocky-9 RPM-GPG-KEY-Rocky-10 fullfiletimelist-rocky') },
  {
    name: 'rust-static', every: 720, at: 360,
    tree: t('dist rustup'),
    help: `
装 rustup 之前先设两个变量，写进 \`~/.bashrc\`：

\`\`\`
export RUSTUP_DIST_SERVER=${URL}/rust-static
export RUSTUP_UPDATE_ROOT=${URL}/rust-static/rustup
\`\`\``,
  },
  { name: 'termux', every: 1440, at: 480, tree: t('termux-main termux-root termux-x11') },
  {
    name: 'ubuntu', every: 360, at: 45,
    tree: deep({ dists: 'jammy/ jammy-backports/ jammy-security/ jammy-updates/ noble/ noble-backports/ noble-security/ noble-updates/ resolute/ resolute-backports/ resolute-security/ resolute-updates/', pool: 'main/ multiverse/ restricted/ universe/' }, t('indices project', 'ls-lR.gz')),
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
  { name: 'ubuntu-releases', every: 1440, at: 275, tree: t('22.04 22.04.5 24.04 24.04.3 26.04', 'favicon.ico') },
  { name: 'videolan-ftp', every: 1440, at: 660, tree: t('contrib libdvdcss libdvdread vlc vlc-android x264') },
]
