import { BOOKMARKS } from '@/sites/registry'
import { of, type World } from './ledger'

/** 书签栏：自带的，加上自己收藏的，去掉自己删掉的 */
export function bookmarks(w: Pick<World, 'acts'>): { url: string; title: string }[] {
  let out = BOOKMARKS.map(([title, url]) => ({ url, title }))
  for (const a of of(w, 'mark.add', 'mark.remove')) {
    out = out.filter((m) => m.url !== a.url)
    if (a.k === 'mark.add') out = [...out, { url: a.url, title: a.title }]
  }
  return out
}
