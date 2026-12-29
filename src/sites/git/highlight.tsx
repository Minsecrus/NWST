import type { ReactNode } from 'react'

/** 每种语言一条正则，三个分组依次是注释、字符串、关键字 */
const C = /(\/\*[\s\S]*?\*\/|\/\/[^\n]*)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|(?<=#[ \t]*include[ \t]*)<[^>\n]+>)|(^[ \t]*#[ \t]*\w+|\b(?:auto|break|case|char|const|continue|default|do|double|else|enum|extern|float|for|goto|if|int|long|register|return|short|signed|sizeof|static|struct|switch|typedef|union|unsigned|void|volatile|while)\b)/gm
const SH = /((?<=^|\s)#[^\n]*)|("(?:\\.|[^"\\])*"|'[^']*')|(\b(?:if|then|else|elif|fi|for|while|do|done|case|esac|in|continue|break|exit|return|function)\b)/gm
const PY = /(#[^\n]*)|("""[\s\S]*?"""|f?"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|(\b(?:and|as|break|continue|def|elif|else|except|finally|for|from|if|import|in|is|lambda|None|not|or|return|try|while|with|yield)\b)/gm
const MAKE = /(#[^\n]*)|(\$[({][^)}\n]*[)}]|\$[@<^*$]\w*)|(^[\w.$() /-]+(?=:(?!=)))/gm
const ASM = /(;[^\n]*)|("(?:\\.|[^"\\\n])*")|((?<=^|\s)(?:\.[A-Z]+|ADD|AND|NOT|JMP|RET|JSRR?|LD[IR]?|LEA|ST[IR]?|TRAP|GETC|OUT|PUTS|IN|HALT|BRn?z?p?)(?=\s|$))/gm
const CONF = /(^[ \t]*#[^\n]*)|("[^"\n]*")|(^config \w+(?!.))/gm
const MD = /(<!--[\s\S]*?-->)|(^```[\s\S]*?^```|`[^`\n]+`)|(^#{1,6} [^\n]*)/gm

const BY_EXT: Record<string, RegExp> = { c: C, h: C, sh: SH, py: PY, asm: ASM, hex: ASM, conf: CONF, txt: CONF, md: MD }
const CLASS = ['git-c', 'git-s', 'git-k']

export const extOf = (path: string) => path.split('/').pop()!.split('.').slice(1).pop() ?? ''

/** 整段着色后按行切开 */
export function highlight(text: string, path: string): ReactNode[][] {
  const re = /(^|\/)Makefile$/.test(path) ? MAKE : BY_EXT[extOf(path)]
  const rows: ReactNode[][] = [[]]
  let key = 0
  const put = (s: string, cls?: string) =>
    s.split('\n').forEach((part, i) => {
      if (i) rows.push([])
      if (part) rows[rows.length - 1].push(cls ? <span key={key++} className={cls}>{part}</span> : part)
    })
  const body = text.replace(/\n$/, '')
  let at = 0
  if (re)
    for (const m of body.matchAll(re)) {
      if (!m[0]) continue
      put(body.slice(at, m.index))
      put(m[0], CLASS[[m[1], m[2], m[3]].findIndex((g) => g !== undefined)])
      at = m.index + m[0].length
    }
  put(body.slice(at))
  return rows
}
