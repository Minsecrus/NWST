export interface Post {
  who: string
  at: string
  text: string
}

export interface Homework {
  /** 截止时刻，用来排序和判断是否过期 */
  due: string
  dueText: string
  how: string
  body: string
  score?: string
  /** 助教批语 */
  remark?: string
}

export interface Week {
  title: string
  body: string
  hw: Homework
}

export interface Course {
  id: string
  name: string
  teacher: string
  weeks: Week[]
  notices: { at: string; text: string }[]
  talks: { title: string; posts: Post[] }[]
}
