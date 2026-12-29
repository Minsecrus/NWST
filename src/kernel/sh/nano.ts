import { Text, load, store, writable } from './edit'
import { width } from './fmt'
import { prompt } from './pager'
import type { Ctx } from './shell'
import type { Key } from './tty'

/** 桌面版没有外面那层浏览器抢快捷键 */
const framed = '__TAURI_INTERNALS__' in globalThis
const pad = (s: string, w: number) => s + ' '.repeat(Math.max(0, w - width(s)))
const rx = (s: string) => new RegExp(s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i')

export async function nano(c: Ctx): Promise<number> {
  let start = ''
  const files = c.args.filter((a) => (/^\+\d/.test(a) ? ((start = a.slice(1)), false) : !a.startsWith('-')))
  const s = c.screen()
  if (!s) return c.err('Standard output is not a terminal'), 1
  let name = files[0] ?? ''
  const f = load(c, name)
  if (f.why) {
    s.close()
    c.err(f.why === 'Is a directory' ? `"${name}" is a directory` : `Error reading ${name}: ${f.why}`)
    return 1
  }
  const t = new Text(f.text)
  if (start) t.move(Number(start) - 1, 0)
  let note = !name ? '' : f.fresh ? 'New File' : writable(c, name) ? `Read ${t.text ? t.lines.length : 0} line${t.lines.length === 1 && t.text ? '' : 's'}` : `File '${name}' is unwritable`
  let clip = ''
  let cutting = false
  let find = ''
  let typing = false
  // 网页版里 Ctrl+W 会被外面的浏览器拿去关页面，F6 是 nano 自带的另一个键
  const where = framed ? '^W' : 'F6'
  const KEYS = [[['^G', 'Help'], ['^O', 'Write Out'], [where, 'Where Is'], ['^K', 'Cut'], ['^C', 'Location'], ['M-U', 'Undo']], [['^X', 'Exit'], ['^R', 'Read File'], ['^\\', 'Replace'], ['^U', 'Paste'], ['^/', 'Go To Line'], ['M-E', 'Redo']]]
  const YES = [[[' Y', 'Yes']], [[' N', 'No'], ['^C', 'Cancel']]]
  const PROMPT = [[], [['^C', 'Cancel']]]
  const draw = (bar: string | null = null, at = 0, keys: string[][][] = KEYS) => {
    const v = t.view(s.rows - 4, s.cols)
    const title = pad(`  GNU nano ${c.sh.opts.box ? '2.2.4' : '7.2'}`, 26)
    const mid = name || 'New Buffer'
    const right = t.dirty ? 'Modified  ' : '          '
    const n = Math.max(2, Math.min(6, Math.floor(s.cols / 15)))
    const cell = Math.floor(s.cols / n)
    const help = keys.map((r) => r.slice(0, n).map(([k, w]) => `\x1b[7m${k}\x1b[0m ${pad(w, cell - k.length - 1)}`).join(''))
    const line = bar !== null ? `\x1b[7m${pad(bar, s.cols)}\x1b[0m` : note ? ' '.repeat(Math.max(0, Math.floor((s.cols - width(note) - 4) / 2))) + `\x1b[7m[ ${note} ]\x1b[0m` : ''
    s.draw([`\x1b[7m${pad(title + ' '.repeat(Math.max(0, Math.floor((s.cols - width(mid)) / 2) - 26)) + mid, s.cols - right.length) + right}\x1b[0m`, ...v.rows, line, ...help], bar !== null ? [s.rows - 3, at] : [v.cursor[0] + 1, v.cursor[1]])
  }
  const ask = (lead: string, init = '') => prompt(s, (b, at) => draw(b, at, PROMPT), lead, init)
  const save = async (): Promise<boolean> => {
    const to = await ask('File Name to Write: ', name)
    if (!to) return (note = 'Cancelled'), false
    const why = store(c, to, t.text)
    if (why) return (note = `Error writing ${to}: ${why}`), false
    name = to
    t.saved = t.text
    note = `Wrote ${t.text ? t.lines.length : 0} line${t.lines.length === 1 && t.text ? '' : 's'}`
    return true
  }
  /** 连着打字算一次改动，撤销时一起退 */
  const change = (type = false) => {
    if (!type || !typing) t.mark()
    typing = type
  }
  try {
    for (;;) {
      draw()
      const { k, text }: Key = await s.key()
      note = ''
      if (k !== 'C-k') cutting = false
      if (text) {
        change(k.length === 1)
        t.insert(k)
        continue
      }
      const h = s.rows - 4
      if (!/^(Backspace|Delete|C-h|C-d)$/.test(k)) typing = false
      switch (k) {
        case 'Enter':
        case 'C-m': {
          change()
          t.insert('\n')
          break
        }
        case 'Tab':
          change()
          t.insert('\t')
          break
        case 'Backspace':
        case 'C-h':
          if (!t.x && !t.y) break
          change(true)
          if (t.x) t.cut({ y: t.y, x: t.x - 1 }, { y: t.y, x: t.x })
          else t.cut({ y: t.y - 1, x: t.lines[t.y - 1].length }, { y: t.y, x: 0 })
          break
        case 'Delete':
        case 'C-d':
          if (t.x < t.line.length) change(true), t.cut({ y: t.y, x: t.x }, { y: t.y, x: t.x + 1 })
          else if (t.y < t.lines.length - 1) change(true), t.cut({ y: t.y, x: t.x }, { y: t.y + 1, x: 0 })
          break
        case 'ArrowLeft':
        case 'C-b':
          if (t.x) t.move(t.y, t.x - 1)
          else if (t.y) t.move(t.y - 1, Infinity)
          break
        case 'ArrowRight':
        case 'C-f':
          if (t.x < t.line.length) t.move(t.y, t.x + 1)
          else if (t.y < t.lines.length - 1) t.move(t.y + 1, 0)
          break
        case 'ArrowUp':
        case 'C-p':
          t.move(t.y - 1, t.want, true)
          break
        case 'ArrowDown':
        case 'C-n':
          t.move(t.y + 1, t.want, true)
          break
        case 'Home':
        case 'C-a':
          t.move(t.y, 0)
          break
        case 'End':
        case 'C-e':
          t.move(t.y, Infinity)
          break
        case 'PageUp':
        case 'C-y':
          t.move(t.y - h + 2, 0)
          break
        case 'PageDown':
        case 'C-v':
          t.move(t.y + h - 2, 0)
          break
        case 'M-\\':
        case 'C-Home':
          t.move(0, 0)
          break
        case 'M-/':
        case 'C-End':
          t.move(Infinity, Infinity)
          break
        case 'C-k': {
          t.mark()
          const y = t.y
          if (!cutting) clip = ''
          clip += t.line + '\n'
          t.lines.splice(y, 1)
          if (!t.lines.length) t.lines = ['']
          t.move(y, 0)
          cutting = true
          break
        }
        case 'M-6':
          clip = t.line + '\n'
          note = 'Copied 1 line'
          t.move(t.y + 1, 0)
          break
        case 'C-u':
          if (clip) change(), t.insert(clip)
          break
        case 'M-u':
          note = t.undo() ? 'Undid action' : 'Nothing to undo'
          break
        case 'M-e':
          note = t.undo(true) ? 'Redid action' : 'Nothing to redo'
          break
        case 'C-c':
          note = `line ${t.y + 1}/${t.lines.length} (${Math.round(((t.y + 1) / t.lines.length) * 100)}%), col ${t.x + 1}/${t.line.length + 1} (${Math.round(((t.x + 1) / (t.line.length + 1)) * 100)}%)`
          break
        case 'C-/':
        case 'C-_':
        case 'M-g': {
          const n = await ask('Enter line number, column number: ')
          const m = /^\s*(\d+)?\s*(?:[,\s]\s*(\d+))?/.exec(n ?? '')
          if (n && m) t.move(m[1] ? Number(m[1]) - 1 : t.y, m[2] ? Number(m[2]) - 1 : 0)
          else note = 'Cancelled'
          break
        }
        case 'C-w':
        case 'F6':
        case 'M-w': {
          if (k !== 'M-w' || !find) {
            const q = await ask(`Search${find ? ` [${find}]` : ''}: `)
            if (q === null) {
              note = 'Cancelled'
              break
            }
            find = q || find
          }
          if (!find) break
          const hit = t.search(rx(find))
          if (hit) t.move(hit.y, hit.x), (note = hit.wrapped ? 'Search Wrapped' : '')
          else note = `"${find}" not found`
          break
        }
        case 'C-\\':
        case 'M-r': {
          const a = await ask('Search (to replace): ', find)
          if (!a) break
          const b = await ask('Replace with: ')
          if (b === null) break
          find = a
          let [n, all] = [0, false]
          t.mark()
          let hit = t.search(rx(a), false, { y: t.y, x: t.x - 1 })
          const from = { y: t.y, x: t.x }
          while (hit && !(hit.wrapped && (hit.y > from.y || (hit.y === from.y && hit.x >= from.x)))) {
            t.move(hit.y, hit.x)
            let yes = all
            if (!all) {
              draw('Replace this instance? ', 23, [[[' Y', 'Yes'], [' A', 'All']], [[' N', 'No'], ['^C', 'Cancel']]])
              const r = (await s.key()).k.toLowerCase()
              if (r === 'c-c' || r === 'escape') break
              yes = r === 'y' || r === 'a'
              all = r === 'a'
            }
            if (yes) {
              t.cut({ y: hit.y, x: hit.x }, { y: hit.y, x: hit.x + hit.len })
              t.insert(b)
              n++
            }
            hit = t.search(rx(a), false, { y: t.y, x: t.x - (yes ? 1 : 0) })
          }
          note = `Replaced ${n} occurrence${n === 1 ? '' : 's'}`
          break
        }
        case 'C-r': {
          const n = await ask('File to insert: ')
          if (!n) break
          const g = load(c, n)
          if (g.why || g.fresh) note = g.why ? `Error reading ${n}: ${g.why}` : `"${n}" not found`
          else change(), t.insert(g.text)
          break
        }
        case 'C-g':
        case 'F1':
          note = '^O 存盘，^X 退出，^K 剪掉一行，^U 贴回来，M-U 撤销'
          break
        case 'C-o':
        case 'C-s':
        case 'F3':
          if (k === 'C-s' && name) {
            const why = store(c, name, t.text)
            if (!why) t.saved = t.text
            note = why ? `Error writing ${name}: ${why}` : `Wrote ${t.lines.length} lines`
          } else await save()
          break
        case 'C-x':
        case 'F2': {
          if (!t.dirty) return 0
          draw('Save modified buffer? ', 22, YES)
          let r = ''
          while (!/^(y|n|C-c|Escape)$/i.test((r = (await s.key()).k)));
          if (/^n$/i.test(r)) return 0
          if (/^y$/i.test(r) && (await save())) return 0
          if (/^(C-c|Escape)$/.test(r)) note = 'Cancelled'
          break
        }
        case 'C-l':
        case 'Resize':
        case 'Escape':
          break
        default:
          note = /^[CM]-/.test(k) ? `Unbound key: ${k.startsWith('C-') ? '^' + k.slice(2).toUpperCase() : 'M-' + k.slice(2).toUpperCase()}` : ''
      }
    }
  } finally {
    s.close()
  }
}
