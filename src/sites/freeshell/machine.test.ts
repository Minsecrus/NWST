import { beforeEach, describe, expect, it } from 'vitest'
import { LAB } from '@/kernel/facts'
import { game } from '@/kernel/store'
import type { Io } from '@/kernel/term'
import { badKey } from '@/sites/git/home'
import { home } from '@/sites/hpc/world'
import { files, saveFile } from '@/world/files'
import { act, of, worldNow } from '@/world/ledger'
import { inbox } from '@/world/mail'
import { attach, session, type Seen } from './machine'

/** 依次敲入 lines，敲完就关掉页面。返回屏幕文字和报告过的命令 */
async function play(lines: string[]) {
  let out = ''
  const seen: Seen[] = []
  const where: string[] = []
  const typed = [...lines]
  let closed = false
  const io: Io = {
    print: (t = '') => void (out += t.replace(/\n$/, '') + '\n'),
    write: (t) => void (out += t),
    clear: () => void (out = ''),
    sleep: async () => {},
    get closed() {
      return closed
    },
    ask(p) {
      out += p
      if (typed.length) {
        out += typed[0] + '\n'
        return Promise.resolve(typed.shift()!)
      }
      closed = true
      done()
      return new Promise(() => {})
    },
  }
  let done = () => {}
  const detach = attach()
  await new Promise<void>((r) => {
    done = r
    void session({ report: (s) => seen.push(s), moved: (w) => where.push(w), cols: () => 80 })(io)
  })
  detach()
  return { out: out.replace(/\x1b\[[0-9;]*m/g, ''), seen, where }
}

beforeEach(() => game().reset())

describe('freeshell', () => {
  it('登录后家目录里有该有的东西', async () => {
    const { out, where, seen } = await play(['ls -a', 'cd cs1002a-lab', 'git status'])
    expect(out).toContain('.  ..  .bash_history  .bashrc  README  cs1002a-lab  notes\n')
    expect(out).toContain('On branch main')
    expect(out).not.toMatch(/command not found|undefined/)
    expect(where.at(-1)).toBe('~/cs1002a-lab')
    expect(seen[0]).toEqual({ title: '$ ls -a', output: '.  ..  .bash_history  .bashrc  README  cs1002a-lab  notes\n' })
  })
  it('改动和历史留得住，reset-home 能还原', async () => {
    await play(['echo hi > keep.txt', "echo \"alias hey='echo hey'\" >> .bashrc", 'rm -rf cs1002a-lab'])
    game().set({ flags: JSON.parse(JSON.stringify(game().flags)) })
    const a = await play(['cat keep.txt; hey; ls', 'history 3'])
    expect(a.out).toContain('hi\nhey\nREADME  keep.txt  notes\n')
    expect(a.out).toContain('rm -rf cs1002a-lab')
    const b = await play(['reset-home', 'y', 'ls'])
    expect(b.out).toContain('README  cs1002a-lab  notes\n')
  })
  it('退出后可以重新登录', async () => {
    const { out } = await play(['exit', '', 'pwd'])
    expect(out).toContain('/home/xz_lu\n')
  })
  it('ssh 解析与退路', async () => {
    const { out } = await play(['ssh nope.example', 'ssh -p 22 a@10.4.0.12', `ssh ${LAB.user}@${LAB.host} -p ${LAB.port}`, 'exit', 'ssh', 'ssh -p x h'])
    expect(out).toContain('ssh: Could not resolve hostname nope.example: Temporary failure in name resolution')
    expect(out).toContain('ssh: connect to host 10.4.0.12 port 22: Connection timed out')
    expect(out).toContain(`login: exit\nConnection to ${LAB.host} closed.\n`)
    expect(out).toContain('usage: ssh')
    expect(out).toContain("Bad port 'x'")
  })
  it('sz 和 rz：和“下载内容”互相传', async () => {
    const a = await play(['printf "int main(void){return 0;}\\n" > a.c', 'sz a.c', 'sz a.c', 'sz nope src'])
    expect(a.out).toContain('a.c 已存到“下载内容”\n')
    expect(a.out).toContain('a.c 已存到“下载内容”，名字是 a (1).c\n')
    expect(a.out).toContain('sz: nope: No such file or directory')
    expect(files(worldNow())[1]).toMatchObject({ name: 'a.c', text: 'int main(void){return 0;}\n', from: 'Freeshell' })
    saveFile(worldNow(), '数据.csv', '1,2\n', '蓝鲸教学网')
    const b = await play(['rz 数据.csv', 'cat 数据.csv', 'rz 数据.csv', 'cat README | grep sz'])
    expect(b.out).toContain('1,2\n')
    expect(b.out).toContain('rz: 数据.csv 已经有了')
    expect(b.out).toContain('敲 sz 文件名')
  })
  it('密钥：生成、登记到 CourseGit、用 ssh 推', async () => {
    const a = await play(['ssh git@git.lug.nwst.edu.cn', "ssh-keygen -t ed25519 -N '' -f ~/.ssh/id_ed25519", 'ssh-keygen -lf ~/.ssh/id_ed25519.pub', 'ls -l ~/.ssh', 'cat ~/.ssh/id_ed25519.pub'])
    expect(a.out).toContain('git@git.lug.nwst.edu.cn: Permission denied (publickey).')
    expect(a.out).toMatch(/-rw------- 1 xz_lu users +\d+ .* id_ed25519\n/)
    const pub = /^ssh-ed25519 \S+ xz_lu@freeshell$/m.exec(a.out)![0]
    expect(badKey(pub)).toBeNull()
    act('git.key', { title: 'freeshell', key: pub })
    const b = await play(['ssh -T git@git.lug.nwst.edu.cn', 'git config --global user.name 陆行舟', 'git config --global user.email xz_lu@mail.nwst.edu.cn', 'git init p', 'cd p', 'echo 1 > a', 'git add .', 'git commit -m a', 'git push git@git.lug.nwst.edu.cn:xz_lu/by-ssh.git main'])
    expect(b.out).toContain("Hi xz_lu! You've successfully authenticated")
    expect(b.out).toContain(' * [new branch]      main -> main')
    const c = await play(['chmod 644 ~/.ssh/id_ed25519', 'ssh git@git.lug.nwst.edu.cn'])
    expect(c.out).toContain('UNPROTECTED PRIVATE KEY FILE')
    expect(c.out).toContain('Permission denied (publickey)')
  })
  it('自己这台能 ssh、scp', async () => {
    const { out, seen } = await play(['ssh localhost', 'pwd', 'exit', 'scp README xz_lu@shell.lug.nwst.edu.cn:~/copy.txt', 'cmp README copy.txt && echo same', "ssh localhost 'echo $((6*7))'", "ssh-keygen -N '' -f ~/.ssh/id_ed25519 -q", 'ssh-copy-id xz_lu@shell.lug.nwst.edu.cn', 'wc -l < ~/.ssh/authorized_keys'])
    expect(out).toContain('logout\nConnection to localhost closed.\n')
    expect(out).toMatch(/README +100% +\S+ +\S+KB\/s +00:00 *\nxz_lu@freeshell:~\$ cmp README copy.txt && echo same\nsame\n/)
    expect(out).toContain('\n42\n')
    expect(out).toContain('Number of key(s) added: 1')
    expect(seen).toContainEqual({ title: 'xz_lu@freeshell:~$ pwd', output: '/home/xz_lu\n' })
  })
  it('一〇八的登录节点：没开账号进不去，开了以后家目录和网页是同一份', async () => {
    const a = await play(['ssh pb26110204@next.108.nwst.edu.cn', 'sbatch x.sh'])
    expect(a.out).toContain('pb26110204@next.108.nwst.edu.cn: Permission denied (publickey,gssapi-with-mic).')
    game().set({ clock: 600 })
    act('hpc.apply', { course: 'CS1001A', why: '程序设计作业要跑蒙特卡洛模拟' })
    game().set({ clock: 1440 + 700 })
    const b = await play(['ssh pb26110204@next.108.nwst.edu.cn', 'ls', "printf 'print(6*7)\\n' > a.py", 'python3 a.py', 'sbatch hello.sh', 'squeue --me', 'mkdir d; cp a.py d', 'exit', 'squeue --me -h', 'scp pb26110204@next.108.nwst.edu.cn:a.py .', 'cat a.py'])
    expect(b.out).toContain('hello.sh\n')
    expect(b.out).toContain('\n42\n')
    expect(b.out).toMatch(/Submitted batch job \d+\n/)
    expect(b.out).toContain('Connection to next.108.nwst.edu.cn closed.')
    expect(b.out).toContain('$ cat a.py\nprint(6*7)\n')
    const h = home(worldNow())
    expect(h['a.py'].text).toBe('print(6*7)\n')
    expect(h['d/a.py']).toBeTruthy()
    expect(b.seen.some((s) => /^\[?pb26110204@login01/.test(s.title))).toBe(true)
    act('hpc.put', { path: 'web.txt', text: '网页写的\n' })
    const c = await play(['ssh pb26110204@next.108.nwst.edu.cn cat web.txt', "printf '#!/bin/bash\\n#SBATCH -p debug\\nhostname\\n' > j.sh", 'sbatch j.sh'])
    expect(c.out).toContain('网页写的\n')
    expect(c.out).toMatch(/Submitted batch job \d+\nsbatch: 作业在一〇八那边/)
  })
  it('扫别人会收到信', async () => {
    const { out } = await play(['nmap -sn 10.4.0.0/24', 'nmap -p 4100-4110 10.4.0.2', 'nc -v 10.4.0.2 4106', 'nc -z -v 10.4.0.2 4120'])
    expect(out).toContain('Nmap done: 256 IP addresses')
    expect(out).toMatch(/4101\/tcp +open +unknown\n[^]*4108\/tcp +open/)
    expect(out).toContain('port 4120 (tcp) failed: Connection refused')
    expect(of(worldNow(), 'shell.scan')).toHaveLength(1)
    game().set({ clock: game().clock + 1440 })
    expect(inbox(worldNow()).some((m) => m.subject === '别从 Freeshell 扫别的机器')).toBe(true)
  })
  it('HALT 之后地下那台连不上了', async () => {
    game().flag('ending', 'HALT')
    const { out } = await play([`ssh -p ${LAB.port} ${LAB.user}@${LAB.host}`, `ping -c 1 ${LAB.host}`])
    expect(out).toContain(`ssh: connect to host ${LAB.host} port ${LAB.port}: Connection timed out`)
    expect(out).toContain('100% packet loss')
  })
  it('原始文件和镜像', async () => {
    const { out } = await play(['wget -q https://git.lug.nwst.edu.cn/cy_ops/cs1002a-lab/raw/main/README.md', 'cmp README.md cs1002a-lab/README.md && echo same', 'curl -sI https://mirrors.lug.nwst.edu.cn/archlinux/iso/latest/ | head -1', 'curl -s https://mirrors.lug.nwst.edu.cn/debian/ | grep dists'])
    expect(out).toContain('\nsame\n')
    expect(out).toContain('HTTP/2 200')
    expect(out).toContain('href="dists/"')
  })
})
