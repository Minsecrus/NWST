import { describe, expect, it, vi } from 'vitest'
import type { Io } from '../term'
import { gitCmd } from '../git/cmd'
import { machine } from './testkit'
import { createVfs, restore, snapshot } from './vfs'

const each = (cases: [string, string][]) => async () => {
  for (const [line, want] of cases) expect(await machine().run(line), line).toBe(want)
}

describe('词法与展开', () => {
  it('引号', each([
    [`echo 'a  $HOME' "b  $USER" c\\ d`, 'a  $HOME b  xz_lu c d\n'],
    [`echo "say \\"hi\\" \\$5 \\n"`, 'say "hi" $5 \\n\n'],
    [`echo a'b'"c"d`, 'abcd\n'],
    [`echo "" x ''`, ' x \n'],
    [`echo $'a\\tb'`, 'a\tb\n'],
    [`cat 'my file.txt' my\\ file.txt "my file.txt"`, 'space\nspace\nspace\n'],
  ]))
  it('变量', each([
    ['echo $USER ${HOME}/x $NOPE.', 'xz_lu /home/xz_lu/x .\n'],
    ['X=1; echo $X; X=2 env | grep ^X=; echo $X', '1\nX=2\n1\n'],
    ['A="1  2"; echo $A "$A"', '1 2 1  2\n'],
    ['false; echo $?; true; echo $?', '1\n0\n'],
    ['echo ${X:-dflt} ${USER#xz_} ${USER%_lu} ${#USER} ${USER/z/Z} ${USER:0:2} ${USER^^}', 'dflt lu xz 5 xZ_lu xz XZ_LU\n'],
    ['f=a.tar.gz; echo ${f%.*} ${f%%.*} ${f##*.}', 'a.tar a gz\n'],
    ['echo ~ ~/src "~" a~', '/home/xz_lu /home/xz_lu/src ~ a~\n'],
    ['echo $((1 + 2 * 3)) $((7 / 2)) $((2 ** 10)) $((5 > 3 ? 1 : 0))', '7 3 1024 1\n'],
    ['echo $((1/0))', 'bash: 1/0: division by 0 (error token is "0")\n'],
  ]))
  it('命令替换', each([
    ['echo $(echo hi) `echo yo`', 'hi yo\n'],
    ['echo "$(cat a.txt | wc -l) lines"', '3 lines\n'],
    ['echo $(echo $(echo deep))', 'deep\n'],
    ['x=$(ls src | head -1); echo "[$x]"', '[main.c]\n'],
    ['x=$(cd /; pwd); pwd; echo $x', '/home/xz_lu\n/\n'],
  ]))
  it('通配符', each([
    ['echo *.txt', 'a.txt b.txt my file.txt\n'],
    ['echo src/*.c src/util.? src/[a-m]*', 'src/main.c src/util.c src/util.c src/util.h src/main.c\n'],
    ['echo */main.c /home/*/a.txt', 'src/main.c /home/xz_lu/a.txt\n'],
    ['echo "*.txt" \\*.txt *.none', '*.txt *.txt *.none\n'],
    ['echo .h* [!a-l]*', '.hidden my file.txt src\n'],
    ['cat [m]*.txt', 'space\n'],
    ['echo {a,b}{1..3} {01..03} x{,y}', 'a1 a2 a3 b1 b2 b3 01 02 03 x xy\n'],
  ]))
  it('注释与别名', each([
    ['echo a # b', 'a\n'],
    ['echo a#b', 'a#b\n'],
    ['alias g="grep -i"; g BANANA a.txt', 'banana 1\n'],
    ["alias p='pwd; echo'; p x", '/home/xz_lu\nx\n'],
  ]))
})

describe('语法', () => {
  it('管道', each([
    ['cat b.txt | sort -k2 -n -r | head -n 1', 'date 9\n'],
    ['echo a | cat | cat -n', '     1\ta\n'],
    ['cd src | true; pwd', '/home/xz_lu\n'],
    ['ls /nope | wc -l', "ls: cannot access '/nope': No such file or directory\n0\n"],
    ['ls /nope 2>&1 | wc -l', '1\n'],
    ['ls /nope |& wc -l', '1\n'],
  ]))
  it('重定向', each([
    ['echo a > f; echo b >> f; cat f', 'a\nb\n'],
    ['echo a>f; cat <f', 'a\n'],
    ['ls /nope 2>/dev/null; echo $?', '2\n'],
    ['ls /nope a.txt > f 2>&1; cat f', "ls: cannot access '/nope': No such file or directory\na.txt\n"],
    ['ls /nope a.txt 2>&1 >f; cat f', "ls: cannot access '/nope': No such file or directory\na.txt\n"],
    ['ls /nope &> f; wc -l < f', '1\n'],
    ['echo x >&2 2>/dev/null', 'x\n'],
    ['> new; ls new; cat new', 'new\n'],
    ['echo x > /etc/passwd', 'bash: /etc/passwd: Permission denied\n'],
    ['cat < nope; echo $?', 'bash: nope: No such file or directory\n1\n'],
    ['echo hi > src', 'bash: src: Is a directory\n'],
    ['cat <<< "x y"', 'x y\n'],
    ['cat <<EOF\n$USER\n  b\nEOF', 'xz_lu\n  b\n'],
    ["cat <<'EOF' | tr a-z A-Z\n$user\nEOF", '$USER\n'],
    ['echo "x" 1>f 2>g; cat f g', 'x\n'],
    ['cat a.txt > a.txt; wc -c a.txt', '0 a.txt\n'],
  ]))
  it('与或与顺序', each([
    ['true && echo y || echo n', 'y\n'],
    ['false && echo y || echo n', 'n\n'],
    ['false || false; echo $?', '1\n'],
    ['echo a; echo b;', 'a\nb\n'],
    ['! true; echo $?', '1\n'],
    ['(cd /; pwd); pwd', '/\n/home/xz_lu\n'],
    ['{ echo a; echo b; } | tac', 'b\na\n'],
  ]))
  it('控制流与函数', each([
    ['for i in 1 2 3; do echo -n $i; done; echo', '123\n'],
    ['for f in *.txt; do echo "$f"; done | wc -l', '3\n'],
    ['if [ -d src ]; then echo dir; else echo no; fi', 'dir\n'],
    ['if [ 3 -lt 2 ]; then echo a; elif test -f a.txt; then echo b; fi', 'b\n'],
    ['i=0; while [ $i -lt 3 ]; do i=$((i+1)); [ $i = 2 ] && continue; echo $i; done', '1\n3\n'],
    ['while read a b; do echo "$b-$a"; done < a.txt', '3-apple\n1-banana\n2-cherry\n'],
    ['hi() { echo "hi $1"; return 3; }; hi bob; echo $?', 'hi bob\n3\n'],
    ['echo done if then', 'done if then\n'],
    ['case main.c in *.h|*.hpp) echo head;; *.c) echo code; echo x;; *) echo other;; esac', 'code\nx\n'],
    ['x=3; while (( x > 0 )); do echo -n $x; ((x--)); done; echo', '321\n'],
    ['(( 2 > 3 )) || echo no; ((y = 2 * 4)); echo $y', 'no\n8\n'],
    ['cat /dev/null; echo x | tee /dev/null', 'x\n'],
    ['for i in 1 2; do for j in a b; do [ $j = b ] && break; echo $i$j; done; done', '1a\n2a\n'],
  ]))
  it('语法错误', each([
    ['echo a | | b', "bash: syntax error near unexpected token `|'\n"],
    ['&& x', "bash: syntax error near unexpected token `&&'\n"],
    ['echo "abc', 'bash: unexpected EOF while looking for matching `"\'\n'],
    ['echo a >', "bash: syntax error near unexpected token `newline'\n"],
    [')', "bash: syntax error near unexpected token `)'\n"],
 ['case x in a) echo', 'bash: syntax error: unexpected end of file\n'],
    ['if true; then', 'bash: syntax error: unexpected end of file\n'],
    ['echo ${a b}', 'bash: ${a b}: bad substitution\n'],
  ]))
  it('找不到命令', async () => {
    const m = machine()
    expect(await m.run('foo --bar')).toBe('bash: foo: command not found\n')
    expect(m.sh.status).toBe(127)
    expect(await m.run('./a.txt')).toBe('bash: ./a.txt: Permission denied\n')
    expect(await m.run('./nope')).toBe('bash: ./nope: No such file or directory\n')
    expect(await m.run('src')).toBe('bash: src: command not found\n')
    expect(await m.run('/bin/echo x')).toBe('x\n')
  })
  it('死循环会被终止', async () => {
    expect(await machine().run('while true; do :; done; echo after')).toBe('Killed\n')
  })
  it('脚本', async () => {
    const m = machine()
    await m.run("printf '#!/bin/bash\\necho \"$0 $# $1\"\\nexit 4\\n' > t.sh")
    expect(await m.run('./t.sh')).toBe('bash: ./t.sh: Permission denied\n')
    expect(await m.run('chmod +x t.sh; ./t.sh one two; echo $?')).toBe('./t.sh 2 one\n4\n')
    expect(m.sh.exiting).toBe(false)
    expect(await m.run('bash t.sh q')).toBe('t.sh 1 q\n')
  })
})

describe('权限', () => {
  it('读写看属主位和 other 位', each([
    ['cat /etc/shadow', 'cat: /etc/shadow: Permission denied\n'],
    ['ls /root', "ls: cannot open directory '/root': Permission denied\n"],
    ['cat /root/note', 'cat: /root/note: Permission denied\n'],
    ['cd /root', 'bash: cd: /root: Permission denied\n'],
    ['rm /etc/passwd', "rm: cannot remove '/etc/passwd': Permission denied\n"],
    ['touch /x', "touch: cannot touch '/x': Permission denied\n"],
    ['mkdir /etc/d', "mkdir: cannot create directory '/etc/d': Permission denied\n"],
    ['touch /tmp/mine && ls /tmp', 'mine  other.txt\n'],
    ['rm /tmp/other.txt', "rm: cannot remove '/tmp/other.txt': Operation not permitted\n"],
    ['chmod 000 a.txt; cat a.txt', 'cat: a.txt: Permission denied\n'],
    ['chmod 777 /etc/passwd', "chmod: changing permissions of '/etc/passwd': Operation not permitted\n"],
    ['chmod -w a.txt; echo x > a.txt', 'bash: a.txt: Permission denied\n'],
  ]))
  it('root 不受限', async () => {
    const m = machine(undefined, { user: 'root', home: '/root' })
    expect(await m.run('cat /etc/shadow; echo; rm /tmp/other.txt; ls /tmp | wc -l')).toBe('secret\n0\n')
    expect(m.sh.prompt()).toContain('#')
  })
  it('只允许部分命令', async () => {
    const m = machine(undefined, { allow: ['ls', 'cat'] })
    expect(await m.run('rm a.txt')).toBe('bash: rm: command not found\n')
    expect(await m.run('cat a.txt | head -1')).toBe('bash: head: command not found\n')
    expect(await m.run('cd src && ls')).toBe('main.c  util.c  util.h\n')
  })
  it('配额', async () => {
    const vfs = createVfs({ '/home/u/a': 'x' }, { quota: 100 })
    vfs.write('/home/u/b', 'y'.repeat(60))
    expect(() => vfs.write('/home/u/c', 'y'.repeat(60))).toThrow('Disk quota exceeded')
  })
})

describe('补全', () => {
  const c = (line: string) => machine().sh.complete(line)
  it('命令名', () => {
    expect(c('unam')).toEqual({ line: 'uname ' })
    expect(c('sha')).toEqual({ line: 'sha', list: ['sha1sum', 'sha256sum', 'sha384sum', 'sha512sum'] })
    expect(c('sha2')).toEqual({ line: 'sha256sum ' })
    expect(c('xar')).toEqual({ line: 'xargs ' })
    expect(c('un').list).toEqual(['unalias', 'uname', 'uniq', 'unset', 'unxz', 'unzip'])
    expect(c('cat a.txt | hea')).toEqual({ line: 'cat a.txt | head ' })
    expect(c('x=$(hea').line).toBe('x=$(head ')
  })
  it('路径', () => {
    expect(c('cat a')).toEqual({ line: 'cat a.txt ' })
    expect(c('cat s')).toEqual({ line: 'cat src/' })
    expect(c('cat src/u')).toEqual({ line: 'cat src/util.' })
    expect(c('cat src/util.')).toEqual({ line: 'cat src/util.', list: ['util.c', 'util.h'] })
    expect(c('cat m')).toEqual({ line: 'cat my\\ file.txt ' })
    expect(c('cat "my')).toEqual({ line: 'cat "my file.txt" ' })
    expect(c('cat /ho')).toEqual({ line: 'cat /home/' })
    expect(c('cat ~/sr')).toEqual({ line: 'cat ~/src/' })
    expect(c('cat <sr')).toEqual({ line: 'cat <src/' })
    expect(c('cat zzz')).toEqual({ line: 'cat zzz' })
    expect(c('cat .')).toEqual({ line: 'cat .hidden ' })
  })
  it('cd 只补目录，git 补子命令，$ 补变量', () => {
    expect(c('cd ')).toEqual({ line: 'cd src/' })
    const g = (line: string) => machine(undefined, { cmds: { git: gitCmd } }).sh.complete(line)
    expect(g('git che').list).toEqual(['checkout', 'cherry-pick'])
    expect(g('git stat')).toEqual({ line: 'git status ' })
    expect(c('echo $LOGN')).toEqual({ line: 'echo $LOGNAME ' })
  })
})

describe('会话', () => {
  it('回调与返回值不带颜色', async () => {
    const onRun = vi.fn()
    const m = machine(undefined, { onRun })
    const r = await m.sh.run('grep apple a.txt', m.io)
    expect(r).toEqual({ output: 'apple 3\n', code: 0 })
    expect(onRun).toHaveBeenCalledExactlyOnceWith('grep apple a.txt', 'apple 3\n', 0)
    expect(await m.raw('grep apple a.txt')).toContain('\x1b[1;31mapple\x1b[0m')
    expect(await m.raw('grep apple a.txt | cat')).toBe('apple 3\n')
  })
  it('外来命令进管道时去掉颜色', async () => {
    const m = machine(undefined, { cmds: { red: (c) => c.out('\x1b[31mr\x1b[0m') } })
    expect(await m.raw('red')).toBe('\x1b[31mr\x1b[0m\n')
    expect(await m.raw('red | cat')).toBe('r\n')
  })
  it('历史、续行与退出', async () => {
    const m = machine()
    const typed = ['echo one', '!!', 'echo "a', 'b"', 'echo x \\', 'y', 'history 2', '!zzz', 'exit 3']
    let out = ''
    const prompts: string[] = []
    const io: Io = {
      ...m.io,
      closed: false,
      print: (t = '') => void (out += t + '\n'),
      write: (t) => void (out += t),
      ask: async (p) => (prompts.push(p.replace(/\x1b\[[0-9;]*m/g, '')), typed.shift()!),
    }
    await m.sh.repl(io)
    expect(out).toBe('one\necho one\none\na\nb\nx y\n    3  echo x \\\ny\n    4  history 2\nbash: !zzz: event not found\n')
    expect(prompts.filter((p) => p === '> ')).toHaveLength(2)
    expect(prompts[0]).toBe('xz_lu@freeshell:~$ ')
    expect(m.sh.status).toBe(3)
  })
  it('存档只记差异', async () => {
    const m = machine()
    expect(snapshot(m.vfs)).toEqual({ set: {}, del: [] })
    await m.run('echo new > n.txt; rm -r src; mkdir -p d/e; mv a.txt d; chmod 600 b.txt')
    const s = JSON.parse(JSON.stringify(snapshot(m.vfs)))
    expect(s.del.sort()).toEqual(['/home/xz_lu/a.txt', '/home/xz_lu/src'])
    const n = machine()
    restore(n.vfs, s)
    expect(await n.run('ls; cat n.txt d/a.txt; stat -c %a b.txt')).toBe(await m.run('ls; cat n.txt d/a.txt; stat -c %a b.txt'))
    expect(snapshot(n.vfs)).toEqual(s)
  })
})
