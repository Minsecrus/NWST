import { load } from '@/kernel/load'
import type { Beat } from '@/story/kit'
import type { World } from './ledger'
import type { Mail } from './mail'

/** 一卡通上的一笔，金额为负是支出 */
export interface Txn {
  id: string
  at: number
  where: string
  amount: number
}
/** 站内搜索收录的一页 */
export interface Page {
  title: string
  url: string
  text: string
}

/**
 * 每个站对外的那一面，写在自己文件夹的 world.ts 里，默认导出。
 * 都是纯函数，只看 World。这些文件会进首屏，不要在里面静态引入大数据。
 */
export interface Part {
  /** 因为玩家做过的事（或到了时间）而发给玩家的邮件，at 可以在将来 */
  mails?(w: World): Mail[]
  /** 玩家给某个地址写了信。认领就返回回信（可以是空数组，表示收到但没回）；不认识返回 undefined */
  answer?(m: Mail, w: World): Mail[] | undefined
  /** 一卡通流水 */
  txns?(w: World): Txn[]
  /** 支线对白：触发一次，不要碰主线用到的状态。只在主线没人说话时才轮到 */
  beats?: Beat[]
  /** 站内搜索的内容，用到时才加载。推进主线的关键页面不要收录 */
  pages?(): Promise<Page[]>
}

/** 各站的那一面。ready 之后才是满的 */
export const parts: Part[] = []

// 各自加载、各自出错：一个站坏了，别的站照常
const found = import.meta.glob<{ default: Part }>('../sites/*/world.ts')
export const ready = Promise.all(
  Object.entries(found).map(([path, get]) =>
    load(get).then(
      (m) => m.default,
      (e) => {
        console.error(path, e)
        return {} as Part
      },
    ),
  ),
).then((all) => void parts.push(...all))
