export interface Author {
  name: string
  email: string
}
export interface Commit {
  /** 按 Git 对象格式算出的真实 SHA-1 */
  hash: string
  parents: string[]
  author: Author
  /** ISO，含时区 */
  date: string
  message: string
  /** 改写、挑拣过的提交，提交人和时间与作者不同时才有 */
  committer?: Author
  committed?: string
  /** 全量快照：路径 → blob hash */
  tree: Record<string, string>
  /** 有执行权限的路径。没写时按扩展名认，见 object.ts 的 isExec */
  exec?: string[]
}
/** 附注标签自己也是一个对象 */
export interface TagObject {
  hash: string
  target: string
  tagger: Author
  date: string
  message: string
}
export interface Repo {
  /** cy_ops/cs1002a-lab */
  path: string
  desc: string
  head: string
  branches: Record<string, string>
  /** 标签名 → 提交 */
  tags: Record<string, string>
  /** 附注标签另有自己的对象，轻量标签不在这里 */
  annotated?: Record<string, TagObject>
  commits: Record<string, Commit>
  blobs: Record<string, string>
}
/** 推送一次带过去的东西：对面还没有的提交和文件内容 */
export interface Pack {
  commits: Commit[]
  /** blob 哈希 → 内容 */
  blobs: Record<string, string>
}
