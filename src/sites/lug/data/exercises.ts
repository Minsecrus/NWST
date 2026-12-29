/** Linux 101 每节后面的练习。try 是一种做法，都在 Freeshell 上试过；see 是做对了会看到的一行 */
export interface Exercise {
  ask: string
  try: string[]
  see?: string
  /** 要按键才能做的，不能照着敲完 */
  keys?: boolean
}
export const EXERCISES: Record<string, Exercise[]> = {
  terminal: [
    { ask: '问问它：我是谁，这台机器叫什么，现在几点。', try: ['whoami', 'hostname', 'date'], see: 'xz_lu' },
    { ask: '家目录里有一个名字很长的目录。只敲开头两个字母，让 Tab 替你写完，进去看看，再用三个字符回到刚才的地方。', try: ['cd cs1002a-lab', 'ls', 'cd -'], see: 'lab1' },
    { ask: '跑一条要等一百秒的命令，等不及了，让它停下。', try: ['sleep 100'], keys: true },
  ],
  files: [
    { ask: '建一个 `ex` 目录，里面再建一个 `report`，放一个写着一行字的 `a.txt`，复制成 `b.txt`。两层目录只用一条命令。', try: ['mkdir -p ex/report', 'echo 第一份报告 > ex/report/a.txt', 'cp ex/report/a.txt ex/report/b.txt', 'ls ex/report'], see: 'a.txt  b.txt' },
    { ask: '先走到 `/usr/share/doc`，再回家。回三次：一次用绝对路径，一次用相对路径，一次只敲两个字符。', try: ['cd /usr/share/doc', 'cd /home/xz_lu', 'cd /usr/share/doc', 'cd ../../../home/xz_lu', 'cd /usr/share/doc', 'cd', 'pwd'], see: '/home/xz_lu' },
    { ask: '`cs1002a-lab` 里一共有几个 `.c` 文件？不要自己数。', try: ["find cs1002a-lab -name '*.c' | wc -l"], see: '7' },
  ],
  dotfiles: [
    { ask: '`ls` 和 `ls -a` 看家目录，差在哪几个？', try: ['ls ~', 'ls -a ~'], see: '.bashrc' },
    { ask: '`.bashrc` 里给你定义了哪些简写？', try: ["grep '^alias' ~/.bashrc"], see: 'alias' },
    { ask: '把整个 `cs1002a-lab` 复制成 `ex/copy`，证明点开头的文件也跟过去了。', try: ['mkdir -p ex', 'cp -r cs1002a-lab ex/copy', 'ls -a ex/copy', 'rm -rf ex/copy'], see: '.gitignore' },
  ],
  permissions: [
    { ask: '写一个两行的脚本 `hi.sh`，直接用 `./hi.sh` 跑，被拒绝；修好它。', try: ["printf '#!/bin/sh\\necho 我跑起来了\\n' > hi.sh", './hi.sh', 'chmod +x hi.sh', './hi.sh'], see: '我跑起来了' },
    { ask: '用数字把 `hi.sh` 改成只有自己能读写，看第一列变成什么样。', try: ['chmod 600 hi.sh', 'ls -l hi.sh'], see: '-rw-------' },
    { ask: '`/etc/shadow` 你为什么看不了？让 `ls` 告诉你。', try: ['cat /etc/shadow', 'ls -l /etc/shadow'], see: 'root' },
  ],
  pipes: [
    { ask: '把协会的练习文件拿下来，`ex/access.txt` 是镜像站某天早上的日志。谁来得最勤？', try: ['git clone https://git.lug.nwst.edu.cn/nwlug/linux101-docs.git', 'cd linux101-docs/ex', "cut -d' ' -f1 access.txt | sort | uniq -c | sort -rn | head -3", 'cd ~'], see: '10.12.4.17' },
    { ask: '还是这份日志，第三列是字节数。一共发出去多少字节？', try: ["awk '{s += $3} END {printf \"%.0f\\n\", s}' linux101-docs/ex/access.txt"], see: '10776526366' },
    { ask: '`sort a.txt > a.txt` 会得到什么？先猜，再试。', try: ["printf '3\\n1\\n2\\n' > a.txt", 'sort a.txt > a.txt', 'wc -c a.txt'], see: '0 a.txt' },
  ],
  git: [
    { ask: '自己建一个仓库，提交两次，用 `git log` 看到它们。第一次用要先告诉 git 你是谁。', try: ['git config --global user.name "陆行舟"', 'git config --global user.email xz_lu@mail.nwst.edu.cn', 'mkdir -p ex/first', 'cd ex/first', 'git init', 'echo 一 > a.txt', 'git add a.txt', 'git commit -m "第一次"', 'echo 二 >> a.txt', 'git commit -am "第二次"', 'git log --oneline', 'cd ~'], see: '第二次' },
    { ask: '`cs1002a-lab` 里 `lab1/btest.c` 有一行 `long long`，是哪天改成这样的，为什么改？', try: ['cd cs1002a-lab', "git blame lab1/btest.c | grep 'long long'", 'git log --oneline -- lab1/btest.c', 'cd ~'], see: '2014-09-16' },
    { ask: '往 `README.md` 末尾乱写一行，再把它救回来。', try: ['cd cs1002a-lab', 'echo 乱写的 >> README.md', 'git status', 'git checkout -- README.md', 'git status', 'cd ~'], see: 'nothing to commit' },
  ],
  hash: [
    { ask: '`echo hello` 和 `printf hello` 的 SHA-256 一样吗？差在哪一个字节？', try: ['echo hello | sha256sum', 'printf hello | sha256sum', 'echo hello | od -c'], see: '2cf24dba5fb0a30e' },
    { ask: '给 `cs1002a-lab` 里所有的 `.c` 做一份清单，核对一遍；改动其中一个，再核对。', try: ["find cs1002a-lab -name '*.c' | xargs sha256sum > SUMS", 'sha256sum -c SUMS', 'echo >> cs1002a-lab/hello.c', 'sha256sum -c SUMS', 'cd cs1002a-lab', 'git checkout -- hello.c', 'cd ~'], see: 'hello.c: FAILED' },
  ],
  time: [
    { ask: '这台机器现在的北京时间和 UTC 各是几点？是同一天吗？', try: ['date', 'date -u'], see: 'UTC' },
    { ask: '日志里写着 `2026-09-20T17:05:00Z`，在这边是哪天几点？', try: ["date -d '2026-09-20 17:05 UTC'"], see: 'Sep 21 01:05:00' },
    { ask: '把 1758000000 这个时间戳换成看得懂的时间，再换回去。', try: ["date -d @1758000000 '+%F %T'", "date -d '2025-09-16 13:20:00' +%s"], see: '1758000000' },
  ],
  ssh: [
    { ask: '生成一对密钥，看清楚哪个文件能给别人、哪个不能，各自的权限是什么。', try: ["ssh-keygen -t ed25519 -N '' -f ~/.ssh/id_ed25519", 'ls -l ~/.ssh', 'cat ~/.ssh/id_ed25519.pub'], see: 'ssh-ed25519' },
    { ask: '把公钥加到 [CourseGit 的设置](git.lug.nwst.edu.cn/settings/keys)里，对一下那边显示的指纹和这边算出来的是不是同一串。', try: ['ssh-keygen -lf ~/.ssh/id_ed25519.pub'], see: 'SHA256:' },
  ],
  help: [
    { ask: '`ls` 有一个选项能按大小排序，是哪个？从手册里找出来，别搜网页。', try: ['man ls | grep 大小', 'ls -lS cs1002a-lab'], see: 'Makefile' },
    { ask: '`cd` 和 `ls` 都是命令，但是不是同一种东西。让 bash 告诉你差别。', try: ['type cd', 'type ls'], see: 'builtin' },
    { ask: '用 `less` 打开一个长文件，搜一个词，跳到下一处，退出来。', try: ['less cs1002a-lab/lab1/README.md'], keys: true },
  ],
}
export const exId = (slug: string, i: number) => `${slug}.${i}`
