import { beforeEach, describe, expect, it } from 'vitest'
import { game } from '@/kernel/store'
import { machine, terminal } from '@/kernel/sh/testkit'
import { of, worldNow } from '@/world/ledger'
import { gitCmd } from './cmd'
import { merge3 } from './merge'

const CONF = '[user]\n\tname = 卢晓舟\n\temail = xz_lu@mail.nwst.edu.cn\n[init]\n\tdefaultBranch = main\n'
let m: ReturnType<typeof machine>
/** 依次敲几行，返回最后一行的输出 */
const sh = async (...lines: string[]) => {
  let out = ''
  for (const l of lines) out = await m.run(l)
  return out
}
const boot = (conf = CONF) => (m = machine({ '/home/xz_lu/': '', ...(conf && { '/home/xz_lu/.gitconfig': conf }) }, { cmds: { git: gitCmd } }))
const repo = async () => {
  await sh('mkdir p && cd p', 'git init', 'printf "a\\nb\\nc\\nd\\ne\\n" > f.txt', 'git add f.txt', 'git commit -m one')
}

beforeEach(() => {
  game().reset()
  boot()
})

describe('从零开始', () => {
  it('init、add、commit、log', async () => {
    expect(await sh('mkdir p && cd p', 'git init')).toBe('Initialized empty Git repository in /home/xz_lu/p/.git/\n')
    expect(await sh('git status')).toBe('On branch main\n\nNo commits yet\n\nnothing to commit (create/copy files and use "git add" to track)\n')
    expect(await sh('git log')).toBe("fatal: your current branch 'main' does not have any commits yet\n")
    expect(await sh('echo hi > a', 'git status')).toContain('Untracked files:\n  (use "git add <file>..." to include in what will be committed)\n\ta\n')
    expect(await sh('git add a', 'git status')).toContain('Changes to be committed:\n  (use "git rm --cached <file>..." to unstage)\n\tnew file:   a\n')
    expect(await sh('git commit -m 第一次')).toMatch(/^\[main \(root-commit\) [0-9a-f]{7}\] 第一次\n 1 file changed, 1 insertion\(\+\)\n create mode 100644 a\n$/)
    expect(await sh('git log --format="%an %s"')).toBe('卢晓舟 第一次\n')
    expect(await sh('git status')).toBe('On branch main\nnothing to commit, working tree clean\n')
    expect(await sh('git commit -m x')).toBe('On branch main\nnothing to commit, working tree clean\n')
    expect(await sh('cat .git/HEAD .git/refs/heads/main')).toMatch(/^ref: refs\/heads\/main\n[0-9a-f]{40}\n$/)
  })
  it('没说自己是谁就不让提交，说了就行', async () => {
    boot('')
    expect(await sh('git init p', 'cd p', 'echo 1 > a', 'git add .', 'git commit -m x')).toContain('Author identity unknown\n\n*** Please tell me who you are.')
    expect(await sh('git config --global user.name lu', 'git config --global user.email lu@x', 'git commit -m x')).toContain('(root-commit)')
    expect(await sh('cat ~/.gitconfig')).toBe('[user]\n\tname = lu\n\temail = lu@x\n')
    expect(await sh('git config user.name', 'git config --list | grep user')).toBe('user.name=lu\nuser.email=lu@x\n')
    expect(await sh('git config --global --unset user.email', 'cat ~/.gitconfig')).toBe('[user]\n\tname = lu\n')
  })
  it('暂存区是单独的一份', async () => {
    await repo()
    await sh('echo x >> f.txt', 'git add f.txt', 'echo y >> f.txt')
    expect(await sh('git status -s')).toBe('MM f.txt\n')
    expect(await sh('git diff')).toContain('\n+y\n')
    expect(await sh('git diff')).not.toContain('\n+x\n')
    expect(await sh('git diff --staged')).toContain('\n+x\n')
    await sh('git commit -m two')
    expect(await sh('git show HEAD:f.txt | tail -1', 'git status -s')).toBe(' M f.txt\n')
    expect(await sh('git restore f.txt', 'tail -1 f.txt')).toBe('x\n')
    expect(await sh('echo z >> f.txt', 'git commit -am three', 'git log --oneline | wc -l')).toBe('3\n')
    expect(await sh('git add f.txt', 'echo q > new', 'git add new', 'git restore --staged new', 'git status -s')).toBe('?? new\n')
  })
  it('amend、reflog、reset', async () => {
    await repo()
    await sh('echo 2 > g', 'git add g', 'git commit -m tow', 'git commit --amend -m two')
    expect(await sh('git log --format=%s')).toBe('two\none\n')
    expect(await sh('git reflog')).toMatch(/HEAD@\{0\}: commit \(amend\): two\n.*HEAD@\{1\}: commit: tow\n.*HEAD@\{2\}: commit \(initial\): one\n$/)
    expect(await sh('git reset --soft HEAD~1', 'git status -s')).toBe('A  g\n')
    expect(await sh('git reset', 'git status -s')).toBe('?? g\n')
    expect(await sh('git add g', 'git commit -m again', 'git reset --hard HEAD~')).toMatch(/^HEAD is now at [0-9a-f]{7} one\n$/)
    expect(await sh('ls')).toBe('f.txt\n')
    expect(await sh('git reset --hard HEAD@{1}', 'cat g')).toBe('2\n')
  })
  it('rm、mv、改权限', async () => {
    await repo()
    expect(await sh('git mv f.txt h.txt', 'git status')).toContain('\trenamed:    f.txt -> h.txt\n')
    expect(await sh('git commit -m mv')).toContain(' rename f.txt => h.txt (100%)\n')
    expect(await sh('chmod +x h.txt', 'git diff')).toBe('diff --git a/h.txt b/h.txt\nold mode 100644\nnew mode 100755\n')
    expect(await sh('git commit -am x')).toContain('mode change 100644 => 100755 h.txt')
    expect(await sh('echo q >> h.txt', 'git rm h.txt')).toContain('the following file has local modifications')
    expect(await sh('git rm --cached h.txt', 'git status -s')).toBe('D  h.txt\n?? h.txt\n')
    expect(await sh('git rm -f nothing')).toBe("fatal: pathspec 'nothing' did not match any files\n")
  })
  it('.gitignore 与 clean', async () => {
    await repo()
    await sh('echo "*.o" > .gitignore', 'echo "build/" >> .gitignore', 'touch a.o t.txt', 'mkdir build', 'touch build/x')
    expect(await sh('git status -s')).toBe('?? .gitignore\n?? t.txt\n')
    expect(await sh('git add a.o')).toContain('The following paths are ignored by one of your .gitignore files:\na.o\n')
    expect(await sh('git add .', 'git status -s')).toBe('A  .gitignore\nA  t.txt\n')
    expect(await sh('git clean')).toContain('refusing to clean')
    expect(await sh('git clean -nX')).toBe('Would remove a.o\n')
    await sh('git clean -fdX')
    expect(await sh('ls')).toBe('f.txt  t.txt\n')
  })
})

describe('分支', () => {
  const fork = async (theirs: string, ours: string) => {
    await repo()
    await sh('git switch -c dev', theirs, 'git add -A', 'git commit -m theirs', 'git switch main', ours, 'git add -A', 'git commit -m ours')
  }
  it('快进与三方合并', async () => {
    await repo()
    await sh('git checkout -b dev', 'sed -i s/a/A/ f.txt', 'git commit -am dev1', 'git checkout main')
    expect(await sh('git merge dev')).toMatch(/^Updating [0-9a-f]{7}\.\.[0-9a-f]{7}\nFast-forward\n f\.txt \| 2 \+-\n/)
    await sh('git checkout dev', 'echo f >> f.txt', 'git commit -am dev2', 'git checkout main', 'sed -i s/A/AA/ f.txt', 'git commit -am main2')
    expect(await sh('git merge dev -m 合并')).toBe("Auto-merging f.txt\nMerge made by the 'ort' strategy.\n f.txt | 1 +\n 1 file changed, 1 insertion(+)\n")
    expect(await sh('cat f.txt')).toBe('AA\nb\nc\nd\ne\nf\n')
    expect(await sh('git log --graph --format=%s')).toContain('*   合并\n|\\  \n')
    expect(await sh('git branch -d dev')).toMatch(/^Deleted branch dev \(was [0-9a-f]{7}\)\.\n$/)
  })
  it('冲突：标记、状态、解决、提交', async () => {
    await fork('sed -i s/c/X/ f.txt', 'sed -i s/c/Y/ f.txt')
    expect(await sh('git merge dev')).toBe('Auto-merging f.txt\nCONFLICT (content): Merge conflict in f.txt\nAutomatic merge failed; fix conflicts and then commit the result.\n')
    expect(await sh('cat f.txt')).toBe('a\nb\n<<<<<<< HEAD\nY\n=======\nX\n>>>>>>> dev\nd\ne\n')
    expect(await sh('git status')).toContain('You have unmerged paths.\n  (fix conflicts and run "git commit")\n  (use "git merge --abort" to abort the merge)\n\nUnmerged paths:\n  (use "git add <file>..." to mark resolution)\n\tboth modified:   f.txt\n')
    expect(await sh('git commit -m x')).toContain('Committing is not possible because you have unmerged files.')
    expect(await sh('git diff')).toContain('diff --cc f.txt')
    await sh('printf "a\\nb\\nXY\\nd\\ne\\n" > f.txt', 'git add f.txt')
    expect(await sh('git status')).toContain('All conflicts fixed but you are still merging.')
    expect(await sh('git commit --no-edit')).toMatch(/^\[main [0-9a-f]{7}\] Merge branch 'dev'\n/)
    expect(await sh('git log -1 --format=%p | wc -w')).toBe('2\n')
  })
  it('merge --abort 与 --ours', async () => {
    await fork('sed -i s/c/X/ f.txt', 'sed -i s/c/Y/ f.txt')
    await sh('git merge dev', 'git merge --abort')
    expect(await sh('git status -s; cat f.txt')).toBe('a\nb\nY\nd\ne\n')
    expect(await sh('git merge dev', 'git checkout --theirs f.txt', 'sed -n 3p f.txt')).toBe('X\n')
  })
  it('cherry-pick 与 revert', async () => {
    await fork('echo t > t', 'echo o > o')
    expect(await sh('git cherry-pick dev')).toMatch(/^\[main [0-9a-f]{7}\] theirs\n Date: .*\n 1 file changed, 1 insertion\(\+\)\n create mode 100644 t\n$/)
    expect(await sh('ls')).toBe('f.txt  o  t\n')
    expect(await sh('git revert --no-edit HEAD')).toMatch(/^\[main [0-9a-f]{7}\] Revert "theirs"\n/)
    expect(await sh('git log -1 --format=%B')).toMatch(/^Revert "theirs"\n\nThis reverts commit [0-9a-f]{40}\.\n/)
    expect(await sh('ls')).toBe('f.txt  o\n')
  })
  it('rebase：线性、冲突后继续、放弃', async () => {
    await fork('echo t > t', 'echo o > o')
    expect(await sh('git switch dev', 'git rebase main')).toContain('Successfully rebased and updated refs/heads/dev.')
    expect(await sh('git log --format=%s')).toBe('theirs\nours\none\n')
    expect(await sh('git rebase main')).toBe('Current branch dev is up to date.\n')
    await sh('sed -i s/c/X/ f.txt', 'git commit -am x', 'git switch main', 'sed -i s/c/Y/ f.txt', 'git commit -am y', 'git switch dev')
    expect(await sh('git rebase main')).toMatch(/CONFLICT \(content\): Merge conflict in f\.txt\nerror: could not apply [0-9a-f]{7}\.\.\. x|could not apply/)
    expect(await sh('git status')).toContain('interactive rebase in progress; onto ')
    await sh('git rebase --abort')
    expect(await sh('git log -1 --format=%s; git branch --show-current')).toBe('x\ndev\n')
    await sh('git rebase main', 'printf "a\\nb\\nZ\\nd\\ne\\n" > f.txt', 'git add f.txt')
    expect(await sh('git rebase --continue')).toContain('Successfully rebased and updated refs/heads/dev.')
    expect(await sh('git log --format=%s')).toBe('x\ntheirs\ny\nours\none\n')
  })
  it('stash', async () => {
    await repo()
    await sh('echo w >> f.txt')
    expect(await sh('git stash')).toMatch(/^Saved working directory and index state WIP on main: [0-9a-f]{7} one\n$/)
    expect(await sh('git status -s; tail -1 f.txt')).toBe('e\n')
    await sh('echo n > n')
    expect(await sh('git stash -u -m 带新文件', 'git stash list')).toMatch(/^stash@\{0\}: On main: 带新文件\nstash@\{1\}: WIP on main: [0-9a-f]{7} one\n$/)
    expect(await sh('git stash pop', 'cat n')).toBe('n\n')
    expect(await sh('git stash pop', 'tail -1 f.txt')).toBe('w\n')
    expect(await sh('git stash pop')).toBe('No stash entries found.\n')
  })
  it('tag、branch 改名、游离', async () => {
    await repo()
    await sh('git tag v1', 'git tag -a v2 -m 第二版', 'git branch -m trunk')
    expect(await sh('git tag -n')).toBe('v1              one\nv2              第二版\n')
    expect(await sh('git cat-file -t v2; git branch')).toBe('tag\n* trunk\n')
    expect(await sh('git describe')).toBe('v2\n')
    expect(await sh('git checkout v1')).toContain("You are in 'detached HEAD' state.")
    await sh('echo 1 > q', 'git add q', 'git commit -m lost')
    expect(await sh('git switch trunk')).toContain('Warning: you are leaving 1 commit behind')
    expect(await sh('git tag -d v1')).toMatch(/^Deleted tag 'v1' \(was [0-9a-f]{7}\)\n$/)
    expect(await sh('git checkout nosuch')).toBe("error: pathspec 'nosuch' did not match any file(s) known to git\n")
  })
  it('bisect 找得到出错的那次', async () => {
    await repo()
    for (let i = 1; i <= 8; i++) await sh(`echo ${i} >> n`, `${i === 6 ? 'touch bug; ' : ''}git add -A`, `git commit -m c${i}`)
    await sh('git bisect start', 'git bisect bad', 'git bisect good HEAD~8')
    expect(await sh("git bisect run sh -c '! test -e bug'")).toMatch(/is the first bad commit\n[\s\S]*    c6\n/)
    expect(await sh('git bisect reset', 'git status')).toContain('On branch main')
  })
  it('别名、补丁', async () => {
    await repo()
    expect(await sh('git config --global alias.st "status -s"', 'echo q > q', 'git st')).toBe('?? q\n')
    await sh('git add q', 'git commit -m q', 'git format-patch -1', 'git reset --hard HEAD~', 'git apply 0001-q.patch')
    expect(await sh('cat q')).toBe('q\n')
    expect(await sh('echo zz >> f.txt', 'git diff > d.patch', 'git checkout f.txt', 'git apply d.patch', 'tail -1 f.txt')).toBe('zz\n')
  })
})

it('三方合并：两边改不同的地方都留下，挨在一起算冲突', () => {
  const names: [string, string] = ['HEAD', 'dev']
  expect(merge3('1\n2\n3\n4\n5\n', '1\nx\n3\n4\n5\n', '1\n2\n3\n4\ny\n', names)).toEqual({ text: '1\nx\n3\n4\ny\n', clash: 0 })
  expect(merge3('1\n2\n', '1\n2\na\n', '1\n2\nb\n', names)).toEqual({ text: '1\n2\n<<<<<<< HEAD\na\n=======\nb\n>>>>>>> dev\n', clash: 1 })
  expect(merge3('', 'a\n', 'a\n', names)).toEqual({ text: 'a\n', clash: 0 })
  expect(merge3('1\n2\n3\n', '1\n3\n', '1\n2\n3\n4\n', names)).toEqual({ text: '1\n3\n4\n', clash: 0 })
})

describe('CourseGit', () => {
  const URL = 'https://git.lug.nwst.edu.cn'
  it('推到自己名下的新仓库，网站上就有了；再克隆下来一样', async () => {
    await repo()
    await sh(`git remote add origin ${URL}/xz_lu/lab1.git`)
    expect(await sh('git push')).toContain('fatal: The current branch main has no upstream branch.')
    const out = await sh('git push -u origin main')
    expect(out).toContain(`To ${URL}/xz_lu/lab1.git\n * [new branch]      main -> main\n`)
    expect(out).toContain("branch 'main' set up to track 'origin/main'.")
    const [p] = of(worldNow(), 'git.push')
    expect(p).toMatchObject({ repo: 'xz_lu/lab1', ref: 'refs/heads/main' })
    expect(p.commits).toHaveLength(1)
    expect(await sh('git push')).toBe('Everything up-to-date\n')
    expect(await sh('git status')).toContain("Your branch is up to date with 'origin/main'.")
    expect(await sh('echo 1 >> f.txt', 'git commit -am two', 'git status')).toContain("Your branch is ahead of 'origin/main' by 1 commit.")
    expect(await sh('git push')).toMatch(/ {3}[0-9a-f]{7}\.\.[0-9a-f]{7} {2}main -> main\n$/)
    expect(await sh('cd ~', `git clone ${URL}/xz_lu/lab1 again`, 'cd again', 'git log --format=%s')).toBe('two\none\n')
    // 两份各改各的：先推的赢，后推的要先拉
    await sh('echo A > a', 'git add a', 'git commit -m a', 'git push', 'cd ~/p', 'echo B > b', 'git add b', 'git commit -m b')
    expect(await sh('git push')).toContain(' ! [rejected]        main -> main (fetch first)\n')
    expect(await sh('git pull')).toContain('fatal: Need to specify how to reconcile divergent branches.')
    expect(await sh('git pull --rebase', 'git log --format=%s')).toBe('b\na\ntwo\none\n')
    expect(await sh('git push')).toMatch(/main -> main\n$/)
    expect(await sh('cd ~/again', 'git pull')).toContain('Fast-forward\n')
    await sh('git tag -a v1 -m 交', 'git push origin v1')
    expect(await sh(`git ls-remote --tags ${URL}/xz_lu/lab1`)).toMatch(/refs\/tags\/v1\n[0-9a-f]{40}\trefs\/tags\/v1\^\{\}\n$/)
    expect(await sh('git push origin main:dev', 'git push origin :dev')).toContain(' - [deleted]         dev\n')
  })
  it('别人的仓库推不进去，太大的也不行', async () => {
    await repo()
    expect(await sh(`git push ${URL}/cs1001a/oj-template.git main`)).toContain('The requested URL returned error: 403')
    expect(await sh(`git push ${URL}/nobody/none.git main`)).toContain('not found')
    expect(await sh('git push git@git.lug.nwst.edu.cn:xz_lu/a.git main')).toContain('Permission denied (publickey).')
    m.vfs.write('/home/xz_lu/p/big', 'x'.repeat(300_000))
    expect(await sh('git add big', 'git commit -m big', `git push ${URL}/xz_lu/big.git main`)).toContain('[remote rejected] main -> main (unpacker error)')
    expect(of(worldNow(), 'git.push')).toHaveLength(0)
    expect(await sh('git clone https://github.com/torvalds/linux')).toContain('Could not resolve host: github.com')
  })
  it('本机目录之间也能克隆、拉', async () => {
    await repo()
    expect(await sh('cd ~', 'git clone p q', 'cd q', 'git log --format=%s')).toBe('one\n')
    await sh('cd ~/p', 'echo 2 >> f.txt', 'git commit -am two')
    expect(await sh('cd ~/q', 'git pull', 'tail -1 f.txt')).toBe('2\n')
    expect(await sh('git push')).toBe('Everything up-to-date\n')
  })
  it('--depth 1 只有一次提交', async () => {
    expect(await sh(`git clone --depth 1 ${URL}/cy_ops/cs1002a-lab`, 'cd cs1002a-lab', 'git log --oneline | wc -l')).toBe('1\n')
  })
})

it('不带 -m 时打开编辑器写说明', async () => {
  boot()
  const t = terminal(m)
  await t.type('git init p', 'cd p', 'echo 1 > a', 'git add a')
  t.con.submit('git commit')
  await t.wait(30)
  await t.settle()
  expect(t.screen().join('\n')).toContain('# Please enter the commit message for your changes.')
  await t.press('hello<C-o><CR><C-x>')
  expect(t.text()).toMatch(/\[main \(root-commit\) [0-9a-f]{7}\] hello\n/)
})
