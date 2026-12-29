import { game } from '@/kernel/store'

const LEAF = String.raw`
        /\
     /\/  \/\        NWLUG
     \      /        南梧科学技术大学开物开源协会
   <  \    /  >      你打开了 F12，那你应该来参加我们的周三小聚。
    \__\  /__/
        ||
        ||
`

declare global {
  interface Window {
    d04_diag?: () => unknown
    nwlug_help?: () => void
  }
}

export function installConsole() {
  console.log('%c' + LEAF, 'color:#21604a;font-family:monospace')
  console.warn('[d04_sync_adapter] legacy course hook active (ref: 011400)')
  window.d04_diag = () => {
    const s = game()
    return { adapter: 'd04_sync_adapter', ref: '011400', dept: 'D04 (merged 2015)', upstream: s.net === 'lab' ? 'local' : 'unreachable from browser', course: 'CS1000A.00' }
  }
  window.nwlug_help = () => console.log('退不掉的课，先看它的回执。回执看不懂，就去查它的旧课号。\n周三晚七点，东图活动室，来不来都行。')
}
