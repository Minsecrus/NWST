import { describe, expect, it } from 'vitest'
import { JOB, LAB } from '@/kernel/facts'
import letter from '@/data/override_letter.asc?raw'
import { machine } from './testkit'
import { makeSlurm, slurmCmds } from './slurm'

const each = (cases: [string, string][]) => async () => {
  for (const [line, want] of cases) expect(await machine().run(line), line).toBe(want)
}

describe('文件', () => {
  it('ls', each([
    ['ls', "a.txt  b.txt  'my file.txt'  src\n"],
    ['ls -a', ".  ..  .hidden  a.txt  b.txt  'my file.txt'  src\n"],
    ['ls | cat', 'a.txt\nb.txt\nmy file.txt\nsrc\n'],
    ['ls -l src | head -n 2', 'total 12\n-rw-r--r-- 1 xz_lu xz_lu 29 Nov 15  2014 main.c\n'],
    ['ls -ld src a.txt', '-rw-r--r-- 1 xz_lu xz_lu   26 Sep  1 09:00 a.txt\ndrwxr-xr-x 2 xz_lu xz_lu 4096 Sep  1 09:00 src\n'],
    ['ls -R src .hidden', '.hidden\n\nsrc:\nmain.c  util.c  util.h\n'],
    ['ls -tr src', 'main.c  util.h  util.c\n'],
    ['ls nope a.txt; echo $?', "ls: cannot access 'nope': No such file or directory\na.txt\n2\n"],
    ['ls -z', "ls: invalid option -- 'z'\n"],
    ['touch x.sh; chmod 755 x.sh; ls -l x.sh', '-rwxr-xr-x 1 xz_lu xz_lu 0 Sep 21 09:41 x.sh\n'],
  ]))
  it('增删改', each([
    ['cp a.txt c; mv c d; cat d | head -1; ls c', "apple 3\nls: cannot access 'c': No such file or directory\n"],
    ['cp src x', "cp: -r not specified; omitting directory 'src'\n"],
    ['cp -r src x; ls x; mv x src; ls src', 'main.c  util.c  util.h\nmain.c  util.c  util.h  x\n'],
    ['cp nope x; mv nope y', "cp: cannot stat 'nope': No such file or directory\nmv: cannot stat 'nope': No such file or directory\n"],
    ['rm src', "rm: cannot remove 'src': Is a directory\n"],
    ['rm -r src; ls -d src', "ls: cannot access 'src': No such file or directory\n"],
    ['rm nope; rm -f nope; echo $?', "rm: cannot remove 'nope': No such file or directory\n0\n"],
    ['rm -rf /', "rm: it is dangerous to operate recursively on '/'\nrm: use --no-preserve-root to override this failsafe\n"],
    ['mkdir -p p/q/r; rmdir p; rmdir p/q/r; find p', "rmdir: failed to remove 'p': Directory not empty\np\np/q\n"],
    ['chmod u=rw,go= a.txt; stat -c "%a %A %U %s %n" a.txt', '600 -rw------- xz_lu 26 a.txt\n'],
    ['ln -s a.txt b; ls -l b | cut -c1-10; readlink b; head -1 b; ln -s a.txt b', "lrwxrwxrwx\na.txt\napple 3\nln: failed to create symbolic link 'b': File exists\n"],
  ]))
  it('find', each([
    ["find . -name '*.c'", './src/main.c\n./src/util.c\n'],
    ['find -maxdepth 1 -type d', '.\n./src\n'],
    ["find src -type f ! -name '*.c'", 'src/util.h\n'],
    ["find src -name '*.h' -o -name 'main*'", 'src/main.c\nsrc/util.h\n'],
    ["find src -name '*.c' -exec wc -c {} \\;", '29 src/main.c\n2 src/util.c\n'],
    ["find src -name '*.c' | xargs wc -c", '29 src/main.c\n 2 src/util.c\n31 total\n'],
    ['find nope', "find: 'nope': No such file or directory\n"],
    ['find src -mtime +3000', 'src/main.c\n'],
  ]))
  it('file 与 du', each([
    ['file a.txt src src/main.c nope', "a.txt:      ASCII text\nsrc:        directory\nsrc/main.c: C source, ASCII text\nnope:       cannot open `nope' (No such file or directory)\n"],
    ['du -s src; du -sh src', '16\tsrc\n16K\tsrc\n'],
  ]))
  it('tar', async () => {
    const m = machine()
    expect(await m.run('tar cvf s.tar src; tar tvf s.tar | head -2; mkdir out; tar xf s.tar -C out; diff -r src out/src && echo same; file s.tar')).toBe(
      'src/\nsrc/main.c\nsrc/util.c\nsrc/util.h\ndrwxr-xr-x xz_lu/xz_lu  0 2026-09-01 09:00 src/\n-rw-r--r-- xz_lu/xz_lu 29 2014-11-15 09:31 src/main.c\nsame\ns.tar: POSIX tar archive (GNU)\n',
    )
    expect(await m.run('tar czf s.tgz src; tar tzf s.tgz; file s.tgz')).toMatch(/^src\/\nsrc\/main\.c\nsrc\/util\.c\nsrc\/util\.h\ns\.tgz: gzip compressed data/)
  })
})

describe('文本', () => {
  it('grep', each([
    ['grep -n an a.txt', '2:banana 1\n'],
    ['grep -i banana a.txt b.txt', 'a.txt:banana 1\nb.txt:Banana 1\n'],
    ['grep -vc e a.txt', '1\n'],
    ["grep -oE '[0-9]+' a.txt", '3\n1\n2\n'],
    ["grep -E 'apple|cherry' a.txt", 'apple 3\ncherry 2\n'],
    ["grep 'apple\\|cherry' a.txt", 'apple 3\ncherry 2\n'],
    ['grep -w appl a.txt; echo $?', '1\n'],
    ['grep -rl return .', './src/main.c\n'],
    ['grep -r return', 'src/main.c:int main(void) { return 0; }\n'],
    ['grep x src nope', 'grep: src: Is a directory\ngrep: nope: No such file or directory\n'],
    ['cat a.txt | grep -A1 apple', 'apple 3\nbanana 1\n'],
    ["echo 'a.b' | grep -F .", 'a.b\n'],
  ]))
  it('head tail wc sort uniq cut tr', each([
    ['head -1 a.txt; tail -n 1 a.txt; tail -n +2 a.txt | head -n 1', 'apple 3\ncherry 2\nbanana 1\n'],
    ['wc a.txt', ' 3  6 26 a.txt\n'],
    ['wc -l a.txt b.txt', ' 3 a.txt\n 4 b.txt\n 7 total\n'],
    ['echo hi | wc', '      1       1       3\n'],
    ["printf '10\\n9\\n9\\n' | sort -n | uniq -c", '      2 9\n      1 10\n'],
    ["printf 'b:2\\na:10\\n' | sort -t: -k2 -n", 'b:2\na:10\n'],
    ['sort -k2,2nr a.txt | cut -d" " -f1', 'apple\ncherry\nbanana\n'],
    ['echo a,b,c | cut -d, -f2-', 'b,c\n'],
    ['echo 中文字符 | cut -c2-3', '文字\n'],
    ['echo Hello | tr a-z A-Z | tr -d L | rev', 'OEH\n'],
    ["echo 'a   b' | tr -s ' ' | tr ' ' '\\n'", 'a\nb\n'],
  ]))
  it('sed 与 awk', each([
    ["sed 's/a/_/' a.txt | head -2", '_pple 3\nb_nana 1\n'],
    ["sed -n '2p' a.txt; sed '2,$d' a.txt; sed -n '/ch/p;$=' a.txt", 'banana 1\napple 3\ncherry 2\n3\n'],
    ["echo a/b/c | sed 's#/#-#g; s/\\(a\\)-\\(b\\)/\\2-\\1/'", 'b-a-c\n'],
    ["echo abc123 | sed -E 's/([a-z]+)([0-9]+)/\\2 & \\1/'", '123 abc123 abc\n'],
    ["sed -i 's/3/30/' a.txt; head -1 a.txt", 'apple 30\n'],
    ["sed 's/a/b' a.txt", "sed: -e expression #1, char 5: unterminated `s' command\n"],
    ["awk '{print $2, $1}' a.txt | head -1", '3 apple\n'],
    ["awk '$2 > 1 {s += $2; n++} END {print n, s/n}' a.txt", '2 2.5\n'],
    ["awk -F: '/xz_lu/ {print $3}' /etc/passwd", '11204\n'],
    ["awk 'BEGIN {for (i = 0; i < 3; i++) printf \"%d-\", i; print \"\"}'", '0-1-2-\n'],
    ["awk 'NR==2 {print NR \": \" toupper($1) \" \" length($1) \" \" NF}' a.txt", '2: BANANA 6 2\n'],
    ["printf 'a\\nb\\na\\n' | awk '{c[$1]++} END {for (k in c) print k, c[k]}'", 'a 2\nb 1\n'],
    ["awk '{ if ($2 >= 3) print \"big\"; else print \"small\" }' a.txt", 'big\nsmall\nsmall\n'],
    ["awk '{gsub(/an/, \"[&]\"); print}' a.txt | sed -n 2p", 'b[an][an]a 1\n'],
    ["awk '{print' a.txt", 'awk: syntax error at source line 1\n context is\n\t{ print >>> <end of program> <<<\n'],
  ]))
  it('diff', each([
    ['diff a.txt b.txt', '2c2\n< banana 1\n---\n> Banana 1\n3a4\n> date 9\n'],
    ['diff a.txt a.txt; echo $?', '0\n'],
    ['diff -u a.txt b.txt | tail -n +3', '@@ -1,3 +1,4 @@\n apple 3\n-banana 1\n+Banana 1\n cherry 2\n+date 9\n'],
    ['diff -q a.txt b.txt; echo $?', 'Files a.txt and b.txt differ\n1\n'],
    ['diff a.txt nope', 'diff: nope: No such file or directory\n'],
  ]))
  it('echo printf seq 编码', each([
    ["echo -e 'a\\tb'; echo -n x; echo -ne '\\n'; echo -E 'a\\n'", 'a\tb\nx\na\\n\n'],
    ["printf '%s=%03d\\n' a 5 b 12", 'a=005\nb=012\n'],
    ["printf '%-5s|%5.1f|%x\\n' ab 3.14159 255", 'ab   |  3.1|ff\n'],
    ['seq 3 | paste -sd+; seq -s, 1 2 7; seq -w 8 10', '1+2+3\n1,3,5,7\n08\n09\n10\n'],
    ['echo 你好 | base64; echo 5L2g5aW9Cg== | base64 -d', '5L2g5aW9Cg==\n你好\n'],
    ['echo -n abc | xxd', '00000000: 6162 63                                  abc\n'],
    ['echo -n abc | sha256sum', 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad  -\n'],
    ['echo -n "" | md5sum; echo -n "The quick brown fox jumps over the lazy dog" | md5sum', 'd41d8cd98f00b204e9800998ecf8427e  -\n9e107d9d372bb6826bd81d3542a419d6  -\n'],
    ['sha256sum a.txt b.txt > S; echo x >> b.txt; sha256sum -c S; echo $?', 'a.txt: OK\nb.txt: FAILED\nsha256sum: WARNING: 1 computed checksum did NOT match\n1\n'],
    ['yes | head -2', 'y\ny\n'],
  ]))
})

describe('系统', () => {
  it('date', each([
    ['date', 'Mon Sep 21 09:41:07 CST 2026\n'],
    ['date -u', 'Mon Sep 21 01:41:07 UTC 2026\n'],
    ["date -d '2014-11-14 16:30 UTC'", 'Sat Nov 15 00:30:00 CST 2014\n'],
    ["date -d '2014-11-14T16:30:00Z' '+%F %T %z'", '2014-11-15 00:30:00 +0800\n'],
    ["date -u -d '2014-11-15 00:30 CST' +%R", '16:30\n'],
    ["date -u -d '2014-11-15 00:30:00 +0800'", 'Fri Nov 14 16:30:00 UTC 2014\n'],
    ['date -d @1415982600 +%F_%T', '2014-11-15_00:30:00\n'],
    ["date -d '1 day ago' +%F; date -d tomorrow +%a; date -d '2026-09-24 +1 day' +%F", '2026-09-20\nTue\n2026-09-25\n'],
    ["TZ=UTC date +%H; TZ=America/New_York date '+%H %z'", '01\n21 -0400\n'],
    ["date -d 'not a date'", "date: invalid date 'not a date'\n"],
    ["date -d 'Nov 15 2014' +%s", '1415980800\n'],
    ["date -d '2014-02-30'", "date: invalid date '2014-02-30'\n"],
  ]))
  it('其他', each([
    ['cal', '   September 2026\nSu Mo Tu We Th Fr Sa\n       1  2  3  4  5\n 6  7  8  9 10 11 12\n13 14 15 16 17 18 19\n20 21 22 23 24 25 26\n27 28 29 30\n'],
    ['id', 'uid=11204(xz_lu) gid=11204(xz_lu) groups=11204(xz_lu)\n'],
    ['sudo ls', 'xz_lu is not in the sudoers file.  This incident will be reported.\n'],
    ['uname', 'Linux\n'],
    ['type cd ls ll', "cd is a shell builtin\nls is /usr/bin/ls\nll is aliased to `ls -alF'\n"],
    ['which ls nope; echo $?', '/usr/bin/ls\n1\n'],
    ['export A=1; B=2; env | grep -E "^(A|B)="', 'A=1\n'],
    ['cd src; cd -; cd nope; cd a b', '/home/xz_lu\nbash: cd: nope: No such file or directory\nbash: cd: too many arguments\n'],
  ]))
  it('man 与 help 覆盖得到', async () => {
    const m = machine()
    expect(await m.run('man ls')).toMatch(/^名称\n {4}ls - /)
    expect(await m.run('grep --help')).toMatch(/^名称\n {4}grep - /)
    expect(await m.run('man nope')).toBe('No manual entry for nope\n')
    expect(await m.run('help')).toContain('traceroute')
  })
})

describe('网络', () => {
  it('ping nc', async () => {
    const m = machine()
    expect(await m.run('ping -c 2 jw.nwst.edu.cn')).toMatch(/^PING jw\.nwst\.edu\.cn \(10\.\d+\.\d+\.\d+\)[^]*icmp_seq=2 [^]*2 packets transmitted, 2 received, 0% packet loss/)
    expect(await m.run(`ping -c 1 ${LAB.host}`)).toContain('1 received')
    expect(await m.run('ping -c 1 10.4.0.12')).toContain('100% packet loss')
    expect(await m.run('ping baidu.com')).toBe('ping: baidu.com: Temporary failure in name resolution\n')
    expect(await m.run(`nc -vz ${LAB.host} ${LAB.port}`)).toBe(`Connection to ${LAB.host} ${LAB.port} port [tcp/*] succeeded!\n`)
    expect(await m.run(`nc -v ${LAB.host} 4106`)).toBe(`Connection to ${LAB.host} 4106 port [tcp/*] succeeded!\n`)
    expect(await m.run(`nc -vz ${LAB.host} 4110`)).toContain('Connection refused')
    expect(await m.run('ping -c 1 10.1.0.2')).toContain('1 received')
    expect(await m.run('ping -6 -c 1 www.nwst.edu.cn')).toMatch(/^PING \S+\(2001:db8:/)
    expect(await m.run('nc -vz 10.4.0.12 4102')).toContain('timed out')
  })
  it('curl', async () => {
    const m = machine()
    expect(await m.run('curl https://github.com')).toBe('curl: (6) Could not resolve host: github.com\n')
    expect(await m.run('curl -sI 4102.nwst.edu.cn | head -1')).toBe("HTTP/1.1 418 I'm a teapot\n")
    expect(await m.run('curl -s https://lug.nwst.edu.cn | grep title')).toBe('<title>开物开源协会</title>\n')
  })
})

describe('gpg', () => {
  const tree = { '/home/xz_lu/.override_letter.asc': letter, '/home/xz_lu/a.txt': 'x' }
  it('没有私钥', async () => {
    const m = machine(tree)
    expect(await m.run('gpg --decrypt .override_letter.asc; echo $?')).toBe('gpg: encrypted with cv25519 key, "4102 <cabinet@d04.nwst.edu.cn>"\ngpg: decryption failed: No secret key\n2\n')
    const out = await m.run('gpg --list-packets .override_letter.asc 2>/dev/null')
    expect(out).toMatch(/^# off=0 ctb=c1 tag=1 hlen=2 plen=94 new-ctb\n:pubkey enc packet: version 3, algo 18, keyid [0-9A-F]{16}\n/)
    expect(out).toContain('# off=96 ctb=d2 tag=18')
    expect(await m.run('gpg -d a.txt')).toContain('no valid OpenPGP data found')
    expect(await m.run('file .override_letter.asc')).toContain('PGP message')
  })
})

describe('slurm', () => {
  it('普通用户看不到命令行', async () => {
    const m = machine(undefined, { cmds: slurmCmds })
    const out = await m.run(`scontrol show job ${JOB.id}`)
    expect(out).toContain('Command=(null)')
    expect(out).toContain('WorkDir=(null)')
    expect(out).not.toContain('agent0')
    expect(await m.run(`scancel ${JOB.id}`)).toContain(`Kill job error on job id ${JOB.id}: Access/permission denied`)
    expect(await m.run(`squeue -u ${JOB.user}`)).toMatch(new RegExp(`${JOB.id}\\s+legacy ${JOB.name} ${JOB.user}\\s+R`))
    expect(await m.run('sinfo -p legacy')).toContain('legacy-mid-')
    expect(await m.run('scontrol show job 1')).toContain('Invalid job id specified')
  })
  it('提交账号看得到', async () => {
    const m = machine(undefined, { cmds: makeSlurm({ privileged: true, me: JOB.user }) })
    const out = await m.run(`scontrol show job ${JOB.id}`)
    for (const s of ['WorkDir=/srv/b4/4102/', 'Command=python3 agent0_bridge.py', `UserId=${JOB.user}`, 'StartTime=2026-09-03T02:10:07', 'Comment=sync_cs0114 archived_pilot', `NodeList=${JOB.node}`]) expect(out).toContain(s)
  })
})
