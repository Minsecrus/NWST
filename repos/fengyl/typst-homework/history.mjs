import { DINGYT, FENGYL } from '../../students.mjs'

export default (r) => {
  r.desc('Typst 作业模板，数分线代都能用')

  r.commit(FENGYL, '2025-09-21 16:33:12', '第三次作业终于不用手写了', {
    'homework.typ': '#let homework(course: "", no: 1, name: "", id: "", body) = {\n  set document(title: [#course 第 #no 次作业], author: name)\n  set page(paper: "a4", margin: 2.2cm, header: align(right, text(9pt)[#name #id]), numbering: "1")\n  set text(font: ("New Computer Modern", "Source Han Serif SC"), size: 11pt, lang: "zh")\n  set par(justify: true, leading: 0.9em)\n  align(center, text(16pt, weight: "bold")[#course 第 #no 次作业])\n  v(1em)\n  body\n}\n\n#let problem = counter("problem")\n#let solve(title, body) = block(above: 1.6em)[\n  #problem.step()\n  *#context problem.display(). #title*\n\n  #body\n]\n',
    'example.typ': '#import "homework.typ": homework, solve\n#show: homework.with(course: "数学分析 A1", no: 3, name: "姓名", id: "PB25010000")\n\n#solve[证明 $lim_(n -> infinity) root(n, n) = 1$][\n  令 $root(n, n) = 1 + h_n$，$h_n >= 0$。由二项式展开\n  $ n = (1 + h_n)^n >= (n(n - 1)) / 2 h_n^2, $\n  所以 $0 <= h_n <= sqrt(2 \\/ (n - 1))$，夹逼得 $h_n -> 0$。\n]\n',
    'README.md': '# typst-homework\n\n编译一次不到一秒，不用装 6 个 G 的 TeX。\n\n```\ntypst watch example.typ\n```\n\n助教说能打印清楚就收。交之前问一下你的助教，有的课只收手写。\n',
  })
  r.commit(FENGYL, '2025-10-12 21:20:45', '题号从 1 开始，不是 0', { 'homework.typ': [['  #problem.step()\n  *#context problem.display(). #title*', '  #problem.step()\n  *#context problem.display("1"). #title*']] })
  r.commit(FENGYL, '2025-11-09 14:02:31', '证毕的小方块', { 'homework.typ': [['#let problem = counter("problem")', '#let qed = align(right, $square.stroked$)\n\n#let problem = counter("problem")']], 'example.typ': [['夹逼得 $h_n -> 0$。\n]', '夹逼得 $h_n -> 0$。\n  #qed\n]'], ['homework, solve\n', 'homework, qed, solve\n']] })
  r.commit(DINGYT, '2026-09-15 23:18:52', '例子的学号改成 26 级', { 'example.typ': [['PB25010000', 'PB26010000']] })
}
