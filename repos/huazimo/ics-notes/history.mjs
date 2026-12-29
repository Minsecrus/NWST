import { CHEYA, HUAZM } from '../../students.mjs'

export default (r) => {
  r.desc('ICS 笔记，2026 秋')

  r.commit(HUAZM, '2026-09-11 22:49:30', '第一周', { 'README.md': '# ICS 笔记\n\n2026 年秋，安老师的班。边上课边写，会有错。\n\n- [bits.md](bits.md) 位运算和浮点\n\n作业答案不放，截止以后也不放，问就是自己写。\n', 'bits.md': '# 位运算\n\n- 取最低的 1：`x & -x`\n- 去掉最低的 1：`x & (x - 1)`\n- 是不是 2 的幂：`!(x & (x - 1))`\n- 8 位补码范围 −128 到 127，负的多一个\n- 溢出：两个同号的数加出来变了号。一正一负不会溢出\n' })
  r.commit(HUAZM, '2026-09-17 13:32:04', '作业发下来了，0 不是 2 的幂', { 'bits.md': [['- 是不是 2 的幂：`!(x & (x - 1))`', '- 是不是 2 的幂：`x && !(x & (x - 1))`，0 要单独排除，我就扣在这里']] })
  r.commit(HUAZM, '2026-09-18 23:07:55', '浮点', { 'bits.md': true })
  r.branch('lc3')
  r.commit(CHEYA, '2026-09-20 15:41:22', '预习，抄了一张 LC-3 指令表', { 'lc3.md': true, 'README.md': [['位运算和浮点\n', '位运算和浮点\n- [lc3.md](lc3.md) LC-3 指令表\n']] })
  r.on('main')
  r.merge(HUAZM, '2026-09-20 21:26:40', 'Merge pull request #2 from chean/lc3\n\nLC-3 指令表', 'lc3')
}
