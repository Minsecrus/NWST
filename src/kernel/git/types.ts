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
  /** 全量快照：路径 → blob hash */
  tree: Record<string, string>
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
