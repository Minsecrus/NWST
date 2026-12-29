import { A, usePageShot, useTitle } from '@/kernel/site'

export function Docs() {
  useTitle('Slurm 入门 - 一〇八')
  usePageShot({
    title: 'Slurm 入门',
    lines: ['sinfo  看分区和空闲节点', 'squeue --me  看自己的作业', 'sbatch job.sh  提交', 'scontrol show job <JOBID>  看作业的完整参数，只有提交者本人能看', 'scancel <JOBID>  撤销'],
  })
  return (
    <div className="hpc-text">
      <h2>登录</h2>
      <p>本科生账号是学号小写，密码与统一身份认证相同。校外先连校园 VPN。</p>
      <pre>ssh pb26xxxxxx@next.108.nwst.edu.cn</pre>
      <p>登录后所在的机器是登录节点，几百个人共用，只用来编辑文件、编译和提交作业。直接在上面跑计算的进程会被清掉。</p>

      <h2>选分区</h2>
      <table>
        <thead>
          <tr><th>分区</th><th>每个节点</th><th>单个作业最长</th></tr>
        </thead>
        <tbody>
          <tr><td>cpu-epyc</td><td>128 核，512 GB 内存</td><td>7 天</td></tr>
          <tr><td>gpu-a100</td><td>64 核，1 TB 内存，8 张 A100</td><td>2 天</td></tr>
          <tr><td>legacy</td><td>32 核，128 GB 内存，CentOS 7</td><td>不限</td></tr>
        </tbody>
      </table>
      <p>legacy 是给只能在旧系统上跑的程序留的，新程序不要往里交。</p>
      <p>sinfo 可以看到各分区此刻的情况：</p>
      <pre>{`$ sinfo -p gpu-a100
PARTITION AVAIL  TIMELIMIT  NODES  STATE NODELIST
gpu-a100     up 2-00:00:00      7    mix gpu-[001-007]
gpu-a100     up 2-00:00:00      1   idle gpu-008`}</pre>
      <p>idle 是整台空着，mix 是用了一部分，alloc 是核用满了，drain 是在检修，不接新作业。</p>

      <h2>写作业脚本</h2>
      <p>作业脚本就是普通的 shell 脚本，开头几行 #SBATCH 写清楚要多少资源。第一次可以拿这个试：</p>
      <pre>{`#!/bin/bash
#SBATCH -J hello          # 作业名
#SBATCH -p cpu-epyc       # 分区
#SBATCH -n 4              # 进程数
#SBATCH -t 00:05:00       # 最长运行时间，到点强制结束
#SBATCH -o %x-%j.out      # 输出文件，%x 是作业名，%j 是作业号

srun hostname`}</pre>
      <p>要用 GPU，把分区换成 gpu-a100，再加两行：</p>
      <pre>{`#SBATCH --gres=gpu:1      # 每个节点几张卡
#SBATCH -c 8              # 每个进程几个核，给数据加载用`}</pre>
      <p>时间填得越接近实际越容易插空排上。一律填满两天的作业，通常排得最久。</p>

      <h2>提交和查看</h2>
      <pre>{`$ sbatch hello.sh
Submitted batch job 186120

$ squeue --me
 JOBID PARTITION  NAME       USER ST  TIME  NODES NODELIST(REASON)
186120  cpu-epyc hello pb26xxxxxx PD  0:00      1 (Priority)`}</pre>
      <p>ST 一列里 R 是在运行，PD 是在排队。排队时最后一列写的是原因：</p>
      <table>
        <tbody>
          <tr><td>(Priority)</td><td>前面还有优先级更高的作业，等着就行。</td></tr>
          <tr><td>(Resources)</td><td>轮到了，但空闲的核或卡还不够。</td></tr>
          <tr><td>(QOSMaxCpuPerUserLimit)</td><td>自己占的核到了上限，等前面的作业结束。</td></tr>
          <tr><td>(PartitionTimeLimit)</td><td>-t 超过了分区允许的最长时间，改小重新交。</td></tr>
        </tbody>
      </table>
      <p>
        squeue 和<A href="/queue">网页队列</A>里能看到所有人的作业，但别人的作业只有这几列。命令行、工作目录这些完整参数，要用提交它的账号执行 scontrol 才能看到：
      </p>
      <pre>scontrol show job 186120</pre>
      <p>输出里 WorkDir 是提交时所在的目录，Command 是实际运行的脚本，StdOut 是输出文件的位置。作业结束几分钟后 scontrol 就查不到了，改用 sacct -j。</p>

      <h2>撤销</h2>
      <pre>{`scancel 186120         # 撤销一个
scancel --me           # 撤销自己的全部作业
scancel --me -t PD     # 只撤销还在排队的`}</pre>

      <h2>作业一启动就没了</h2>
      <p>先看输出文件最后几行。command not found 多半是没有加载环境，在脚本里 srun 之前补上 module load。oom_kill 是内存超了，用 --mem 多要一些。输出文件都没有生成，检查 -o 指向的目录是否存在，Slurm 不会替你建目录。</p>
    </div>
  )
}

export function About() {
  useTitle('关于一〇八')
  usePageShot({
    title: '关于一〇八',
    lines: ['1959 年，建校次年，学校筹建了“一〇八计算教研组”。', '平台沿用了这个名字。'],
  })
  return (
    <div className="hpc-text">
      <p>1958 年建校，第二年学校筹建计算教研组，编号一〇八。组里七个人，没有计算机，只有四台手摇计算机和从北京抄回来的几本油印讲义。</p>
      <p>那时全国能运行的电子计算机屈指可数。1960 年，夏培肃主持设计的 107 机研制成功，这是我国第一台自行设计的通用电子数字计算机，后来装在中国科学技术大学，供教学和计算使用。教研组的人去北京参加过短训，回来以后把程序写在方格纸上，寄过去排队上机，一来一回大约三个星期，改错一个数再等三个星期。</p>
      <p>教研组在院系调整中几度并入别的单位，名字早已不用。2023 年学校为本科生建算力平台，要起一个名字，几位退休教师提到了它。</p>
      <p>现在从提交到出结果，慢的时候也要排几个小时的队。平台对全体本科生开放，不收费，不需要导师签字。</p>
    </div>
  )
}
