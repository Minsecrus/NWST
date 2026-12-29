import type { ComponentType } from 'react'
import { lazily } from '@/kernel/load'

/** 校聊里的图片与现场静帧。每个场景是一个铺满容器的组件。 */
export const SCENES: Record<string, { C: ComponentType; ratio: number; alt: string }> = {
  plate: { C: lazily(() => import('./plate')), ratio: 4 / 3, alt: '草坪里的排风亭，铭牌上写着 GRID-M04 / D04-AUX' },
  bill: { C: lazily(() => import('./bill')), ratio: 9 / 14, alt: '共享单车账单：非停车区还车，调度费 2.00 元' },
  bookpage: { C: lazily(() => import('./bookpage')), ratio: 3 / 4, alt: '旧书第 19 页，页边有铅笔批注' },
  bookcard: { C: lazily(() => import('./bookcard')), ratio: 4 / 3, alt: '封底的借书卡放在窗边，窗外是老校区' },
  hatch: { C: lazily(() => import('./hatch')), ratio: 3 / 4, alt: '掀开的检修口，下面的灯亮着' },
  shelf: { C: lazily(() => import('./shelf')), ratio: 4 / 3, alt: '东图四楼 O231 书架，没有 1965 年的那本' },
}
