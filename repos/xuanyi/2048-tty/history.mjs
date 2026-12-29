import { back } from '../../old.mjs'
import { TANKX, XUANYI } from '../../students.mjs'

const old = back(import.meta.url)

export default (r) => {
  r.desc('终端 2048，一个 C 文件')

  r.commit(XUANYI, '2025-12-07 02:16:33', '高数写不下去的时候写的', {
    '2048.c': old('2048.c', ['n = 0, moved = 0, merged = 0;', 'n = 0, moved = 0;'], ['if (n && !merged && *a', 'if (n && *a'], ['            merged = 1;\n', ''], ['            merged = 0;\n', '']),
    'README.md': '# 2048-tty\n\n```\ngcc -o 2048 2048.c\n./2048\n```\n\n`w` `a` `s` `d` 加回车，`q` 退出。\n',
    '.gitignore': '2048\n',
  })
  r.branch('merge-twice')
  r.commit(TANKX, '2026-09-12 20:31:15', '2 2 4 往左推应该是 4 4，不是 8', {
    '2048.c': true,
    'README.md': [['`q` 退出。\n', '`q` 退出。\n\n一次移动里，刚合出来的数不会再合一次：`2 2 4` 往左是 `4 4`。\n']],
  })
  r.on('main')
  r.merge(XUANYI, '2026-09-13 00:48:02', 'Merge pull request #2 from tankx/merge-twice\n\n2 2 4 往左推应该是 4 4，不是 8', 'merge-twice')
}
