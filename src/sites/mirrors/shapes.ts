/*
 * 各镜像的目录结构。缩进两格是一层；目录以 / 结尾；{a,b} 展开成几项；文件后面写大概多大。
 * <名字 把 TEMPLATES 里的一段接进来；$ 是所在目录的名字，$v 是它的版本号，^ 是再上一层的名字，^^ 再上两层。
 */

/** 查得到的写真版本，其余的由名字推出一个 */
export const VERSIONS: Record<string, string> = {
  apt: '3.0.3', bash: '5.2.37-2', curl: '8.14.1-2', vim: '9.1.1230-2', git: '2.47.3-1', openssh: '10.0p1-7', python3: '3.13.5-1', gcc: '14.2.0-19', nginx: '1.26.3-3', tmux: '3.5a-3',
  zsh: '5.9-8', htop: '3.4.1-5', make: '4.4.1-2', nano: '8.4-1', rsync: '3.4.1-5', wget: '1.25.0-2', xterm: '398-1', jq: '1.7.1-6', 'ca-certificates': '20250419',
  numpy: '2.3.5', requests: '2.32.5', torch: '2.9.1', pandas: '2.3.3', matplotlib: '3.10.7', scipy: '1.16.3', pip: '25.3', flask: '3.1.2', jupyter: '1.1.1', tqdm: '4.67.1', pillow: '12.0.0', 'beautifulsoup4': '4.14.2', sympy: '1.14.0', 'scikit-learn': '1.7.2', opencv: '4.12.0.88', django: '5.2.8', transformers: '4.57.1', uv: '0.9.11',
}

export const TEMPLATES: Record<string, string> = {
  debcomp: `
binary-{amd64,arm64}/
  Packages.{gz,xz} 9M
  Release 1K
source/
  Sources.{gz,xz} 8M
  Release 1K
i18n/
  Translation-en.xz 5M
Contents-amd64.gz 11M`,
  suite: `
InRelease 140K
Release 138K
Release.gpg 3K`,
  debpkg: `
$_$v_{amd64,arm64}.deb 1.1M
$_$v.dsc 2K
$_$v.tar.xz 1.6M`,
  debmain: `
a/
  {apt,adduser,aria2,at}/ <debpkg
b/
  {bash,bc,btop,bzip2}/ <debpkg
c/
  {ca-certificates,cmake,cron,curl}/ <debpkg
d/
  {dash,diffutils,dnsutils,docker.io}/ <debpkg
e/
  {emacs,ethtool}/ <debpkg
f/
  {ffmpeg,fd-find,file,fish}/ <debpkg
g/
  {gawk,gcc,gdb,git,grep}/ <debpkg
h/
  {hashcat,htop}/ <debpkg
i/
  {imagemagick,iproute2,iperf3}/ <debpkg
j/
  {jq,julia}/ <debpkg
k/
  {kmod,krita}/ <debpkg
l/
  {less,logrotate,lsof}/ <debpkg
libc/
  {libcap2,libcurl4}/ <debpkg
m/
  {make,man-db,mtr}/ <debpkg
n/
  {nano,neovim,nginx,nmap}/ <debpkg
o/
  {octave,openssh,openssl}/ <debpkg
p/
  {pandoc,pciutils,perl,python3}/ <debpkg
q/
  {qemu,qpdf}/ <debpkg
r/
  {ripgrep,rsync,ruby}/ <debpkg
s/
  {sed,smartmontools,strace,sudo}/ <debpkg
t/
  {tar,texlive-base,tmux,tree}/ <debpkg
u/
  {ufw,unzip}/ <debpkg
v/
  {valgrind,vim,vlc}/ <debpkg
w/
  {wget,wireshark}/ <debpkg
x/
  {xclip,xterm,xz-utils}/ <debpkg
y/
  {yq,yt-dlp}/ <debpkg
z/
  {zsh,zstd}/ <debpkg`,
  debside: `
b/
  {bat-nonfree,b43-fwcutter}/ <debpkg
f/
  {firmware-nonfree,fonts-larabie}/ <debpkg
n/
  {nvidia-graphics-drivers}/ <debpkg
r/
  {rar}/ <debpkg
v/
  {virtualbox}/ <debpkg`,
  repodata: `
repodata/
  repomd.xml 4K
  {primary,filelists,other}.xml.zst 5M`,
  rpms: `
Packages/
  b/
    bash-5.2.26-6.x86_64.rpm 1.8M
  c/
    {coreutils-9.5-6,curl-8.9.1-5}.x86_64.rpm 1.1M
  g/
    {gcc-14.3.1-2,git-2.50.1-1}.x86_64.rpm 34M
  k/
    kernel-core-6.12.0-124.x86_64.rpm 18M
  n/
    {nano-8.1-3,nginx-1.26.3-1}.x86_64.rpm 720K
  o/
    openssh-server-9.9p1-12.x86_64.rpm 470K
  p/
    python3-3.12.11-2.x86_64.rpm 28K
  t/
    tmux-3.4-7.x86_64.rpm 480K
  v/
    vim-enhanced-9.1.083-6.x86_64.rpm 1.9M`,
  rpmos: `
os/ <repodata <rpms
debug/ <repodata`,
  alpinearch: `
{x86_64,aarch64}/
  APKINDEX.tar.gz 480K
  {busybox-1.37.0-r30,curl-8.17.0-r1,git-2.52.0-r0,nginx-1.28.0-r5,openssh-10.2_p1-r0,python3-3.12.12-r0,vim-9.1.1882-r0}.apk 1.3M`,
  alpineiso: `
{x86_64,aarch64}/
  alpine-{standard,virt}-3.23.0-$.iso 210M
  alpine-standard-3.23.0-$.iso.sha256 1K
  alpine-minirootfs-3.23.0-$.tar.gz 4M`,
  pip: `
$-$v-py3-none-any.whl 2.4M
$-$v.tar.gz 3.8M`,
  tex: `
$.{dtx,ins,pdf} 420K
README.md 2K`,
  mingwdb: `
$.db 900K
$.files 6M`,
}

export const SHAPES: Record<string, string> = {
  alpine: `
latest-stable/
  {community,main}/ <alpinearch
  releases/ <alpineiso
edge/
  {community,main,testing}/ <alpinearch
  releases/ <alpineiso
{v3.20,v3.21,v3.22,v3.23}/
  {community,main}/ <alpinearch
  releases/ <alpineiso
MIRRORS.txt 1K
last-updated 1K`,
  anaconda: `
archive/
  Anaconda3-2025.06-1-Linux-{x86_64,aarch64}.sh 1.0G
  Anaconda3-2025.06-1-MacOSX-arm64.pkg 770M
  Anaconda3-2025.06-1-Windows-x86_64.exe 910M
miniconda/
  Miniconda3-latest-Linux-{aarch64,x86_64}.sh 150M
  Miniconda3-latest-MacOSX-arm64.sh 118M
  Miniconda3-latest-Windows-x86_64.exe 90M
cloud/
  {bioconda,conda-forge,nvidia,pytorch}/
    {linux-64,noarch,osx-arm64,win-64}/
      repodata.json.zst 28M
      {ca-certificates-2025.11.12-hbd8a1cb_0,tqdm-4.67.1-pyhd8ed1ab_1,pip-25.3-pyh8b19718_0}.conda 900K
pkgs/
  {free,main,msys2,r}/
    {linux-64,noarch,osx-arm64,win-64}/
      repodata.json.zst 9M
      {numpy-2.3.5-py313h2e2f7a5_0,python-3.13.9-h7e8bc2b_100}.conda 12M`,
  archlinux: `
{core,extra,multilib,core-testing,extra-testing,multilib-testing}/
  os/
    x86_64/
      ^^.{db,files} 1.4M
      {bash-5.3.3-2,coreutils-9.8-2,curl-8.17.0-1,gcc-15.2.1-3,git-2.52.0-2,linux-6.17.8.arch1-1,neovim-0.11.5-1,openssh-10.2p1-2,pacman-7.1.0-1,python-3.13.9-1,vim-9.1.1881-1}-x86_64.pkg.tar.zst 9M
      {bash-5.3.3-2,coreutils-9.8-2,curl-8.17.0-1,gcc-15.2.1-3,git-2.52.0-2,linux-6.17.8.arch1-1,neovim-0.11.5-1,openssh-10.2p1-2,pacman-7.1.0-1,python-3.13.9-1,vim-9.1.1881-1}-x86_64.pkg.tar.zst.sig 1K
iso/
  {2026.07.01,2026.08.01,2026.09.01}/
    archlinux-$-x86_64.iso 1.4G
    archlinux-bootstrap-$-x86_64.tar.zst 142M
    {sha256sums.txt,b2sums.txt} 1K
  latest/
    archlinux-x86_64.iso 1.4G
    archlinux-bootstrap-x86_64.tar.zst 142M
    {sha256sums.txt,b2sums.txt} 1K
images/
  latest/
    Arch-Linux-x86_64-{basic,cloudimg}.qcow2 520M
pool/
  {community,packages}/
    {tzdata-2025b-1,zlib-1:1.3.1-2}-x86_64.pkg.tar.zst 300K
{lastsync,lastupdate} 1K`,
  archlinuxcn: `
{aarch64,any,x86_64}/
  archlinuxcn.{db,files} 2M
  {archlinuxcn-keyring-20250910-1,paru-2.1.0-1,yay-12.5.4-1,wechat-universal-bwrap-4.1.0.13-1}-any.pkg.tar.zst 3M
lastupdate 1K
mirrorlist-repo 1K`,
  'centos-vault': `
{6.10,7.6.1810,7.7.1908,7.8.2003,7.9.2009}/
  {os,updates,extras}/
    x86_64/ <repodata <rpms
  isos/
    x86_64/
      CentOS-$-x86_64-{Minimal,DVD}.iso 2.1G
      SHA256SUMS 1K
{8.3.2011,8.4.2105,8.5.2111}/
  {BaseOS,AppStream,extras}/
    x86_64/ <rpmos
  isos/
    x86_64/
      CentOS-$-x86_64-{boot,dvd1}.iso 5.4G
      SHA256SUMS 1K
RPM-GPG-KEYS/
  RPM-GPG-KEY-CentOS-{6,7,Official} 2K
altarch/
  7.9.2009/
    os/
      aarch64/ <repodata <rpms
readme.txt 1K`,
  'crates.io-index': `
1/
  {a,b,z} 1K
2/
  {cc,rs,gl} 2K
3/
  l/
    {log,lru} 3K
  s/
    syn 9K
an/
  yh/
    anyhow 6K
cl/
  ap/
    clap 40K
ra/
  nd/
    rand 14K
se/
  rd/
    {serde,serde_json} 22K
to/
  ki/
    tokio 30K
config.json 1K`,
  CTAN: `
systems/
  doc/
    README 1K
  mac/
    mactex/
      mactex-20260301.pkg 6.1G
  texlive/
    Images/
      texlive{,2026,2026-20260301}.iso 6.2G
      texlive.iso.sha256 1K
      README 1K
    tlnet/
      install-tl-unx.tar.gz 6M
      install-tl-windows.exe 24M
      install-tl.zip 24M
      archive/
        {amsmath,beamer,booktabs,ctex,geometry,gbt7714,hyperref,pgf,siunitx,xecjk}.{tar.xz,doc.tar.xz} 900K
      tlpkg/
        texlive.tlpdb 19M
        texlive.tlpdb.sha256 1K
      update-tlmgr-latest.{sh,exe} 6M
  win32/
    miktex/
      setup/
        windows-x64/
          basic-miktex-x64.exe 146M
macros/
  latex/
    base/
      {article,book,report}.cls 24K
      README.md 6K
    contrib/
      {booktabs,ctex,geometry,gbt7714,siunitx,xecjk}/ <tex
    required/
      amsmath/ <tex
graphics/
  pgf/
    base/ <tex
biblio/
  bibtex/
    base/ <tex
fonts/
  {fandol,noto,lm}/ <tex
{digests,dviware,indexing,info,language,obsolete,support,usergrps,web}/
  README 1K
CTAN.sites 2K
FILES.byname 9M
README 1K`,
  debian: `
dists/
  {bookworm,bookworm-backports,bookworm-updates,bullseye,forky,sid,trixie,trixie-backports,trixie-updates,stable,testing,experimental}/ <suite
    {main,contrib,non-free,non-free-firmware}/ <debcomp
pool/
  main/ <debmain
  {contrib,non-free,non-free-firmware}/ <debside
doc/
  FAQ/
    debian-faq.en.{pdf,html.tar.gz} 700K
  constitution.txt 32K
indices/
  {Maintainers,Uploaders}.gz 700K
project/
  trace/
    {master,mirrors.lug.nwst.edu.cn} 1K
tools/
  rawrite2.exe 14K
README 2K
README.mirrors.html 260K
ls-lR.gz 16M`,
  'debian-cd': `
current/
  {amd64,arm64,riscv64}/
    iso-cd/
      debian-13.5.0-^-netinst.iso 760M
      SHA256SUMS 1K
    iso-dvd/
      debian-13.5.0-^-DVD-1.iso 3.7G
      SHA256SUMS 1K
  {armhf,ppc64el,s390x}/
    iso-cd/
      debian-13.5.0-^-netinst.iso 520M
      SHA256SUMS 1K
  source/
    iso-dvd/
      debian-13.5.0-source-DVD-{1,2}.iso 4.4G
      SHA256SUMS 1K
project/
  trace/
    cdimage.debian.org 1K
ls-lR.gz 300K`,
  'debian-security': `
dists/
  {bookworm-security,trixie-security,bullseye-security}/ <suite
    {main,contrib,non-free-firmware}/ <debcomp
pool/
  updates/
    main/
      c/
        curl/ <debpkg
      o/
        {openssh,openssl}/ <debpkg
      s/
        sudo/ <debpkg
project/
  trace/
    security-master.debian.org 1K
README.security 2K
ls-lR.gz 4M`,
  'docker-ce': `
linux/
  {debian,ubuntu,raspbian}/
    gpg 4K
    dists/
      {bookworm,trixie,noble,resolute}/
        InRelease 47K
        Release 46K
        stable/
          binary-{amd64,arm64}/
            Packages.gz 60K
        pool/
          stable/
            {amd64,arm64}/
              {docker-ce_29.1.2-1,docker-ce-cli_29.1.2-1,containerd.io_2.2.0-1,docker-compose-plugin_2.40.3-1}_$.deb 24M
  {centos,fedora,rhel}/
    docker-ce.repo 2K
    gpg 2K
    {9,10}/
      x86_64/
        stable/ <repodata
          Packages/
            {docker-ce-29.1.2-1,docker-ce-cli-29.1.2-1,containerd.io-2.2.0-1}.x86_64.rpm 26M
  static/
    stable/
      {x86_64,aarch64}/
        docker-29.1.2.tgz 81M
mac/
  static/
    stable/
      aarch64/
        docker-29.1.2.tgz 44M
win/
  static/
    stable/
      x86_64/
        docker-29.1.2.zip 74M`,
  epel: `
{9,10}/
  Everything/
    {x86_64,aarch64}/ <repodata <rpms
{7,8}/
  README 1K
{next,testing}/
  {9,10}/
    Everything/
      x86_64/ <repodata <rpms
RPM-GPG-KEY-EPEL-{9,10} 2K
fullfiletimelist-epel 8M`,
  fedora: `
releases/
  {42,43}/
    Everything/
      x86_64/ <rpmos
    Workstation/
      x86_64/
        iso/
          Fedora-Workstation-Live-x86_64.iso 2.5G
          CHECKSUM 1K
    Server/
      x86_64/
        iso/
          Fedora-Server-dvd-x86_64.iso 2.9G
          CHECKSUM 1K
updates/
  {42,43}/
    Everything/
      x86_64/ <repodata <rpms
development/
  rawhide/
    Everything/
      x86_64/ <rpmos
fullfiletimelist-fedora 90M`,
  flathub: `
config 1K
{deltas,objects,refs,summaries}/
  README 1K
flathub.flatpakrepo 5K
summary 6M
summary.sig 1K`,
  'freebsd-pkg': `
{FreeBSD:13:amd64,FreeBSD:14:aarch64,FreeBSD:14:amd64,FreeBSD:15:amd64}/
  {latest,quarterly}/
    meta.conf 1K
    packagesite.pkg 9M
    All/
      {bash-5.3.3,curl-8.16.0,git-2.51.1,pkg-2.4.2,vim-9.1.1744}.pkg 4M`,
  gentoo: `
distfiles/
  00/
    linux-6.12.tar.xz 141M
  layout.conf 1K
experimental/
  README 1K
releases/
  amd64/
    autobuilds/
      current-stage3-amd64-openrc/
        stage3-amd64-openrc-20260913T164814Z.tar.xz 270M
        stage3-amd64-openrc-20260913T164814Z.tar.xz.sha256 1K
      current-install-amd64-minimal/
        install-amd64-minimal-20260913T164814Z.iso 760M
snapshots/
  gentoo-latest.tar.xz 50M
timestamp.dev-local 1K`,
  goproxy: '',
  'homebrew-bottles': `
api/
  {formula,cask}.jws.json 29M
bottles/
  {git-2.52.0,node-25.2.0,python@3.13-3.13.9,wget-1.25.0}.arm64_tahoe.bottle.tar.gz 22M
bottles-portable-ruby/
  portable-ruby-3.4.7.arm64_big_sur.bottle.tar.gz 12M`,
  kali: `
dists/
  kali-rolling/ <suite
    {main,contrib,non-free,non-free-firmware}/ <debcomp
pool/
  main/
    a/
      aircrack-ng/ <debpkg
    n/
      nmap/ <debpkg
    s/
      sqlmap/ <debpkg
    w/
      wireshark/ <debpkg
README 1K`,
  kernel: `
linux/
  kernel/
    v6.x/
      linux-{6.12.58,6.17.8,6.18}.tar.{xz,sign} 146M
      ChangeLog-6.17.8 420K
      sha256sums.asc 260K
    v5.x/
      linux-{5.10.247,5.15.196}.tar.xz 121M
    v2.6/
      linux-2.6.32.tar.xz 61M
  utils/
    util-linux/
      v2.41/
        util-linux-2.41.2.tar.xz 9M
    usb/
      usbutils/
        usbutils-018.tar.xz 140K
  network/
    ethtool/
      ethtool-6.15.tar.xz 700K
  daemons/
    autofs/
      v5/
        autofs-5.1.9.tar.xz 310K
{scm,software,tools}/
  README 1K`,
  linuxmint: `
iso/
  stable/
    22.3/
      linuxmint-22.3-{cinnamon,mate,xfce}-64bit.iso 2.9G
      {sha256sum.txt,sha256sum.txt.gpg} 1K
debian/
  lmde-7-cinnamon-64bit.iso 3.0G
linuxmint-packages/
  dists/
    zena/
      InRelease 26K
      main/ <debcomp
  pool/
    main/
      c/
        cinnamon/ <debpkg`,
  manjaro: `
{stable,testing,unstable,stable-staging}/
  {core,extra,multilib}/
    x86_64/
      ^.db 1M
      {linux617-6.17.8-1,pacman-7.0.0-6,mhwd-0.6.5-37}-x86_64.pkg.tar.zst 20M
{arm-stable,arm-unstable}/
  {core,extra}/
    aarch64/
      {linux-rpi5-6.12.44-1,pacman-7.0.0-6}-aarch64.pkg.tar.zst 20M`,
  msys2: `
distrib/
  x86_64/
    msys2-x86_64-20260812.exe 85M
    msys2-base-x86_64-20260812.tar.zst 48M
  msys2-x86_64-latest.{exe,exe.sha256} 85M
mingw/
  {ucrt64,clang64,mingw64}/ <mingwdb
    mingw-w64-$-x86_64-{gcc-15.2.0-8,gdb-16.3-3,cmake-4.1.2-1}-any.pkg.tar.zst 32M
msys/
  x86_64/
    msys.{db,files} 700K
    {bash-5.3.003-1,git-2.51.2-1,pacman-6.1.0-20}-x86_64.pkg.tar.zst 6M
lastupdate 1K`,
  'nix-channels': `
{nixos-25.11,nixos-26.05,nixos-unstable,nixpkgs-unstable}/
  nixexprs.tar.xz 32M
  {git-revision,binary-cache-url} 1K
store/
  nix-cache-info 1K`,
  npm: '',
  openeuler: `
{openEuler-20.03-LTS-SP4,openEuler-22.03-LTS-SP4,openEuler-24.03-LTS,openEuler-24.03-LTS-SP2}/
  ISO/
    {x86_64,aarch64}/
      {$,netinst}-dvd.iso 4.3G
      SHA256SUMS 1K
  {OS,everything,update}/
    x86_64/ <repodata <rpms
security/
  data/
    cvrf/
      index.txt 300K`,
  opensuse: `
tumbleweed/
  iso/
    openSUSE-Tumbleweed-{DVD,NET}-x86_64-Current.iso 4.5G
    openSUSE-Tumbleweed-DVD-x86_64-Current.iso.sha256 1K
  repo/
    {oss,non-oss}/ <repodata
distribution/
  leap/
    16.0/
      installer/
        iso/
          Leap-16.0-online-installer-x86_64.install.iso 430M
      repo/
        oss/ <repodata
ports/
  aarch64/
    tumbleweed/
      repo/
        oss/ <repodata
source/
  README 1K
update/
  leap/
    16.0/
      oss/ <repodata`,
  openwrt: `
releases/
  {23.05.6,24.10.4}/
    targets/
      x86/
        64/
          openwrt-x86-64-generic-squashfs-combined{,-efi}.img.gz 13M
          sha256sums 9K
      mediatek/
        filogic/
          openwrt-mediatek-filogic-xiaomi_redmi-router-ax6000-stock-squashfs-factory.bin 9M
          openwrt-mediatek-filogic-xiaomi_mi-router-ax3000t-squashfs-sysupgrade.bin 9M
          sha256sums 9K
      ramips/
        mt7621/
          openwrt-ramips-mt7621-xiaomi_mi-router-3g-squashfs-sysupgrade.bin 8M
          sha256sums 9K
packages-24.10/
  x86_64/
    {base,luci,packages}/
      Packages.gz 700K
snapshots/
  targets/
    x86/
      64/
        openwrt-x86-64-generic-squashfs-combined-efi.img.gz 13M
        sha256sums 9K`,
  pypi: `
web/
  simple/
    {numpy,requests,torch,pandas,matplotlib,scipy,pip,flask,jupyter,tqdm,pillow,beautifulsoup4,sympy,scikit-learn,django,transformers,uv}/ <pip
  json/
    {numpy,requests,torch,pandas,matplotlib,scipy,pip,flask,jupyter,tqdm,pillow,beautifulsoup4,sympy,scikit-learn,django,transformers,uv} 60K`,
  raspberrypi: `
dists/
  {bookworm,trixie}/ <suite
    main/ <debcomp
pool/
  main/
    r/
      {raspi-config,rpi-eeprom,raspberrypi-firmware}/ <debpkg`,
  rockylinux: `
{8,9,10}/
  {BaseOS,AppStream,extras}/
    {x86_64,aarch64}/ <rpmos
  isos/
    x86_64/
      Rocky-x86_64-{minimal,dvd,boot}.iso 2.6G
      CHECKSUM 1K
RPM-GPG-KEY-Rocky-{9,10} 2K
fullfiletimelist-rocky 40M`,
  'rust-static': `
dist/
  2026-08-20/
    rust-1.98.0-{x86_64-unknown-linux-gnu,aarch64-apple-darwin,x86_64-pc-windows-msvc}.tar.{gz,xz} 210M
    rust-src-1.98.0.tar.xz 3M
  channel-rust-{stable,beta,nightly}.toml 780K
  channel-rust-stable.toml.sha256 1K
rustup/
  release-stable.toml 1K
  dist/
    {x86_64-unknown-linux-gnu,aarch64-unknown-linux-gnu,aarch64-apple-darwin}/
      rustup-init 17M
      rustup-init.sha256 1K
    x86_64-pc-windows-msvc/
      rustup-init.exe 12M
      rustup-init.exe.sha256 1K
  archive/
    1.29.0/
      x86_64-unknown-linux-gnu/
        rustup-init 17M`,
  termux: `
{termux-main,termux-root,termux-x11}/
  dists/
    stable/
      InRelease 14K
      main/
        binary-{aarch64,arm}/
          Packages.{gz,xz} 600K
  pool/
    main/
      v/
        vim/ <debpkg`,
  ubuntu: `
dists/
  {jammy,jammy-backports,jammy-security,jammy-updates,noble,noble-backports,noble-security,noble-updates,resolute,resolute-backports,resolute-security,resolute-updates}/ <suite
    {main,restricted,universe,multiverse}/ <debcomp
pool/
  main/ <debmain
  {multiverse,restricted}/ <debside
  universe/ <debmain
indices/
  md5sums.gz 8M
project/
  trace/
    {archive.ubuntu.com,mirrors.lug.nwst.edu.cn} 1K
ls-lR.gz 28M`,
  'ubuntu-releases': `
{22.04,22.04.5}/
  ubuntu-22.04.5-{desktop,live-server}-amd64.iso 3.1G
  {SHA256SUMS,SHA256SUMS.gpg} 1K
{24.04,24.04.3}/
  ubuntu-24.04.3-{desktop,live-server}-amd64.iso 4.4G
  {SHA256SUMS,SHA256SUMS.gpg} 1K
26.04/
  ubuntu-26.04-{desktop,live-server}-amd64.iso 5.1G
  {SHA256SUMS,SHA256SUMS.gpg} 1K
favicon.ico 1K`,
  'videolan-ftp': `
vlc/
  3.0.21/
    win64/
      vlc-3.0.21-win64.{exe,exe.sha256} 44M
    macosx/
      vlc-3.0.21-arm64.dmg 57M
    vlc-3.0.21.tar.xz 25M
vlc-android/
  3.6.5/
    VLC-Android-3.6.5-arm64-v8a.apk 38M
{contrib,libdvdcss,libdvdread,x264}/
  README 1K`,
}
