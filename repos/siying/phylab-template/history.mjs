import { JIAYF, SIYING, WEIYH } from '../../students.mjs'

export default (r) => {
  r.desc('大学物理实验报告的 LaTeX 模板')

  r.commit(SIYING, '2023-10-14 22:06:11', '第一次实验写完了，把模板抽出来', { 'README.md': true, 'info.tex': true, 'report.tex': true, '.gitignore': '*.aux\n*.log\n*.out\n*.pdf\n*.synctex.gz\n' })
  r.commit(SIYING, '2023-10-21 16:40:28', '放一份例子', { 'example/pendulum.tex': true })
  r.commit(SIYING, '2023-11-04 23:19:57', '附录: 没有 raw.jpg 的时候留一页白的，省得忘了贴', {
    'report.tex': [['{\\includegraphics[width=\\textwidth]{raw.jpg}}{}', '{\\includegraphics[width=\\textwidth]{raw.jpg}}{\\newpage\\null}']],
  })
  r.branch('siunitx')
  r.commit(WEIYH, '2024-03-10 20:44:02', '不确定度的写法换成 siunitx 自己的', {
    'example/pendulum.tex': [['\\[ g = (9.80 \\pm 0.03)\\,\\si{m/s^2}. \\]', '\\[ g = \\SI{9.80(3)}{m/s^2}. \\]']],
    'report.tex': [['\\input{info}', '\\sisetup{separate-uncertainty}\n\\input{info}']],
  })
  r.on('main')
  r.merge(SIYING, '2024-03-10 22:30:45', 'Merge pull request #3 from weiyh/siunitx\n\n不确定度的写法换成 siunitx 自己的', 'siunitx')
  r.commit(SIYING, '2024-09-22 11:05:33', 'info.tex: 加实验室房间号，今年开始要写', {
    'info.tex': [['\\newcommand{\\labroom}{}', '\\newcommand{\\labroom}{}   % 例如 2406，封面上会显示']],
    'report.tex': [['\\stuname\\quad\\stuid\\quad\\labdate', '\\stuname\\quad\\stuid\\quad\\labdate\\quad\\labroom']],
  })
  r.commit(JIAYF, '2026-09-19 21:33:08', 'README: xelatex 报 fontset 的错怎么办', {
    'README.md': [['## 改哪里', '自己电脑上报 `CTeX fontset` 找不到，在 `\\documentclass` 的方括号里加 `fontset=fandol`。Linux 上基本都会遇到。\n\n## 改哪里']],
  })
}
