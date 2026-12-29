import { CHEYA, DINGYT, JIANGH, MENGF } from '../../students.mjs'

export default (r) => {
  r.desc('今天吃什么')

  r.commit(JIANGH, '2025-10-14 11:51:20', '四个人站在食堂门口二十分钟以后', {
    'chi.sh': true,
    'canteen.txt': true,
    'README.md': '# 今天吃什么\n\n```\n./chi.sh          随便来一个\n./chi.sh 西区     只在西区挑\n```\n\n抽到什么就吃什么，不许重抽。\n\n要加菜，在 `canteen.txt` 里加一行，提个合并请求。格式是 `地点 菜 价钱`，自己吃过才能加。\n',
  })
  r.commit(JIANGH, '2025-10-14 12:46:08', '黄焖鸡涨价了', { 'canteen.txt': [['西区 黄焖鸡 17', '西区 黄焖鸡 18']] })
  r.branch('mengfan')
  r.commit(MENGF, '2025-11-02 18:20:47', '中区加两个', { 'canteen.txt': [['中区 皮蛋瘦肉粥 5\n', '中区 皮蛋瘦肉粥 5\n中区 干炒牛河 14\n中区 小龙虾拌面 18\n']] })
  r.on('main')
  r.merge(JIANGH, '2025-11-02 19:02:33', 'Merge pull request #1 from mengfan/mengfan\n\n中区加两个', 'mengfan')
  r.commit(JIANGH, '2026-03-05 17:39:12', '兰州拉面的窗口没了，纪念一下', { 'canteen.txt': [['西区 兰州拉面 12\n', '# 西区 兰州拉面 12    2026 年春天起换成牛肉面了\n西区 牛肉面 13\n']] })
  r.branch('pasta')
  r.commit(DINGYT, '2026-09-13 13:15:29', '西区加意面', { 'canteen.txt': [['西区 煲仔饭 16\n', '西区 煲仔饭 16\n西区 番茄肉酱意面 13\n']] })
  r.on('main')
  r.merge(JIANGH, '2026-09-13 17:44:50', 'Merge pull request #4 from dingyt/pasta\n\n西区加意面', 'pasta')
  r.commit(CHEYA, '2026-09-18 12:30:56', '灌饼 6 块是光的，加里脊 9 块，写清楚', { 'canteen.txt': [['西区 鸡蛋灌饼 6\n', '西区 鸡蛋灌饼加里脊 9\n']] })
}
