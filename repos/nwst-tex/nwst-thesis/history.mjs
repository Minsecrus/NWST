import { TANY } from '../../people.mjs'
import { GUCHEN, NIEYU, SHENZ, YUANQI } from '../../students.mjs'

export default (r) => {
  r.desc('本科毕业论文 LaTeX 模板')

  r.commit(TANY, '2019-04-02 21:07:15', '自己要用，顺便放上来', {
    'nwst-thesis.cls': true, 'main.tex': true, 'chapters/abstract.tex': true, 'chapters/intro.tex': true, 'README.md': true,
    'refs.bib': '@book{knuth1997,\n  author    = {Donald E. Knuth},\n  title     = {The Art of Computer Programming, Volume 1},\n  publisher = {Addison-Wesley},\n  year      = {1997},\n  edition   = {3},\n}\n',
    '.gitignore': '*.aux\n*.bbl\n*.blg\n*.fdb_latexmk\n*.fls\n*.log\n*.out\n*.pdf\n*.toc\n*.xdv\n',
  })
  r.commit(TANY, '2019-05-19 03:26:48', '参考文献改成国标格式', { 'main.tex': [['\\bibliographystyle{plain}', '\\bibliographystyle{gbt7714-numerical}']] })
  r.commit(TANY, '2019-06-08 17:41:30', '交了。以后谁毕业谁维护', { 'README.md': [['格式要求以教务处当年发的为准。', '维护的人每年换一次，谁在写论文谁来管。\n\n格式要求以教务处当年发的为准。']] })
  r.commit(YUANQI, '2023-03-28 15:22:07', '接手。2023 年起要有原创性声明', {
    'chapters/statement.tex': '\\chapter*{原创性声明}\n本人郑重声明：所呈交的毕业论文，是本人在导师指导下独立进行研究工作所取得的成果。除文中已经注明引用的内容外，本论文不包含任何其他个人或集体已经发表或撰写过的作品。\n\n\\vspace{2em}\\hfill 作者签名：\\underline{\\hspace{8em}}\\quad 日期：\\underline{\\hspace{6em}}\n',
    'main.tex': [['\\maketitle\n', '\\maketitle\n\\include{chapters/statement}\n'], ['2019 年 6 月', '2023 年 6 月']],
  })
  r.commit(YUANQI, '2023-05-06 22:18:53', '英文摘要和中文摘要之间要空一页', {
    'chapters/abstract.tex': [['\\noindent\\textbf{关键词：}关键词一；关键词二\n', '\\noindent\\textbf{关键词：}关键词一；关键词二\n\n\\cleardoublepage\n\\chapter*{ABSTRACT}\n\n\\noindent\\textbf{Keywords: }keyword; keyword\n']],
  })
  r.tag('v2023', YUANQI, '2023-06-01 10:00:26', '2023 届用的版本')
  r.commit(SHENZ, '2025-04-11 20:09:34', '页眉单双页不一样了，单页是章名', {
    'nwst-thesis.cls': [['\\fancyhead[C]{\\zihao{5}南梧科学技术大学本科毕业论文}', '\\fancyhead[CE]{\\zihao{5}南梧科学技术大学本科毕业论文}\n\\fancyhead[CO]{\\zihao{5}\\leftmark}'], ['zihao=-4,openany]', 'zihao=-4,twoside,openany]'], ['[2019/04/02 v0.1 ', '[2025/04/11 v0.3 ']],
    'main.tex': [['2023 年 6 月', '2025 年 6 月']],
  })
  r.branch('font')
  r.commit(GUCHEN, '2025-05-20 13:37:12', 'Linux 上没有宋体黑体，退回 fandol', {
    'nwst-thesis.cls': [['\\LoadClass[a4paper', '% 编译机上没有中易字体时用 fandol，交上去的那份请在 Windows 上编\n\\IfFontExistsTF{SimSun}{}{\\PassOptionsToClass{fontset=fandol}{ctexbook}}\n\\LoadClass[a4paper']],
  })
  r.on('main')
  r.merge(SHENZ, '2025-05-20 19:55:40', 'Merge pull request #7 from guchen/font\n\nLinux 上没有宋体黑体', 'font')
  r.tag('v2025', SHENZ, '2025-06-02 09:12:08', '2025 届用的版本')
  r.commit(NIEYU, '2026-03-30 21:48:59', '接手，换日期。装订线从左 3.17 改成 3 厘米，通知第四条', {
    'nwst-thesis.cls': [['左 3.17 厘米（装订）', '左 3 厘米（装订）'], ['left=3.17cm', 'left=3cm'], ['[2025/04/11 v0.3 ', '[2026/03/30 v0.4 ']],
    'main.tex': [['2025 年 6 月', '2026 年 6 月']],
  })
  r.tag('v2026', NIEYU, '2026-06-05 18:30:41', '2026 届用的版本')
}
