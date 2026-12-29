import { LUOQI } from '../../students.mjs'

export default (r) => {
  r.desc('高中 OI 笔记和板子')

  r.commit(LUOQI, '2024-08-24 23:11:06', '从 U 盘里搬上来', { 'segtree.cpp': true, 'dijkstra.cpp': true, 'dp.md': true, 'README.md': '# OI 笔记\n\n高中三年的。\n' })
  r.commit(LUOQI, '2024-08-24 23:38:51', '错过的地方。这个是从纸质本子上敲的，手酸', { 'mistakes.md': true, 'README.md': true })
  r.commit(LUOQI, '2025-03-12 13:04:22', '有人问模意义下的除法', {
    'number.md': '# 数论\n\n## 模意义下除以 b\n\np 是质数，除以 b 等于乘 b 的 p − 2 次方。\n\n```\nll power(ll a, ll n, ll p) {\n    ll r = 1;\n    for (a %= p; n; n >>= 1, a = a * a % p)\n        if (n & 1) r = r * a % p;\n    return r;\n}\n```\n\np 不是质数的时候不能这么干，要用扩展欧几里得，而且 b 和 p 互质才有逆元。\n',
    'README.md': [['- [mistakes.md](mistakes.md) 错过的地方\n', '- [number.md](number.md) 数论，刚开了个头\n- [mistakes.md](mistakes.md) 错过的地方\n']],
  })
}
