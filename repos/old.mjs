import { readFileSync } from 'node:fs'

/** files/ 里放的是最后的样子。早先的版本从它倒推：一对一对地把新的换回旧的 */
export const back = (here) => (file, ...pairs) =>
  pairs.reduce((t, [now, then]) => {
    if (t.split(now).length !== 2) throw new Error(`${file} 里找到 ${t.split(now).length - 1} 处：${now}`)
    return t.replace(now, () => then)
  }, readFileSync(new URL('files/' + file, here), 'utf8').replace(/\r\n/g, '\n'))
