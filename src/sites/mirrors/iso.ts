import { expand } from './tree'

export interface Iso {
  /** 装它是为了什么，一句话 */
  note: string
  files: [label: string, path: string][]
}
const of = (paths: string, label: (name: string) => string): [string, string][] => expand(paths).map((p) => [label(p.split('/').pop()!), p])

export const ISOS: Record<string, Iso> = {
  Ubuntu: {
    note: '第一次装 Linux 选它，出了问题搜得到答案。桌面用 desktop，服务器用 live-server。',
    files: [...of('/ubuntu-releases/26.04/ubuntu-26.04-{desktop,live-server}-amd64.iso', (n) => (n.includes('desktop') ? '26.04 桌面版' : '26.04 服务器版')), ...of('/ubuntu-releases/24.04/ubuntu-24.04.3-{desktop,live-server}-amd64.iso', (n) => (n.includes('desktop') ? '24.04 桌面版' : '24.04 服务器版'))],
  },
  Debian: {
    note: '稳，三年不用管。netinst 很小，装的时候再联网下别的包，选软件源时填这里。',
    files: [['13.5 网络安装，amd64', '/debian-cd/current/amd64/iso-cd/debian-13.5.0-amd64-netinst.iso'], ['13.5 完整 DVD，amd64', '/debian-cd/current/amd64/iso-dvd/debian-13.5.0-amd64-DVD-1.iso'], ['13.5 网络安装，arm64', '/debian-cd/current/arm64/iso-cd/debian-13.5.0-arm64-netinst.iso']],
  },
  'Arch Linux': { note: '自己动手装一遍，会认识系统里的每一样东西。留出一个晚上。', files: [['2026 年 9 月', '/archlinux/iso/latest/archlinux-x86_64.iso']] },
  Fedora: { note: '新内核，新 GNOME。新出的笔记本硬件认不全的时候试它。', files: [['43 Workstation', '/fedora/releases/43/Workstation/x86_64/iso/Fedora-Workstation-Live-x86_64.iso'], ['43 Server', '/fedora/releases/43/Server/x86_64/iso/Fedora-Server-dvd-x86_64.iso']] },
  'Linux Mint': { note: '看着和旧版 Windows 差不多，老电脑也跑得动。', files: of('/linuxmint/iso/stable/22.3/linuxmint-22.3-{cinnamon,mate,xfce}-64bit.iso', (n) => '22.3 ' + { c: 'Cinnamon', m: 'MATE', x: 'Xfce，最省内存' }[n.split('-')[2][0]]) },
  openSUSE: { note: '滚动更新，更新坏了能一键退回去。', files: [['Tumbleweed DVD', '/opensuse/tumbleweed/iso/openSUSE-Tumbleweed-DVD-x86_64-Current.iso'], ['Tumbleweed 网络安装', '/opensuse/tumbleweed/iso/openSUSE-Tumbleweed-NET-x86_64-Current.iso']] },
  Alpine: { note: '两百兆，做容器和路由器用。', files: [['3.23 x86_64', '/alpine/latest-stable/releases/x86_64/alpine-standard-3.23.0-x86_64.iso']] },
  'Rocky Linux': { note: '实验室服务器常见，和 RHEL 兼容。', files: [['9 minimal', '/rockylinux/9/isos/x86_64/Rocky-x86_64-minimal.iso'], ['9 DVD', '/rockylinux/9/isos/x86_64/Rocky-x86_64-dvd.iso']] },
  openEuler: { note: '有的课程和机房指定要用。', files: [['24.03 LTS SP2 x86_64', '/openeuler/openEuler-24.03-LTS-SP2/ISO/x86_64/x86_64-dvd.iso'], ['24.03 LTS SP2 aarch64', '/openeuler/openEuler-24.03-LTS-SP2/ISO/aarch64/aarch64-dvd.iso']] },
  'TeX Live': { note: '不是系统。写报告用的，挂载以后运行里面的 install-tl。', files: [['2026', '/CTAN/systems/texlive/Images/texlive.iso']] },
}
