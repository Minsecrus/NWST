/** 环境模块。cmds 是加载之后才有的命令 */
export interface Module {
  name: string
  /** 第一个是缺省版本 */
  versions: string[]
  what: string
  cmds: string[]
  /** 怎么用，一两句 */
  use: string
}
export const MODULES: Module[] = [
  { name: 'python', versions: ['3.12', '3.10'], what: 'Python 解释器，只带标准库', cmds: ['python'], use: '不加载也有系统自带的 python3，版本是 3.9。' },
  { name: 'gcc', versions: ['13.2', '11.4', '9.5'], what: 'GNU 编译器', cmds: [], use: '系统自带的就是 11.4，不加载也能用。程序在哪里跑，就在哪里编译。' },
  { name: 'openmpi', versions: ['5.0.3', '4.1.6'], what: 'MPI 库', cmds: ['mpicc', 'mpirun'], use: '用 mpicc 编译，作业里用 srun 启动，不要用 mpirun -np。' },
  { name: 'cuda', versions: ['12.4', '11.8'], what: 'NVIDIA 工具链', cmds: ['nvcc'], use: '只在 gpu-a100 和 debug 上用得到。' },
  { name: 'dl-examples', versions: ['2026.09'], what: '编好的深度学习示例', cmds: ['mnist_train'], use: 'mnist_train --epochs 5 --lr 0.05 --batch 128，用来确认卡能用，也可以拿它看学习率的影响。' },
  { name: 'gromacs', versions: ['2024.3'], what: '分子动力学', cmds: ['gmx'], use: '要自己准备 .tpr。GPU 版在 gpu-a100 上自动启用。' },
  { name: 'lammps', versions: ['2024.08'], what: '分子动力学', cmds: ['lmp'], use: 'srun lmp -in 输入文件。' },
  { name: 'quantum-espresso', versions: ['7.3'], what: '第一性原理计算', cmds: ['pw.x'], use: 'srun pw.x -in 输入文件。' },
  { name: 'vasp', versions: ['6.4.2'], what: '第一性原理计算', cmds: ['vasp_std', 'vasp_gam'], use: '按课题组授权，课程账号用不了。' },
  { name: 'cmake', versions: ['3.29'], what: '构建工具', cmds: ['cmake'], use: '一般和 gcc 一起加载。' },
  { name: 'julia', versions: ['1.10'], what: 'Julia 解释器', cmds: ['julia'], use: '第一次启动要预编译，慢是正常的。' },
]
export const moduleOf = (spec: string) => {
  const [name, v] = spec.split('/')
  const m = MODULES.find((x) => x.name === name)
  return m && (!v || m.versions.includes(v)) ? { m, full: `${name}/${v ?? m.versions[0]}` } : undefined
}
