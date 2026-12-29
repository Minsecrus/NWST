import { padEnd, width } from './fmt'
import { page as pager } from './pager'
import { defs } from './util'

/** 名字: [一句话, 用法, 选项或示例...]。选项用两个空格以上与说明隔开 */
const PAGES: Record<string, [string, string, ...string[]]> = {
  ls: ['列出目录里的内容', 'ls [选项] [文件或目录]...', '-a  连同以 . 开头的隐藏文件一起列出', '-A  同 -a，但不列 . 和 ..', '-l  长格式：权限、链接数、属主、属组、大小、修改时间、名字', '-h  配合 -l，大小写成 4.0K 这样', '-t  按修改时间排，新的在前', '-S  按大小排，大的在前', '-r  倒序', '-R  连同子目录一起列', '-d  只看目录本身，不看里面', '-1  一行一个'],
  cd: ['切换当前目录', 'cd [目录]', '不写目录时回到家目录', '-  回到上一个目录', '..  上一级目录'],
  pwd: ['显示当前目录', 'pwd'],
  cat: ['把文件内容依次输出', 'cat [选项] [文件]...', '-n  加行号', '-b  加行号，空行不算', '-A  显示行尾和制表符'],
  head: ['显示文件开头几行', 'head [选项] [文件]...', '-n N  显示前 N 行，缺省 10；N 为负时不显示最后 N 行', '-c N  显示前 N 个字节'],
  tail: ['显示文件末尾几行', 'tail [选项] [文件]...', '-n N  显示最后 N 行，缺省 10；写成 +N 时从第 N 行开始', '-f  持续显示新增的内容'],
  less: ['分页查看文件', 'less [-N] [文件]', '空格  下一屏，b 上一屏', '/词  往下找，?词 往上找', 'n  下一处，N 上一处', 'g  开头，G 末尾', '-N  加行号', 'q  退出'],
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
  ln: ['建立链接', 'ln [-s] 目标 链接名', '-s  符号链接，只记着目标的路径，目标没了它就断了', '-f  链接名已经有了就换掉', '不加 -s 是硬链接，两个名字指着同一份内容'],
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
  ps: ['列出进程', 'ps [选项]', 'ps aux  所有人的，带占用', 'ps -ef  所有人的，带父进程号', '-u 用户  只看某人的'],
  top: ['显示进程和资源占用', 'top'],
  free: ['显示内存使用', 'free [-h]'],
  history: ['显示敲过的命令', 'history [N]', '-c  清空', '!!  再执行一次上一条', '!N  再执行第 N 条', '!词  最近一条以这个词开头的', '存在 ~/.bash_history 里'],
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
  ping: ['测试能否连通', 'ping [选项] 主机', '-c 次数  发够就停，不写时按 Ctrl+C 停', '-6  走 IPv6', '最后一行的 rtt 是往返时间，packet loss 是丢包率'],
  traceroute: ['显示到目标经过哪些路由器', 'traceroute 主机', '* * * 表示这一跳没有回应'],
  nc: ['连接端口', 'nc [选项] 主机 端口', '-z  只试能不能连上，不传数据', '-v  说明结果', '-l 端口  自己听着，等别人连', '端口可以写成 4000-4010', 'refused 是主机在、端口没开；timed out 是没有任何回应'],
  curl: ['请求网址', 'curl [选项] 网址', '-I  只看响应头', '-i  连同响应头一起显示', '-v  把来往的过程都打出来', '-L  跟着跳转走', '-o 文件  存成文件；-O 用原来的名字', '-s  不显示进度', '-6  走 IPv6'],
  ssh: ['登录另一台机器', 'ssh [选项] [用户@]主机 [命令]', '-p 端口  缺省为 22', '-i 文件  用哪把私钥', '后面写了命令就只执行那一条', '~.  单独敲一行，强行断开', '常用的主机可以写进 ~/.ssh/config'],
  git: ['版本管理', 'git 子命令 [参数]', 'init、clone 网址  新建，或者拷一份下来', 'config --global user.name 名字  头一回用要先说自己是谁', 'status  改了什么，暂存了什么', 'add 文件  放进暂存区；commit -m 说明 提交', 'diff  还没暂存的改动；--staged 是已经暂存的', 'log --oneline --graph --all  历史', 'show 提交  某一次改了什么', 'switch 分支  切换；-c 名字 新建并切过去', 'merge 分支、rebase 分支  合到一起', 'restore 文件  丢掉没提交的改动', 'revert 提交  再提交一次反过来的', 'stash、stash pop  先收起来，过会儿再拿出来', 'pull、push  和远端同步', 'reflog  HEAD 去过哪里，误删的分支从这里找'],
  make: ['按 Makefile 编译', 'make [选项] [目标]', '不写目标时做第一个', '-n  只显示要执行的命令', '-B  不管新旧，全部重做', '-C 目录  先进入目录', '目标比依赖新时不会重做'],
  gcc: ['C 编译器', 'gcc [选项] 源文件... -o 输出', '-Wall  打开常用警告', '-std=c99  按哪一版标准', '-D名=值  定义宏', '-I目录  头文件在哪里找', '-c  只编译不链接', '-O2  优化'],
  gpg: ['加密、解密与签名', 'gpg [选项] [文件]', '--decrypt 文件  用自己的私钥解密', '--list-packets 文件  看密文的结构', '--list-keys  列出公钥；--list-secret-keys 列出私钥'],
  sudo: ['以管理员身份执行', 'sudo 命令', '要先被管理员加进 sudoers'],
  sinfo: ['查看各分区的节点状态', 'sinfo [-p 分区] [-N]', 'idle 空闲，mix 用了一部分，alloc 用满，drain 检修'],
  squeue: ['查看作业队列', 'squeue [选项]', '-u 用户  只看某人的', '--me  只看自己的', '-p 分区  只看某个分区', '-t PD  只看排队的', 'ST 列 R 为运行，PD 为排队'],
  scontrol: ['查看作业、节点和分区的详细信息', 'scontrol show job|node|partition [编号或名字]', '别人的作业看不到命令行和工作目录'],
  scancel: ['撤销作业', 'scancel [选项] 作业号...', '--me  撤销自己全部的', '--me -t PD  只撤销还在排队的', '-n 名字  按作业名', '只能撤销自己的'],
  sbatch: ['提交作业', 'sbatch [选项] 脚本 [参数]...', '-p 分区、-n 进程数、-t 时限  盖过脚本里 #SBATCH 写的', '--wrap=命令  不写脚本，直接交一条命令', '成功时返回作业号'],
  srun: ['在分到的节点上启动程序', 'srun [-n 份数] 命令', '写在作业脚本里用'],
  sacct: ['自己交过的作业', 'sacct [选项]', '-j 作业号  只看这一个', '-X  不列每一步', '-o 列名,列名  例如 -o JobID,State,Elapsed'],
  bash: ['执行脚本', 'bash [选项] 脚本 [参数]...', "-c '命令'  执行一行命令", '-x  执行前先把每一行打出来', '-n  只查语法，不执行'],
  test: ['判断条件', 'test 条件，或 [ 条件 ]', '-f 文件  是普通文件', '-d 目录  是目录', '-z 字符串  为空', 'a = b  字符串相等', '1 -lt 2  数值比较：-eq -ne -lt -le -gt -ge'],
  tree: ['以树形列出目录', 'tree [-a] [-L 层数] [目录]'],
  sl: ['ls 敲反了', 'sl'],
  shuf: ['把各行打乱', 'shuf [-n 行数] [文件]', '-n 1  随机取一行'],
  paste: ['把几个文件按列拼起来', 'paste [选项] 文件...', '-d C  分隔符，缺省为制表符', '-s  把一个文件的各行拼成一行'],
  fortune: ['随机来一句', 'fortune'],
  cowsay: ['让一头牛说话', 'cowsay 文字'],

  nano: ['简单的编辑器', 'nano [文件]', 'Ctrl+O 回车  保存', 'Ctrl+X  退出', 'Ctrl+W  查找', 'Ctrl+K  剪掉一行，Ctrl+U 贴回来'],
  vim: ['编辑器', 'vim [文件]', '打开时在普通模式，按 i 才能打字，按 Esc 回来', ':w  保存，:q 退出，:wq 存了再走，:q! 不存', 'h j k l  左下上右', 'dd 删一行，yy 抄一行，p 贴上', 'u  撤销，Ctrl+R 重做', '/词  查找，n 下一处', ':%s/旧/新/g  全部替换', ':set nu  行号'],
  tmux: ['断线以后还在的终端', 'tmux [子命令]', '不带参数是新开一个', 'ls  有哪些', 'attach  接回去', '里面先按 Ctrl+B，再按：', 'd  离开，里面的接着跑', 'c  新窗口，n 下一个，0–9 按编号', ',  给窗口改名', '?  所有按键'],
  python3: ['Python 解释器', 'python3 [选项] [文件] [参数]...', '不写文件时一行一行地试，Ctrl+D 离开', "-c '代码'  执行一段代码", '-m json.tool  把 JSON 排整齐'],
  pip: ['装 Python 的包', 'pip list', '这台机器上不能往系统里装'],
  sz: ['把文件存到浏览器的“下载内容”', 'sz 文件...', '整个目录先用 tar czf 打包'],
  rz: ['从浏览器的“下载内容”取文件', 'rz [文件名]...', '不写名字时列出来挑', '-y  盖掉同名的'],
  'reset-home': ['家目录变回刚开通的样子', 'reset-home'],

  scp: ['在两台机器之间复制文件', 'scp [选项] 来源 目标', '另一台机器上的写成 用户@主机:路径', '-r  连同目录', '-P 端口  注意是大写', '冒号漏了，就成了在本机改名复制'],
  sftp: ['在两台机器之间传文件', 'sftp 用户@主机', 'ls、cd、pwd  那边；前面加 l 是这边', 'get 文件  拿过来，put 文件 送过去', 'bye  离开'],
  'ssh-keygen': ['生成和查看密钥', 'ssh-keygen [选项]', '-t ed25519  用哪种算法', '-C 备注  写在公钥末尾', '-f 文件  存在哪里', '-l -f 文件  看指纹', '-y -f 私钥  由私钥算出公钥', '-R 主机  忘掉这台主机的指纹', '.pub 那个给人，另一个不给任何人'],
  'ssh-copy-id': ['把自己的公钥放到另一台机器上', 'ssh-copy-id [-i 文件] 用户@主机'],
  'ssh-keyscan': ['看一台主机的公钥', 'ssh-keyscan 主机...'],
  'ssh-add': ['把密钥交给 ssh-agent', 'ssh-add [文件]', '-l  已经交了哪些'],
  'ssh-agent': ['替你拿着密钥的后台程序', 'eval "$(ssh-agent)"'],
  wget: ['下载文件', 'wget [选项] 网址...', '-O 文件  存成别的名字，- 是打在屏幕上', '-c  接着上次的下', '-q  不说话', '同名的不会盖掉，后面加 .1'],
  dig: ['查域名', 'dig [@服务器] 域名 [类型]', '+short  只要结果', '-x 地址  反过来查', '类型有 A、AAAA、MX、NS、CNAME'],
  host: ['查域名，结果只有一两行', 'host [-t 类型] 域名或地址'],
  nslookup: ['查域名', 'nslookup [-type=类型] 域名 [服务器]'],
  ip: ['看网卡、地址和路由', 'ip [选项] addr|link|route|neigh', 'ip a  所有地址，ip r 路由表', '-br  一行一个', 'route get 地址  去那里走哪条路'],
  ss: ['看开着的端口和连接', 'ss [选项]', '-t  TCP，-l 在听的，-n 不翻译名字，-p 是哪个程序'],
  arp: ['看邻居的 MAC 地址', 'arp'],
  nmap: ['看哪些端口开着', 'nmap [选项] 主机或网段', '-p 1-1000  看这些端口', '-sn  只看主机在不在', '别人的机器不要扫，会被当成攻击'],

  chown: ['改属主', 'chown [-R] 用户[:组] 文件...', '只有 root 能把文件送给别人'],
  readlink: ['看符号链接指着哪里', 'readlink [-f] 文件', '-f  一直跟到底'],
  realpath: ['绝对路径', 'realpath 文件...'],
  basename: ['路径里的文件名', 'basename 路径 [后缀]', '写了后缀就把它去掉'],
  dirname: ['路径里的目录', 'dirname 路径'],
  install: ['复制并设好权限', 'install [-m 权限] 来源 目标', '-d  建目录'],
  mktemp: ['建一个临时文件', 'mktemp [-d]', '-d  建目录'],
  truncate: ['把文件改成指定大小', 'truncate -s 大小 文件...'],
  split: ['把大文件切成几份', 'split [选项] 文件 [前缀]', '-l N  每份 N 行', '-b 大小  每份多大'],
  dd: ['按块复制', 'dd if=来源 of=目标 bs=大小 count=块数'],
  sync: ['把缓存写进磁盘', 'sync'],
  cmp: ['比较两个文件，说出第一处不同在哪', 'cmp [-s] 文件1 文件2'],
  comm: ['两个排好序的文件，各有哪些行', 'comm [-123] 文件1 文件2', '三列依次是只在 1、只在 2、两边都有', '-12  只要两边都有的'],
  join: ['按共同的一列拼起来', 'join [-t 分隔符] 文件1 文件2', '两边都要先按那一列排好序'],
  nl: ['加行号', 'nl [文件]'],
  tac: ['倒着输出各行', 'tac [文件]'],
  rev: ['每一行左右颠倒', 'rev [文件]'],
  fold: ['长行折短', 'fold [-w 宽度] [-s] [文件]', '-s  在空格处折'],
  fmt: ['重新排段落', 'fmt [-w 宽度] [文件]'],
  expand: ['制表符换成空格', 'expand [-t 宽度] [文件]'],
  column: ['排成对齐的几列', 'column [-t] [-s 分隔符] [文件]', '-t  按已有的列对齐'],
  strings: ['找出二进制文件里的文字', 'strings [-n 长度] 文件'],
  od: ['按数值查看文件', 'od [选项] [文件]', '-c  按字符，-x 十六进制', '-A d  偏移量用十进制'],
  hexdump: ['十六进制查看文件', 'hexdump [-C] [文件]', '-C  右边带上字符'],
  gzip: ['压缩', 'gzip [选项] 文件...', '-d  解压，和 gunzip 一样', '-k  留着原来的', '-c  写到标准输出', '-1 到 -9  越大越慢越小'],
  bzip2: ['压缩', 'bzip2 [-dkc] 文件...', '-d  解压'],
  xz: ['压缩，更小也更慢', 'xz [-dkc] 文件...', '-d  解压'],
  zip: ['打成 zip 包', 'zip [-r] 包名 文件...', '-r  连同目录'],
  unzip: ['解开 zip 包', 'unzip [选项] 包名', '-l  只看里面有什么', '-d 目录  解到别处'],
  cksum: ['CRC 校验', 'cksum [文件]...'],
  factor: ['分解质因数', 'factor 数字...'],
  expr: ['算一个表达式', 'expr 3 + 4', '乘号要写成 \\*', '算整数用 $(( )) 更方便'],
  bc: ['计算器', 'bc [-l]', "例如 echo 'scale=4; 22/7' | bc", '-l  带上三角函数和对数'],
  whereis: ['程序和手册在哪里', 'whereis 名字...'],
  whatis: ['一句话说明', 'whatis 命令...'],
  apropos: ['按说明里的词找命令', 'apropos 词'],

  watch: ['隔一会儿执行一次', 'watch [-n 秒] 命令', '按 Ctrl+C 停'],
  pgrep: ['按名字找进程号', 'pgrep [-u 用户] [-a] 名字'],
  kill: ['给进程发信号', 'kill [-信号] 进程号或 %作业号', '缺省是 TERM，请它自己退出', '-9  直接清掉，来不及收拾', '-l  所有信号'],
  pkill: ['按名字给进程发信号', 'pkill [-信号] 名字'],
  jobs: ['后台的作业', 'jobs [-l]', '命令末尾写 & 就放到后台', 'fg %1  拿回前台', 'wait  等它们都做完'],
  nohup: ['退出登录也不停', 'nohup 命令 &', '输出写进 nohup.out'],
  timeout: ['到时间就停掉', 'timeout 秒数 命令'],
  nice: ['让别人先跑', 'nice [-n 数值] 命令'],
  time: ['执行一条命令，看用了多久', 'time 命令', 'real 是钟表上的，user 和 sys 是处理器上的'],
  crontab: ['定时执行', 'crontab -e|-l|-r', '-e  编辑，-l 看，-r 全部删掉', '五列依次是分、时、日、月、星期', '30 7 * * 1  每周一 07:30'],
  who: ['谁登录着', 'who'],
  w: ['谁登录着，在干什么', 'w'],
  last: ['最近的登录', 'last [用户]'],
  groups: ['在哪些组里', 'groups [用户]'],
  passwd: ['改密码', 'passwd', '这台机器用统一认证登录，没有单独的密码'],
  lscpu: ['处理器的情况', 'lscpu'],
  lsblk: ['有哪些磁盘和分区', 'lsblk'],
  lsof: ['哪些文件开着', 'lsof [文件]'],
  mount: ['挂载着哪些文件系统', 'mount'],
  dmesg: ['内核日志', 'dmesg', '普通用户看不了'],
  systemctl: ['管理服务', 'systemctl status 服务名'],
  journalctl: ['系统日志', 'journalctl [-u 服务名]'],
  vmstat: ['内存和处理器的瞬时情况', 'vmstat [间隔 [次数]]'],
  nproc: ['有几个处理器', 'nproc'],
  apt: ['装软件', 'apt list|search|show 名字', '装和卸要管理员'],
  dpkg: ['看装了哪些软件包', 'dpkg -l', '-S 文件  是哪个包带来的'],
  getent: ['查用户、组和主机', 'getent passwd|group|hosts [名字]'],
  lsb_release: ['系统是哪一版', 'lsb_release -a'],

  read: ['读一行，放进变量', 'read [选项] 变量...', "-p '提示'  先打一句话", '-r  反斜杠不特殊', '-s  不显示敲的字', '-a 名  读成数组'],
  set: ['shell 的开关', 'set [-e] [-u] [-x] [-o pipefail]', '-e  有一条失败就停', '-u  用到没定义的变量就报错', '-x  执行前先打出来', '脚本第一行写 set -euo pipefail 很省心'],
  trap: ['收到信号时做什么', "trap '命令' 信号...", "trap 'rm -f \"$tmp\"' EXIT  脚本退出时收拾干净"],
  ulimit: ['资源上限', 'ulimit -a', '-c  崩溃时留多大的 core，-n 能开几个文件'],
  source: ['在当前 shell 里执行文件', 'source 文件，或 . 文件', '改完 ~/.bashrc 用它重新读一遍'],
  pushd: ['换目录，并记住现在这个', 'pushd 目录', 'popd  回去，dirs 看记了哪些'],
  exit: ['离开 shell', 'exit [退出码]', 'Ctrl+D 也一样'],
  exec: ['换成另一个程序', 'exec 命令', 'exec > 文件  之后的输出都写进去'],
  let: ['算术', "let 'a = 1 + 2'", '$(( ))  也行，更常见'],
  getopts: ['解析选项', 'getopts 选项 变量', '用在 while 里，每次拿一个'],
  mapfile: ['把各行读成数组', 'mapfile -t 数组 < 文件'],
}
const ALIAS: Record<string, string> = {
  more: 'less', '[': 'test', cc: 'gcc', gawk: 'awk', mawk: 'awk', egrep: 'grep', fgrep: 'grep', netcat: 'nc', tracepath: 'traceroute', sh: 'bash', dir: 'ls', unalias: 'alias', printenv: 'env', ping6: 'ping', vi: 'vim', view: 'vim', editor: 'nano', pico: 'nano', pip3: 'pip', python: 'python3',
  gunzip: 'gzip', zcat: 'gzip', bunzip2: 'bzip2', bzcat: 'bzip2', unxz: 'xz', xzcat: 'xz', hd: 'hexdump', sha1sum: 'sha256sum', sha384sum: 'sha256sum', sha512sum: 'sha256sum', ncal: 'cal', pidof: 'pgrep', killall: 'pkill', fg: 'jobs', bg: 'jobs', disown: 'jobs', wait: 'jobs', renice: 'nice', '.': 'source', popd: 'pushd', dirs: 'pushd', logout: 'exit', readarray: 'mapfile', 'apt-get': 'apt', 'apt-cache': 'apt', service: 'systemctl', umount: 'mount', arch: 'uname', users: 'who', logname: 'whoami', local: 'export', slogin: 'ssh', reset: 'clear', halt: 'reboot', shopt: 'set', unset: 'export',
}

/** --version 的头一行：现在的机器，2010 年的机器 */
const VERSIONS: Record<string, [string, string]> = {
  grep: ['grep (GNU grep) 3.8', 'GNU grep 2.6.3'], sed: ['sed (GNU sed) 4.9', 'GNU sed version 4.2.1'], awk: ['GNU Awk 5.2.1, API 3.2', 'GNU Awk 3.1.7'], tar: ['tar (GNU tar) 1.34', 'tar (GNU tar) 1.23'], gzip: ['gzip 1.12', 'gzip 1.3.12'], xz: ['xz (XZ Utils) 5.4.1', 'xz (XZ Utils) 5.0.0'],
  diff: ['diff (GNU diffutils) 3.8', 'diff (GNU diffutils) 3.0'], cmp: ['cmp (GNU diffutils) 3.8', 'cmp (GNU diffutils) 3.0'], find: ['find (GNU findutils) 4.9.0', 'find (GNU findutils) 4.4.2'], xargs: ['xargs (GNU findutils) 4.9.0', 'xargs (GNU findutils) 4.4.2'], less: ['less 590 (GNU regular expressions)', 'less 436'],
  bc: ['bc 1.07.1', 'bc 1.06.95'], nano: [' GNU nano, version 7.2', ' GNU nano version 2.2.4'], man: ['man 2.11.2', 'man 2.5.7'], nmap: ['Nmap version 7.93 ( https://nmap.org )', ''], top: ['top from procps-ng 4.0.2', 'top: procps version 3.2.8'], ps: ['ps from procps-ng 4.0.2', 'procps version 3.2.8'], free: ['free from procps-ng 4.0.2', 'procps version 3.2.8'], wget: ['GNU Wget 1.21.3 built on linux-gnu.', 'GNU Wget 1.12 built on linux-gnu.'], tree: ['tree v2.1.0', 'tree v1.5.3'],
}
const CORE = /^(ls|dir|cat|head|tail|wc|sort|uniq|cut|tr|tee|echo|touch|mkdir|rmdir|rm|mv|cp|ln|chmod|chown|stat|du|df|date|id|whoami|uname|seq|sleep|yes|basename|dirname|readlink|realpath|nl|tac|od|expr|split|truncate|mktemp|factor|comm|join|fold|fmt|expand|paste|shuf|base64|md5sum|sha\d+sum|cksum|dd|sync|install|nproc|env|printenv|who|users|groups|timeout|nice|nohup|stty|tty)$/
export function versionOf(name: string, old: boolean): string | null {
  const v = VERSIONS[ALIAS[name] ?? name] ?? (CORE.test(name) ? [`${name} (GNU coreutils) 9.1`, `${name} (GNU coreutils) 8.5`] : null)
  return v && v[Number(old)]
}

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
  async man(c) {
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
    const text = c.tty ? page.replace(/^(名称|用法|说明)$/gm, '\x1b[1m$1\x1b[0m') : page
    return void (await pager(c, text + '\n', { name: `${n}(1) 手册，按 h 看帮助，按 q 离开` }))
  },
})
