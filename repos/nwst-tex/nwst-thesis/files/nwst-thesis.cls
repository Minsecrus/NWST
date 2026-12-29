\NeedsTeXFormat{LaTeX2e}
\ProvidesClass{nwst-thesis}[2019/04/02 v0.1 南梧科学技术大学本科毕业论文]
\LoadClass[a4paper,zihao=-4,openany]{ctexbook}

% 学校规定：上下 2.54 厘米，左 3.17 厘米（装订），右 2.54 厘米
\RequirePackage[top=2.54cm,bottom=2.54cm,left=3.17cm,right=2.54cm]{geometry}
\RequirePackage{fancyhdr,graphicx,amsmath,booktabs}
\RequirePackage[hidelinks]{hyperref}

\newcommand{\major}[1]{\def\nwst@major{#1}}
\newcommand{\studentid}[1]{\def\nwst@id{#1}}
\newcommand{\advisor}[1]{\def\nwst@advisor{#1}}
\newcommand{\college}[1]{\def\nwst@college{#1}}

% 章标题三号黑体居中，节标题四号黑体
\ctexset{
  chapter = { format = \zihao{3}\heiti\centering, beforeskip = 0pt, afterskip = 24pt },
  section = { format = \zihao{4}\heiti },
  subsection = { format = \zihao{-4}\heiti },
}
\linespread{1.5}\selectfont

\renewcommand{\maketitle}{%
  \begin{titlepage}\centering
    {\zihao{1}\songti\bfseries 南梧科学技术大学\par}\vspace{1cm}
    {\zihao{-0}\heiti 本科毕业论文\par}\vfill
    {\zihao{2}\heiti\@title\par}\vfill
    \zihao{4}\begin{tabular}{r@{：}l}
      学院 & \nwst@college \\ 专业 & \nwst@major \\
      学号 & \nwst@id \\ 姓名 & \@author \\ 导师 & \nwst@advisor \\
    \end{tabular}\vfill \@date
  \end{titlepage}}

\pagestyle{fancy}\fancyhf{}
\fancyhead[C]{\zihao{5}南梧科学技术大学本科毕业论文}
\fancyfoot[C]{\zihao{5}\thepage}
