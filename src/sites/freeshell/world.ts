import type { Push } from '@/kernel/git/hosted'
import { of } from '@/world/ledger'
import { addr } from '@/world/mail'
import { ME } from '@/world/me'
import type { Part } from '@/world/parts'
import { office, stamp } from '@/world/time'

/*
 * 终端和 CourseGit 网站之间的约定
 *
 * 终端里 git push 成功，记一笔 git.push（内容见 kernel/git/hosted.ts 的 Push）：
 *   repo     'xz_lu/lab1'
 *   ref      'refs/heads/main' 或 'refs/tags/v1'
 *   to       推完后这个引用指向的提交，空串是删掉这个引用
 *   commits  对面还没有的提交，格式就是 kernel/git/types.ts 的 Commit（tree 是全量快照）
 *   blobs    对面还没有的文件内容，按哈希存
 *   tag      推附注标签时带上标签对象
 * 一次推送的文件内容合计不超过 hosted.ts 的 PUSH_MAX 个字符，超了终端里就报错，不会记账。
 *
 * 新建和派生仓库由网站记 git.repo：{ path: string; desc: string; from?: string }，请在 sites/git/world.ts 里声明。
 *
 * 两边都不要自己推导“现在有哪些仓库”，用同一个函数：
 *   const repos = hosted(await loadRepos(), w.acts)      // hosted 在 @/kernel/git/hosted，loadRepos 在 @/kernel/git
 *   const repo = findRepo(repos, 'xz_lu/lab1')
 * 返回的仍是 Repo，原来的 log、blame、diffTrees、lastTouched 都能直接用。要留意：
 *   - 刚新建、还没推过的仓库 branches 是空的，resolveRef(repo, repo.head) 得到 null，页面要写怎么推第一次
 *   - 推到自己名下一个不存在的仓库（xz_lu/新名字）会自动建好，这时只有 git.push，没有 git.repo，desc 是空串
 *   - 别人的仓库推不进去，要先派生
 *
 * 网页上直接编辑、新建、删除文件，也记 git.push。提交用 makeCommit 做：
 *   const { commit, pack } = makeCommit(repo, repo.branches[ref] ?? null, { author, date, message }, { 'README.md': '…' })
 *   act('git.push', { repo: repo.path, ref: 'refs/heads/' + ref, to: commit.hash, ...pack })
 * 这样终端里 git fetch、git pull 就能拿到。date 写成带时区的 ISO，如 2026-09-21T10:02:00+08:00。
 */
declare module '@/world/ledger' {
  interface ActMap {
    'git.push': Push
    /** 从 Freeshell 扫了别的机器 */
    'shell.scan': { target: string }
  }
}

const SHIYU = addr('宋时雨', 'shiyu@mail.nwst.edu.cn')
export default {
  mails: (w) =>
    of(w, 'shell.scan').map((a) => ({
      id: 'shell.scan.' + a.id,
      at: office(a.at, 26),
      from: SHIYU,
      to: ME.mail,
      subject: '别从 Freeshell 扫别的机器',
      body: `${stamp(a.at).slice(11)} 前后，你的账号从 Freeshell 扫了 ${a.target}。网信中心的告警是按机器算的，在他们那边看，就是协会在扫。登录提示第二条说的就是这个。\n\n想练手，扫 127.0.0.1，随便扫。${/^10\.4\./.test(a.target) ? '10.4 段尤其不要碰，那是别人的地方。' : ''}\n\n我先回了他们一封，没有别的事。\n\n宋时雨`,
    })),
} satisfies Part
