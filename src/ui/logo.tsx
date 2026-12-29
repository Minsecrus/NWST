import type { ReactNode } from 'react'
import { LEAF } from './emblem'

/** 各站的图标，32×32，在 18px 下也要认得出 */
const LOGOS: Record<string, ReactNode> = {
  // 课表，多出来的一格是橙色的
  'jw.nwst.edu.cn': (
    <>
      <rect x="1.5" y="2.5" width="29" height="27" rx="4" fill="#1f5fa8" />
      <path fill="#fff" d="M4.5 10h6.7v7H4.5zM12.7 10h6.7v7h-6.7zM20.9 10h6.6v7h-6.6zM4.5 18.6h6.7v7.9H4.5zM12.7 18.6h6.7v7.9h-6.7z" />
      <path fill="#f08a24" d="M20.9 18.6h6.6v7.9h-6.6z" />
    </>
  ),
  // 蓝鲸
  'learn.nwst.edu.cn': (
    <>
      <path fill="#2b7bd0" d="M1 19.5C1 12.7 6 9 12.8 9c5.9 0 8.9 3.3 10.9 7.6 1.1-1.7 1.5-3.5 1.2-5.5-2.8-.6-4.6-2.6-4.7-5.6 2.7-.1 4.7.8 5.8 2.6.9-2 2.7-3.2 5.4-3.3.2 3.3-1.3 5.5-3.7 6.4C28.4 21 23.6 28 13 28 5.5 28 1 25 1 19.5z" />
      <path fill="#d6eafc" d="M1.2 21.3c4.6 2.3 11.3 2.3 17.6-.3-1.3 4.2-3.7 6.3-6.8 7C5.9 27.8 1.9 25.5 1.2 21.3z" />
      <circle cx="8" cy="16.8" r="1.7" fill="#fff" />
    </>
  ),
  // 一碗热茶
  'teahouse.nwst.edu.cn': (
    <>
      <path d="M10 3c-2 2.3 2 4 0 6.5M16.5 3c-2 2.3 2 4 0 6.5" fill="none" stroke="#c08a52" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M23 15h2.5a4 4 0 0 1 0 8H22" fill="none" stroke="#7a4321" strokeWidth="2.8" />
      <path fill="#7a4321" d="M2.5 12.5h21.5c0 8-3.3 12.5-8 13.5h-5.5c-4.7-1-8-5.5-8-13.5z" />
      <path fill="#d99a4e" d="M5.2 14.8h16.1c-.1 1-.2 1.9-.4 2.7H5.6c-.2-.8-.3-1.7-.4-2.7z" />
      <path fill="#7a4321" d="M4 27.6h18.5v2.4H4z" />
    </>
  ),
  // 一条点评
  'rate.nwst.edu.cn': (
    <>
      <path fill="#d2481f" d="M6 2.5h20A4.5 4.5 0 0 1 30.5 7v13a4.5 4.5 0 0 1-4.5 4.5H15.5L8 30.5v-6H6A4.5 4.5 0 0 1 1.5 20V7A4.5 4.5 0 0 1 6 2.5z" />
      <path fill="#fff" d="m16 5.3 2.5 5.2 5.7.8-4.1 4 1 5.7-5.1-2.7-5.1 2.7 1-5.7-4.1-4 5.7-.8z" />
    </>
  ),
  // 梧桐叶
  'lug.nwst.edu.cn': (
    <g transform="translate(-1.8 -1.3) scale(.37)">
      <path fill="#2a8a52" d={LEAF} />
      <path d="M48 62V26M48 62l22-23M48 62 26 39" fill="none" stroke="#fff" strokeWidth="4.5" strokeLinecap="round" />
      <path d="M48 62c0 10 1 18 4 26" fill="none" stroke="#2a8a52" strokeWidth="6" strokeLinecap="round" />
    </g>
  ),
  // 芯片，中间是一〇八的〇
  'next.108.nwst.edu.cn': (
    <>
      <path d="M10.5 1.5v29M16 1.5v29M21.5 1.5v29M1.5 10.5h29M1.5 16h29M1.5 21.5h29" stroke="#8ea6c9" strokeWidth="2.2" />
      <rect x="4.5" y="4.5" width="23" height="23" rx="3.5" fill="#1c3a6b" />
      <circle cx="16" cy="16" r="6.3" fill="none" stroke="#5fd0f0" strokeWidth="3.2" />
    </>
  ),
  // 无线信号
  'nic.nwst.edu.cn': (
    <g fill="none" stroke="#0d8a8f" strokeWidth="3.6" strokeLinecap="round">
      <path d="M2.5 12.5a19 19 0 0 1 27 0" />
      <path d="M7.6 18a11.8 11.8 0 0 1 16.8 0" />
      <circle cx="16" cy="25" r="3.2" fill="#0d8a8f" stroke="none" />
    </g>
  ),
  // 展开的校园地图和一个定位点
  'campus.nwst.edu.cn': (
    <>
      <path fill="#7cb86a" d="m1.5 9 9.5-3.5v21.5L1.5 30.5zM21 9l9.5-3.5V27L21 30.5z" />
      <path fill="#a9d69a" d="M11 5.5 21 9v21.5L11 27z" />
      <path fill="#d9372c" d="M18 1a7.5 7.5 0 0 1 7.5 7.5C25.5 14 18 21.5 18 21.5S10.5 14 10.5 8.5A7.5 7.5 0 0 1 18 1z" />
      <circle cx="18" cy="8.4" r="2.9" fill="#fff" />
    </>
  ),
  // 架上三本书
  'lib.nwst.edu.cn': (
    <>
      <path fill="#a3312a" d="M2.5 4h7.5v22.5H2.5z" />
      <path fill="#e0a52e" d="M11 7.5h6.5v19H11z" />
      <path fill="#23588f" d="m18.3 7.7 6.3-1.9 5.6 18.8-6.3 1.9z" />
      <path fill="#fff" d="M4.2 8h4.1v2H4.2zM4.2 20.5h4.1v2H4.2zM12.5 11.5h3.5v2h-3.5zM20.4 11.2l3.4-1 .6 1.9-3.4 1z" />
      <path fill="#5b4632" d="M1 27.3h30V30H1z" />
    </>
  ),
  // 凤凰栖梧桐，掉下来的一根翎羽
  'llm.nwst.edu.cn': (
    <>
      <path d="M2.5 29.5 13 19" stroke="#5b3f9e" strokeWidth="3" strokeLinecap="round" />
      <path fill="#6d49c4" d="M30.5 1.5c.8 10.7-.9 17.2-5 21.2-4.3 4.2-10.7 4.2-14.4.4-3.8-3.7-3.8-10.1.4-14.4 4-4.1 9.3-6.4 19-7.2z" />
      <circle cx="18.8" cy="15.3" r="6" fill="#f3b8e0" />
      <circle cx="18.8" cy="15.3" r="2.9" fill="#3a2478" />
    </>
  ),
  // 一边是实物，一边是镜像
  'mirrors.lug.nwst.edu.cn': (
    <>
      <path fill="#1f7a4d" d="M13 5v22H1.5z" />
      <path d="M20.3 9.6v16.1h8.4z" fill="none" stroke="#1f7a4d" strokeWidth="2.4" strokeLinejoin="round" />
      <path d="M16.5 2v28" stroke="#8fb8a2" strokeWidth="2" strokeDasharray="4 2.7" />
    </>
  ),
  'tools.lug.nwst.edu.cn': (
    <path
      fill="#3d5a50"
      d="M29.8 8.3a8.3 8.3 0 0 1-11 9.9L8.6 28.4a3.6 3.6 0 0 1-5-5L13.8 13.2a8.3 8.3 0 0 1 9.9-11L18.8 7.1l1.1 5 5 1.1z"
    />
  ),
  'git.lug.nwst.edu.cn': (
    <>
      <path d="M8.5 7v18M8.5 21c0-6 14-3.5 14-10.5" fill="none" stroke="#2a3a33" strokeWidth="3.2" />
      <circle cx="8.5" cy="6.5" r="4.7" fill="#1f7a4d" />
      <circle cx="8.5" cy="25.5" r="4.7" fill="#1f7a4d" />
      <circle cx="23" cy="8.5" r="4.7" fill="#e5862b" />
    </>
  ),
  'shell.lug.nwst.edu.cn': (
    <>
      <rect x="1.5" y="3.5" width="29" height="25" rx="4.5" fill="#17211c" />
      <path d="m7.5 10.5 6 5.5-6 5.5M16.5 22h8" fill="none" stroke="#8fe0a8" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  'www.nwst.edu.cn': (
    <>
      <circle cx="16" cy="16" r="15" fill="#1f5fa8" />
      <g transform="translate(3.3 3.4) scale(.265)">
        <path fill="#fff" d={LEAF} />
        <path d="M48 62v26" stroke="#fff" strokeWidth="6" strokeLinecap="round" />
      </g>
    </>
  ),
  // 信封
  'mail.nwst.edu.cn': (
    <>
      <rect x="1.5" y="5" width="29" height="22" rx="3.5" fill="#1c7f87" />
      <path d="M3.5 8.5 16 18 28.5 8.5" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  // 放大镜
  'so.nwst.edu.cn': (
    <g fill="none" stroke="#2f6a4f" strokeLinecap="round">
      <circle cx="13.5" cy="13.5" r="9.5" strokeWidth="4" />
      <path d="M21 21l8 8" strokeWidth="5" />
    </g>
  ),
  // 下课铃
  '课后': (
    <>
      <path fill="#e0a02c" d="M16 3.5c5.8 0 9.3 4.2 9.3 10v6.2l3.2 4.8h-25l3.2-4.8v-6.2c0-5.8 3.5-10 9.3-10z" />
      <circle cx="16" cy="3.7" r="2.5" fill="#a86f12" />
      <path fill="#a86f12" d="M11.5 26h9a4.5 4.5 0 0 1-9 0z" />
    </>
  ),
}

/** 某个域名的图标；没有图标的老主机什么也不显示 */
export function Logo({ host }: { host: string }) {
  if (!Object.hasOwn(LOGOS, host)) return null
  return <svg className="fav" viewBox="0 0 32 32" aria-hidden>{LOGOS[host]}</svg>
}
