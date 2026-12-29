import { SIYING, WEIYH } from '../../students.mjs'

export default (r) => {
  r.desc('大物实验直线拟合，不用装 Origin')

  r.commit(WEIYH, '2024-03-08 23:27:41', '直线拟合', {
    'fit.py': true, 'data.txt': true,
    'README.md': '# phylab-fit\n\n实验里九成的图都是一条直线。把两列数存成文本，\n\n```\npython3 fit.py data.txt\n```\n\n得到斜率、截距、各自的不确定度和相关系数，已经按有效数字修约过，直接抄进报告。\n\n自带的 `data.txt` 是弹簧那个实验。\n',
  })
  r.commit(SIYING, '2024-03-31 17:15:06', '首位是 1 或 2 都留两位，绪论课讲义第 11 页', { 'fit.py': [['首位是 1 时留两位', '首位是 1 或 2 时留两位'], ['u / 10**e < 2:', 'u / 10**e < 3:']] })
  r.commit(WEIYH, '2024-10-20 21:52:33', '加逐差法，老师点名要的', {
    'fit.py': [['def tidy(v, u):', 'def steps(y):\n    """逐差法：后一半减前一半，每个数据都用上一次。间隔要相等，个数要是偶数"""\n    h = len(y) // 2\n    return sum(y[i + h] - y[i] for i in range(h)) / h / h\n\n\ndef tidy(v, u):'], ['    print(f"r = {r:.5f}")', '    print(f"r = {r:.5f}")\n    x, y = read(sys.argv[1])\n    if len(y) % 2 == 0:\n        print(f"逐差法 每步 {steps(y):.4g}")']],
    'README.md': [['实验里九成的图', '逐差法的结果也会一起打出来，和斜率乘间隔对一下，差得多就是抄错数了。\n\n实验里九成的图']],
  })
}
