import { describe, expect, it } from 'vitest'
import { machine, terminal } from './testkit'

const P = 'xz_lu@freeshell:~$ '

describe('键盘输入', () => {
  it('cat > 文件，Ctrl+D 收尾', async () => {
    const t = terminal()
    await t.type('cat > hello.txt', 'line one', '第二行')
    t.con.eof()
    await t.settle()
    expect(t.vfs.read('/home/xz_lu/hello.txt')).toBe('line one\n第二行\n')
    expect(await t.type('wc -l hello.txt')).toContain('2 hello.txt')
  })
  it('read、sort、grep 都向键盘要', async () => {
    const t = terminal()
    expect(await t.type('read -p "name: " n', 'lu', 'echo "[$n]"')).toContain('name: lu\n')
    expect(t.text()).toContain('[lu]\n')
    await t.type('sort', 'b', 'a')
    t.con.eof()
    await t.settle()
    expect(t.text()).toMatch(/b\na\na\nb\n/)
    expect(await t.type('grep -i x', 'foo', 'Xbar')).toContain('foo\nXbar\nXbar\n')
    t.con.eof()
    await t.settle()
    expect(await t.type('while read l; do echo "<$l>"; done < a.txt')).toContain('<apple 3>\n<banana 1>\n<cherry 2>\n')
  })
  it('Ctrl+C：放弃没写完的引号，停下循环和 sleep，状态是 130', async () => {
    const t = terminal()
    await t.type("echo it's")
    expect(t.con.asking!.prompt).toBe('> ')
    t.con.interrupt()
    await t.settle()
    expect(t.con.asking!.prompt).toContain('$ ')
    t.con.submit('while true; do :; done')
    await t.wait(60)
    expect(t.con.asking).toBeNull()
    t.con.interrupt()
    expect(await t.type('echo $?')).toContain('130\n')
    t.con.submit('sleep 100; echo no')
    await t.wait(30)
    t.con.interrupt()
    await t.settle()
    expect(t.text()).not.toMatch(/^no$/m)
    await t.type('echo a > keep; cat >> keep', 'b')
    t.con.interrupt()
    await t.settle()
    expect(t.vfs.read('/home/xz_lu/keep')).toBe('a\nb\n')
  })
  it('提前敲的行排队；Ctrl+D 退出', async () => {
    const t = terminal()
    t.con.submit('sleep 0.05')
    t.con.submit('echo later')
    await t.wait(200)
    await t.settle()
    expect(t.text()).toContain('later\n')
    t.con.eof()
    await t.wait(20)
    expect(t.text().trimEnd()).toMatch(/exit$/)
    expect(t.sh.exiting).toBe(true)
  })
  it('套一层 bash，exit 只退里面那层', async () => {
    const t = terminal()
    await t.type('bash', 'X=1; cd src', 'exit')
    expect(await t.type('echo "[$X]"; pwd')).toContain('[]\n/home/xz_lu\n')
  })
})

describe('后台任务', () => {
  it('& jobs kill wait', async () => {
    const t = terminal()
    expect(await t.type('sleep 50 &')).toMatch(/\[1\] \d+\n/)
    expect(await t.type('jobs')).toContain('[1]+  Running                 sleep 50 &\n')
    await t.type('kill %1')
    await t.wait(120)
    expect(await t.type('')).toContain('[1]+  Terminated              sleep 50\n')
    expect(await t.type('(sleep 0.02; echo done > f) & wait; cat f')).toContain('done\n')
    expect(await t.type('kill 99999')).toContain('bash: kill: (99999) - No such process')
  })
  it('fork 炸弹只说一声', async () => {
    const t = terminal()
    const out = await t.type(':(){ :|:& };:')
    await t.wait(300)
    expect(out + t.text()).toContain('fork: Resource temporarily unavailable')
    expect(t.text().match(/unavailable/g)!.length).toBeLessThan(6)
    expect(await t.type('echo alive')).toContain('alive')
  })
})

describe('nano', () => {
  it('打开、改、存、退', async () => {
    const t = terminal()
    await t.type('nano a.txt')
    expect(t.screen()[0]).toContain('GNU nano')
    expect(t.screen()[1]).toBe('apple 3')
    await t.press('新的 <ArrowDown><C-k><End>!<C-o>')
    expect(t.screen().some((l) => l.startsWith('File Name to Write: a.txt'))).toBe(true)
    await t.press('<CR><C-x>')
    expect(t.con.full).toBeNull()
    expect(t.vfs.read('/home/xz_lu/a.txt')).toBe('新的 apple 3\ncherry 2!\n')
  })
  it('没存就退会问；查找', async () => {
    const t = terminal()
    await t.type('nano new.c')
    await t.press('int x;<C-x>y<CR>')
    expect(t.vfs.read('/home/xz_lu/new.c')).toBe('int x;\n')
    await t.type('nano b.txt')
    await t.press('<F6>date<CR>* <C-x>n')
    expect(t.vfs.read('/home/xz_lu/b.txt')).not.toContain('*')
  })
})

describe('vim', () => {
  const run = async (keys: string, text = 'one two three\nfoo(bar, baz)\nlast line\n') => {
    const t = terminal(machine({ '/home/xz_lu/f': text }))
    await t.type('vim f')
    await t.press(keys)
    if (t.con.full) await t.press('<Esc>:wq<CR>')
    expect(t.con.full).toBeNull()
    return t.vfs.read('/home/xz_lu/f')
  }
  const cases: [string, string][] = [
    ['ihi <Esc>:wq<CR>', 'hi one two three\nfoo(bar, baz)\nlast line\n'],
    ['dwjdd:x<CR>', 'two three\nlast line\n'],
    ['wcwTWO<Esc>', 'one TWO three\nfoo(bar, baz)\nlast line\n'],
    ['yyGp', 'one two three\nfoo(bar, baz)\nlast line\none two three\n'],
    ['Goend<Esc>ggOtop<Esc>', 'top\none two three\nfoo(bar, baz)\nlast line\nend\n'],
    ['x3xu', 'ne two three\nfoo(bar, baz)\nlast line\n'],
    ['xu<C-r>', 'ne two three\nfoo(bar, baz)\nlast line\n'],
    ['j$F(ci(x<Esc>', 'one two three\nfoo(x)\nlast line\n'],
    [':%s/a/A/g<CR>', 'one two three\nfoo(bAr, bAz)\nlAst line\n'],
    [':2,3d<CR>', 'one two three\n'],
    ['/ba<CR>nD', 'one two three\nfoo(bar, \nlast line\n'],
    ['vllld', 'two three\nfoo(bar, baz)\nlast line\n'],
    ['Vjd', 'last line\n'],
    ['dw..', '\nfoo(bar, baz)\nlast line\n'],
    ['jA;<Esc>k0rO', 'One two three\nfoo(bar, baz);\nlast line\n'],
    ['JJ', 'one two three foo(bar, baz) last line\n'],
    ['>>j2>>', '\tone two three\n\tfoo(bar, baz)\n\tlast line\n'],
    ['dG', '\n'.repeat(0)],
    ['a<CR>x<BS>y<Esc>', 'o\nyne two three\nfoo(bar, baz)\nlast line\n'],
  ]
  it.each(cases)('%s', async (keys, want) => expect(await run(keys)).toBe(want))
  it('没存不让退；只读文件写不进去；行号', async () => {
    const t = terminal()
    await t.type('vim a.txt')
    await t.press('x:q<CR>')
    expect(t.screen().at(-1)).toContain('E37: No write since last change')
    await t.press(':set nu<CR>')
    expect(t.screen()[0]).toBe('  1 pple 3')
    await t.press(':q!<CR>')
    expect(t.vfs.read('/home/xz_lu/a.txt')).toContain('apple')
    await t.type('vim /etc/passwd')
    await t.press('x:w<CR>')
    expect(t.screen().at(-1)).toContain("E45: 'readonly'")
    await t.press('ZQ')
    expect(t.con.full).toBeNull()
  })
})

describe('less', () => {
  it('翻页、查找、退出；短的 git 式分页直接打出来', async () => {
    const m = machine({ '/home/xz_lu/long': Array.from({ length: 100 }, (_, i) => `row ${i + 1}`).join('\n') + '\n' })
    const t = terminal(m)
    await t.type('less long')
    expect(t.screen()[0]).toBe('row 1')
    expect(t.screen().at(-1)).toBe('long')
    await t.press(' ')
    expect(t.screen()[0]).toBe('row 24')
    await t.press('/row 77<CR>')
    expect(t.screen()[0]).toBe('row 77')
    await t.press('G')
    expect(t.screen().at(-1)).toBe('(END)')
    await t.press('q')
    expect(t.con.full).toBeNull()
    expect(t.text().endsWith(P) || t.con.asking!.prompt.includes('$')).toBe(true)
  })
})
