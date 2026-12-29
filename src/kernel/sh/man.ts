import { padEnd, width } from './fmt'
import { defs } from './util'

/** 名字: [一句话, 用法, 选项或示例...]。选项用两个空格以上与说明隔开 */
const PAGES: Record<string, [string, string, ...string[]]> = {
  ls: ['列出目录里的内容', 'ls [选项] [文件或目录]...', '-a  连同以 . 开头的隐藏文件一起列出', '-A  同 -a，但不列 . 和 ..', '-l  长格式：权限、链接数、属主、属组、大小、修改时间、名字', '-h  配合 -l，大小写成 4.0K 这样', '-t  按修改时间排，新的在前', '-S  按大小排，大的在前', '-r  倒序', '-R  连同子目录一起列', '-d  只看目录本身，不看里面', '-1  一行一个'],
  cd: ['切换当前目录', 'cd [目录]', '不写目录时回到家目录', '-  回到上一个目录', '..  上一级目录'],
  pwd: ['显示当前目录', 'pwd'],
  cat: ['把文件内容依次输出', 'cat [选项] [文件]...', '-n  加行号', '-b  加行号，空行不算', '-A  显示行尾和制表符'],
  head: ['显示文件开头几行', 'head [选项] [文件]...', '-n N  显示前 N 行，缺省 10；N 为负时不显示最后 N 行', '-c N  显示前 N 个字节'],
  tail: ['显示文件末尾几行', 'tail [选项] [文件]...', '-n N  显示最后 N 行，缺省 10；写成 +N 时从第 N 行开始', '-f  持续显示新增的内容'],
  less: ['分页查看文件', 'less [文件]', '在网页终端里会直接输出全文，往上翻即可'],
  grep: ['在文件里找匹配的行', 'grep [选项] 模式 [文件]...', '-i  不分大小写', '-n  显示行号', '-v  只要不匹配的行', '-r  连同子目录一起找', '-c  只数有几行', '-l  只列文件名', '-o  只显示匹配的那一部分', '-w  整个单词匹配', '-E  扩展正则，+ ? | ( ) 不用加反斜杠', '-A N  连同后 N 行；-B 为前，-C 为前后'],
  find: ['按条件找文件', 'find [起点]... [条件]', "-name '*.log'  按名字，通配符要加引号", '-type f  只要文件；d 为目录', '-maxdepth N  最多往下找 N 层', '-size +10k  大于 10 KB', '-mtime -7  七天之内改过', '-exec 命令 {} \\;  对找到的每一个执行命令'],
  diff: ['比较两个文件', 'diff [选项] 文件1 文件2', '-u  统一格式，带上下文', '-r  比较两个目录', '-q  只说是否不同', '< 开头的行只在文件1里，> 开头的只在文件2里。相同时没有输出'],
  wc: ['统计行数、词数、字节数', 'wc [选项] [文件]...', '-l  行数', '-w  词数', '-c  字节数', '-m  字符数'],
  sort: ['按行排序', 'sort [选项] [文件]...', '-n  按数值', '-r  倒序', '-u  去掉重复的行', '-k N  按第 N 列', '-t C  用 C 作列的分隔符'],
  uniq: ['合并相邻的重复行', 'uniq [选项] [文件]', '-c  前面写上重复次数', '-d  只要重复过的', '-u  只要没重复的', '只看相邻的行，所以通常先 sort'],
  cut: ['从每行里取出几列', 'cut -f 列 [-d 分隔符] [文件]...', '-d C  分隔符，缺省为制表符', '-f 1,3  第 1、3 列', '-c 1-8  第 1 到 8 个字符'],
  tr: ['替换或删除字符', 'tr [选项] 集合1 [集合2]', '只读标准输入，例如 echo hello | tr a-z A-Z', '-d  删掉集合1里的字符', '-s  连续重复的压成一个'],
  sed: ['按规则逐行编辑文本', "sed [选项] '脚本' [文件]...", "s/旧/新/g  替换，不加 g 时每行只换第一处", '3,5d  删掉第 3 到 5 行', '-n 10,20p  只显示第 10 到 20 行', '-i  直接改文件', '-E  扩展正则'],
  awk: ['按列处理文本', "awk [-F 分隔符] '模式 { 动作 }' [文件]...", "'{print $1, $3}'  输出第 1、3 列", "'$3 > 10'  只要第 3 列大于 10 的行", "'{s += $2} END {print s}'  第 2 列求和", 'NR 是行号，NF 是这一行有几列，$NF 是最后一列'],
  xargs: ['把标准输入拼成命令的参数', 'xargs [选项] 命令 [参数]...', '-n N  每次最多 N 个', "-I {}  把 {} 换成每一行的内容", "例如 find . -name '*.c' | xargs wc -l"],
  tee: ['一边显示一边写进文件', 'tee [-a] 文件...', '-a  接在文件末尾，不覆盖'],
  echo: ['输出一行文字', 'echo [选项] [文字]...', '-n  末尾不换行', '-e  认 \\n \\t 这类转义'],
  printf: ['按格式输出', "printf 格式 [参数]...", "例如 printf '%-8s %5.1f\\n' abc 3.14159"],
  touch: ['更新文件的修改时间，没有就新建一个空的', 'touch 文件...'],
  mkdir: ['新建目录', 'mkdir [选项] 目录...', '-p  上级目录不存在时一并建好'],
  rmdir: ['删除空目录', 'rmdir 目录...'],
  rm: ['删除文件', 'rm [选项] 文件...', '-r  连同目录里的内容', '-f  不存在也不报错', '删掉的东西没有回收站'],
  mv: ['移动或改名', 'mv 原来的 新的', 'mv 文件... 目录', '-n  目标已存在时不覆盖'],
  cp: ['复制', 'cp [选项] 原来的 新的', '-r  复制目录', '-p  保留修改时间', '-n  目标已存在时不覆盖'],
  ln: ['建立链接', 'ln [-s] 目标 链接名', '家目录在网络盘上，这里不支持链接'],
  chmod: ['修改权限', 'chmod [-R] 权限 文件...', '755  属主可读写执行，其他人可读可执行', 'u+x  给属主加上执行权限', 'go-r  去掉其他人的读权限'],
  stat: ['显示文件的详细信息', 'stat [-c 格式] 文件...', "-c '%a %U %y %n'  八进制权限、属主、修改时间、名字"],
  file: ['判断文件是什么类型', 'file 文件...'],
  du: ['统计占用空间', 'du [选项] [目录]...', '-s  只要总数', '-h  写成 K、M、G'],
  df: ['查看磁盘剩余空间', 'df [-h]'],
  tar: ['打包与解包', 'tar 选项 -f 包名 [文件]...', '-c  打包', '-x  解包', '-t  看包里有什么', '-v  列出处理的文件', '-C 目录  解到指定目录', '这台机器没装 gzip，-z 用不了'],
  env: ['显示环境变量，或带着新的变量执行命令', 'env [名=值]... [命令]'],
  export: ['把变量交给之后执行的命令', 'export 名=值'],
  alias: ['给命令起别名', "alias 名='命令'", '不带参数时列出已有的别名'],
  which: ['显示命令在哪里', 'which 命令...'],
  type: ['说明一个名字是命令、别名还是内置', 'type 名字...'],
  whoami: ['显示当前用户名', 'whoami'],
  id: ['显示用户和组的编号', 'id [用户]'],
  hostname: ['显示主机名', 'hostname'],
  uname: ['显示系统信息', 'uname [-a]', '-r  内核版本', '-a  全部'],
  date: ['显示日期和时间，也能换算', 'date [选项] [+格式]', '-u  按 UTC 显示', "-d '时间'  换算给定的时间，例如 date -d '2026-09-01 08:00 UTC'", "-d @秒数  从 1970 年起的秒数换成日期", "+'%Y-%m-%d %H:%M:%S'  自定格式", '%s 是秒数，%z 是时区，%A 是星期几'],
  cal: ['显示日历', 'cal [[月] 年]'],
  uptime: ['显示开机多久、负载如何', 'uptime'],
  ps: ['列出进程', 'ps [aux]', '这里只能看到自己的进程'],
  top: ['显示进程和资源占用', 'top'],
  free: ['显示内存使用', 'free [-h]'],
  history: ['显示敲过的命令', 'history [N]', '-c  清空', '!!  再执行一次上一条', '!N  再执行第 N 条'],
  clear: ['清屏', 'clear', 'Ctrl+L 也可以'],
  man: ['查看命令的说明', 'man 命令'],
  help: ['列出能用的命令', 'help [命令]'],
  sha256sum: ['计算或核对 SHA-256', 'sha256sum [文件]...', '-c 清单  按清单逐个核对，清单每行是“哈希  文件名”', '文件改动一个字节，结果就完全不同'],
  md5sum: ['计算或核对 MD5', 'md5sum [文件]...', '-c 清单  按清单核对', 'MD5 已经能造出碰撞，只适合查传输出错，防不了有意篡改'],
  base64: ['Base64 编码与解码', 'base64 [-d] [文件]', '-d  解码', '-w 0  不折行'],
  xxd: ['十六进制查看文件', 'xxd [选项] [文件]', '-l N  只看前 N 个字节', '-p  只输出十六进制', '-r  从十六进制还原'],
  seq: ['输出一串数字', 'seq [起点 [步长]] 终点', '-w  位数补齐', '-s 分隔符  缺省为换行'],
  sleep: ['等一会儿', 'sleep 秒数'],
  yes: ['不停地输出同一行', 'yes [文字]'],
  ping: ['测试能否连通', 'ping [-c 次数] 主机', '最后一行的 rtt 是往返时间，packet loss 是丢包率'],
  traceroute: ['显示到目标经过哪些路由器', 'traceroute 主机', '* * * 表示这一跳没有回应'],
  nc: ['连接端口', 'nc -vz 主机 端口', '-z  只试能不能连上，不传数据', '-v  说明结果', '端口可以写成 4000-4010', 'refused 是主机在、端口没开；timed out 是没有任何回应'],
  curl: ['请求网址', 'curl [选项] 网址', '-I  只看响应头', '-i  连同响应头一起显示', '-o 文件  存成文件', '-s  不显示进度'],
  ssh: ['登录另一台机器', 'ssh [-p 端口] 用户@主机', '-p  缺省为 22'],
  git: ['版本管理', 'git 子命令 [参数]', 'log  提交历史，--oneline 一行一个，--all 连同其他分支', 'show 提交  某次提交改了什么', 'diff 提交1 提交2  两个版本的差别', 'branch -a  所有分支', 'tag  所有标签', 'checkout 名字  切到分支或标签', 'status  有哪些改动没提交', '撤销过的提交仍然留在历史里'],
  make: ['按 Makefile 编译', 'make [选项] [目标]', '不写目标时做第一个', '-n  只显示要执行的命令', '-B  不管新旧，全部重做', '-C 目录  先进入目录', '目标比依赖新时不会重做'],
  gcc: ['C 编译器', 'gcc [选项] 源文件... -o 输出', '-Wall  打开常用警告', '-D名=值  定义宏', '-c  只编译不链接', '-O2  优化'],
  gpg: ['加密、解密与签名', 'gpg [选项] [文件]', '--decrypt 文件  用自己的私钥解密', '--list-packets 文件  看密文的结构', '--list-keys  列出公钥；--list-secret-keys 列出私钥'],
  sudo: ['以管理员身份执行', 'sudo 命令', '要先被管理员加进 sudoers'],
  sinfo: ['查看各分区的节点状态', 'sinfo [-p 分区] [-N]', 'idle 空闲，mix 用了一部分，alloc 用满，drain 检修'],
  squeue: ['查看作业队列', 'squeue [选项]', '-u 用户  只看某人的', '--me  只看自己的', '-p 分区  只看某个分区', '-t PD  只看排队的', 'ST 列 R 为运行，PD 为排队'],
  scontrol: ['查看作业、节点和分区的详细信息', 'scontrol show job|node|partition [编号或名字]', '别人的作业看不到命令行和工作目录'],
  scancel: ['撤销作业', 'scancel 作业号', '只能撤销自己的'],
  bash: ['执行脚本', 'bash 脚本 [参数]...', "-c '命令'  执行一行命令"],
  test: ['判断条件', 'test 条件，或 [ 条件 ]', '-f 文件  是普通文件', '-d 目录  是目录', '-z 字符串  为空', 'a = b  字符串相等', '1 -lt 2  数值比较：-eq -ne -lt -le -gt -ge'],
  tree: ['以树形列出目录', 'tree [-a] [-L 层数] [目录]'],
  sl: ['ls 敲反了', 'sl'],
  shuf: ['把各行打乱', 'shuf [-n 行数] [文件]', '-n 1  随机取一行'],
  paste: ['把几个文件按列拼起来', 'paste [选项] 文件...', '-d C  分隔符，缺省为制表符', '-s  把一个文件的各行拼成一行'],
  fortune: ['随机来一句', 'fortune'],
}
const ALIAS: Record<string, string> = { more: 'less', '[': 'test', cc: 'gcc', gawk: 'awk', mawk: 'awk', egrep: 'grep', fgrep: 'grep', netcat: 'nc', tracepath: 'traceroute', sh: 'bash', dir: 'ls', unalias: 'alias', printenv: 'env' }

export function manual(name: string): string | null {
  const key = ALIAS[name] ?? name
  if (!Object.hasOwn(PAGES, key)) return null
  const [what, usage, ...rest] = PAGES[key]
  const out = ['名称', `    ${key} - ${what}`, '', '用法', `    ${usage}`]
  // “选项  说明”两列对齐，其余原样
  const rows = rest.map((r) => /^(\S.*?) {2}(?=\S)(.*)$/.exec(r))
  const w = Math.min(26, Math.max(0, ...rows.map((m) => (m ? width(m[1]) : 0))))
  if (rest.length) out.push('', '说明', ...rest.map((r, i) => `    ${rows[i] ? `${padEnd(rows[i]![1], w)}  ${rows[i]![2]}` : r}`))
  return out.join('\n')
}

function ascii() {
  const names = 'NUL SOH STX ETX EOT ENQ ACK BEL BS HT LF VT FF CR SO SI DLE DC1 DC2 DC3 DC4 NAK SYN ETB CAN EM SUB ESC FS GS RS US SPACE'.split(' ')
  const cell = (n: number) => `${String(n).padStart(3)}  ${n.toString(16).toUpperCase().padStart(2, '0')}  ${(names[n] ?? (n === 127 ? 'DEL' : String.fromCharCode(n))).padEnd(5)}`
  return ['名称', '    ascii - ASCII 码表，每组依次为十进制、十六进制、字符', '', ...Array.from({ length: 32 }, (_, r) => '    ' + [0, 32, 64, 96].map((b) => cell(b + r)).join('   ').trimEnd())].join('\n')
}

export const man = defs({
  man(c) {
    const n = c.args.filter((a) => !/^-|^\d$/.test(a))[0]
    if (!n) {
      c.err('What manual page do you want?\nFor example, try \'man man\'.')
      return 1
    }
    const page = n === 'ascii' ? ascii() : c.sh.allowed(n) ? manual(n) : null
    if (!page) {
      c.err(`No manual entry for ${n}`)
      return 16
    }
    c.out(c.tty ? page.replace(/^(名称|用法|说明)$/gm, '\x1b[1m$1\x1b[0m') : page)
  },
})
