// 由 repos/ 下的源定义生成 src/data/repos.json。用法：npm run repos
//
// 每个仓库一个目录 repos/<所有者>/<仓库>/：
//   history.mjs   默认导出 (r) => { ... }，按顺序写提交
//   files/        文件内容。以点开头的文件直接写在 history.mjs 里，免得影响本仓库
//
//   r.desc('一句话说明')
//   r.commit(作者, '2014-11-12 23:41:07', '提交信息', { 路径: 内容 })
//     内容可以是：
//       true                    读 files/ 下同名文件
//       r.from('a/b.2.md')      读 files/ 下另一个文件
//       '文字'                  就是这段文字
//       [['旧', '新'], ...]     在当前版本里替换，每个“旧”必须恰好出现一次
//       null                    删除
//   r.revert(作者, 时间)        撤销当前分支最后一次提交，信息与 git revert 一致
//   r.branch('名字')            从当前位置拉分支并切过去
//   r.on('名字')                切换分支
//   r.merge(作者, 时间, 信息, '分支')   合并进当前分支，并删掉被合并的分支
//   r.tag('名字')  r.tag('名字', 作者, 时间, 信息)   轻量标签 / 附注标签
//
// 作者写成 ['名字', '邮箱']，常用的在 repos/people.mjs。时间一律东八区。
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { join } from 'node:path'
import { buildTrees, commitText, hashObject, tagText } from '../src/kernel/git/object.ts'

const ROOT = fileURLToPath(new URL('../repos', import.meta.url))
const OUT = fileURLToPath(new URL('../src/data/repos.json', import.meta.url))

function build(path, history) {
  const dir = join(ROOT, path)
  const repo = { path, desc: '', head: 'main', branches: {}, tags: {}, annotated: {}, commits: {}, blobs: {} }
  let on = 'main'
  const tip = () => repo.commits[repo.branches[on]]
  const fail = (m) => {
    throw new Error(`${path}: ${m}`)
  }
  const iso = (at) => at.replace(' ', 'T') + '+08:00'
  const author = ([name, email]) => ({ name, email })
  const read = (f) => readFileSync(join(dir, 'files', f), 'utf8').replace(/\r\n/g, '\n')
  const blob = (text) => {
    const h = hashObject('blob', text)
    repo.blobs[h] = text
    return h
  }
  const put = (who, at, message, parents, tree) => {
    const c = { parents, author: author(who), date: iso(at), message, tree: Object.fromEntries(Object.entries(tree).sort(([a], [b]) => (a < b ? -1 : 1))) }
    for (const p of parents) if (Date.parse(repo.commits[p].date) >= Date.parse(c.date)) fail(`“${message}”比它的父提交还早`)
    const hash = hashObject('commit', commitText(c, buildTrees(c.tree).root))
    repo.commits[hash] = { hash, ...c }
    repo.branches[on] = hash
  }
  const r = {
    desc: (s) => (repo.desc = s),
    from: (f) => ({ file: f }),
    commit(who, at, message, changes) {
      const tree = { ...tip()?.tree }
      for (const [p, v] of Object.entries(changes)) {
        const old = tree[p]
        if (v === null) {
          if (!old) fail(`“${message}”要删的 ${p} 不存在`)
          delete tree[p]
          continue
        }
        let text
        if (v === true) text = read(p)
        else if (typeof v === 'string') text = v
        else if (Array.isArray(v)) {
          if (!old) fail(`“${message}”要改的 ${p} 不存在`)
          text = repo.blobs[old]
          for (const [a, b] of v) {
            if (text.split(a).length !== 2) fail(`“${message}”在 ${p} 里找到 ${text.split(a).length - 1} 处：${a}`)
            text = text.replace(a, () => b)
          }
        } else text = read(v.file)
        tree[p] = blob(text)
        if (tree[p] === old) fail(`“${message}”没有改动 ${p}`)
      }
      put(who, at, message, tip() ? [tip().hash] : [], tree)
    },
    revert(who, at) {
      const c = tip()
      put(who, at, `Revert "${c.message.split('\n')[0]}"\n\nThis reverts commit ${c.hash}.`, [c.hash], repo.commits[c.parents[0]].tree)
    },
    branch(name) {
      repo.branches[name] = repo.branches[on]
      on = name
    },
    on(name) {
      if (!repo.branches[name]) fail(`没有分支 ${name}`)
      on = name
    },
    merge(who, at, message, name) {
      const ours = tip()
      const theirs = repo.commits[repo.branches[name]]
      let base = theirs
      while (base && !isAncestor(base.hash, ours.hash)) base = repo.commits[base.parents[0]]
      const tree = { ...ours.tree }
      for (const p of new Set([...Object.keys(base.tree), ...Object.keys(theirs.tree)])) {
        if (base.tree[p] === theirs.tree[p]) continue
        if (ours.tree[p] !== base.tree[p]) fail(`合并 ${name} 时 ${p} 冲突`)
        if (theirs.tree[p]) tree[p] = theirs.tree[p]
        else delete tree[p]
      }
      put(who, at, message, [ours.hash, theirs.hash], tree)
      delete repo.branches[name]
    },
    tag(name, who, at, message) {
      const target = tip().hash
      repo.tags[name] = target
      if (!who) return
      const t = { target, tagger: author(who), date: iso(at), message }
      repo.annotated[name] = { hash: hashObject('tag', tagText(name, t)), ...t }
    },
  }
  const isAncestor = (a, b) => a === b || repo.commits[b].parents.some((p) => isAncestor(a, p))
  history(r)
  if (on !== 'main') fail('最后要回到 main')
  return repo
}

const repos = []
for (const owner of readdirSync(ROOT, { withFileTypes: true }).filter((d) => d.isDirectory()))
  for (const name of readdirSync(join(ROOT, owner.name))) {
    const file = join(ROOT, owner.name, name, 'history.mjs')
    if (existsSync(file)) repos.push(build(`${owner.name}/${name}`, (await import(pathToFileURL(file).href)).default))
  }
writeFileSync(OUT, JSON.stringify({ repos }) + '\n')
for (const r of repos) console.log(r.path.padEnd(30), String(Object.keys(r.commits).length).padStart(3), '个提交', Object.keys(r.tags).join(' '))
