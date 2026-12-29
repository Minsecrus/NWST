export interface Post {
  who: string
  at: string
  text: string
}
export interface Talk {
  id: string
  title: string
  posts: Post[]
}

export interface Homework {
  /** 截止时刻，用来排序和判断是否过期 */
  due: string
  dueText: string
  how: string
  body: string
}

export interface Week {
  title: string
  body: string
  hw: Homework
}

/** 可以在线看，也可以下载 */
export interface Paper {
  name: string
  title: string
  text: string
  /** 哪一周、哪个实验用的 */
  at?: string
}

export interface Lab {
  title: string
  due?: string
  dueText?: string
  how: string
  body: string
  /** 资料里的文件名 */
  files?: string[]
}

export interface Question {
  ask: string
  pts: number
  kind: 'one' | 'many' | 'num'
  opts?: string[]
  /** 'B'、'ACD'，或者一个数 */
  key: string
  /** 数字题允许的相对误差 */
  tol?: number
  unit?: string
  why: string
}
export interface Quiz {
  item: string
  title: string
  questions: Question[]
  /** 开学头两周已经做过的，我当时选的 */
  mine?: string[]
}

export interface Course {
  id: string
  name: string
  teacher: string
  weeks: Week[]
  talks: Talk[]
  quizzes: Quiz[]
  papers: Paper[]
  labs?: Lab[]
}
