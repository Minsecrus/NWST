/** 从终端输出或文件内容判断截到了什么 */
export function tagsOf(text: string): string {
  const t: string[] = []
  const put = (tag: string, re: RegExp) => re.test(text) && t.push(tag)
  put('roster', /Guide_Node\s+agent0/)
  put('protocol', /促成到课/)
  put('r3', /occupancy=1\s+call cy_ops/)
  put('ir', /进\s+4\s+检修口/)
  put('room2014', /guide_node\s+那我们再核对一遍吧/)
  put('batch', /生效条件\s+2026-09-24|next batch prepared/)
  put('ap', /PB26160040\s+0\s+0/)
  put('scontrol', /Command=.*agent0_bridge\.py/)
  put('bridge', /PB%02d160040/)
  put('report', /D04 巡检清场报告/)
  put('purge', /DELETE alarms/)
  put('seal', /紧急封存令/)
  return t.join(' ')
}
/** 看见即记为线索的标记 */
export const markSeen = (tags: string, clue: (id: string) => void) => tags.split(' ').filter(Boolean).forEach(clue)
