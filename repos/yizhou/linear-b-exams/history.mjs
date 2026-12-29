import { BAILU, TAOZ, YIZHOU } from '../../students.mjs'

export default (r) => {
  r.desc('线性代数 B 往年卷，2019 到 2023')

  r.commit(YIZHOU, '2022-06-11 19:20:44', '2019 和 2021', { 'README.md': true, '2019.md': true, '2021.md': true })
  r.commit(YIZHOU, '2022-06-12 01:47:03', '2021 的答案，算了一晚上', {
    '2021.ans.md': true,
    'README.md': [['| 2021 | [2021.md](2021.md) | 没有 |', '| 2021 | [2021.md](2021.md) | [有](2021.ans.md) |']],
  })
  r.commit(YIZHOU, '2022-06-22 18:35:19', '今天考的', {
    '2022.md': true,
    'README.md': [['| [有](2021.ans.md) |', '| [有](2021.ans.md) |\n| 2022 | [2022.md](2022.md) | 等我缓两天 |']],
  })
  r.commit(YIZHOU, '2022-07-03 15:08:52', '2022 答案', {
    '2022.ans.md': true,
    'README.md': [['等我缓两天', '[有](2022.ans.md)']],
  })
  r.branch('q5')
  r.commit(TAOZ, '2023-06-08 21:14:30', '2019 第五题行列式不是 0', {
    '2019.md': [['五、行列式等于 0，线性相关。', '五、排成行列式，等于 2，线性无关。']],
  })
  r.on('main')
  r.merge(YIZHOU, '2023-06-08 23:02:17', 'Merge pull request #2 from taozijin/q5\n\n2019 第五题行列式不是 0', 'q5')
  r.commit(YIZHOU, '2023-06-25 20:51:36', '2023，室友友情提供', {
    '2023.md': true,
    'README.md': [['[有](2022.ans.md) |', '[有](2022.ans.md) |\n| 2023 | [2023.md](2023.md) | 暂无 |']],
  })
  r.commit(YIZHOU, '2023-06-26 00:12:09', '2023 答案', {
    '2023.ans.md': true,
    'README.md': [['| 暂无 |', '| [有](2023.ans.md) |']],
  })
  r.commit(BAILU, '2024-06-14 12:26:55', 'README: 考纲从 2024 年春起加了奇异值分解，这几份里没有', {
    'README.md': [['矩阵写成一行一行的方括号', '2024 年起考纲里多了奇异值分解，这几份卷子都没考过，别漏了。\n\n矩阵写成一行一行的方括号']],
  })
}
