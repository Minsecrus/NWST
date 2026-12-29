export type PersonId = 'me' | 'mingche' | 'shennian' | 'qinghe' | 'counselor' | 'office' | 'sys' | (string & {})

export type ChatId = 'group' | 'three' | 'room' | 'square' | 'mingche' | 'shennian' | 'qinghe' | 'counselor' | 'office'

/** 页面快照。工具栏“截屏”会把当前页面登记的内容存成这个。 */
export interface Shot {
  id: string
  title: string
  url: string
  at: number
  lines: string[]
  /** 语义标记，剧情靠它识别截屏内容 */
  tag?: string
  /** 挂到终端 /media/clips/ 下时的文件名 */
  file?: string
  /** 右上角带学号的页面才有 */
  student?: string
}

export type PageShot = Omit<Shot, 'id' | 'url' | 'at'>

export interface Msg {
  id: string
  from: PersonId
  at: number
  text?: string
  shot?: Shot
  /** 图片消息，值为 scenes 注册名 */
  scene?: string
}

export type QueueItem =
  | { t: 'msg'; chat: ChatId; msg: Omit<Msg, 'id' | 'at'>; wait: number }
  | { t: 'clock'; to: number }
  | { t: 'cap'; to: number }
  | { t: 'flag'; k: string; v: unknown }
  | { t: 'clue'; id: string }
  | { t: 'net'; to: 'wlan' | 'lab' }
  | { t: 'open'; url: string }
  | { t: 'pause'; ms: number }
  /** 往截屏记录里放一张（队友传来的） */
  | { t: 'shot'; shot: Shot }

export interface Tab {
  id: string
  hist: string[]
  pos: number
  title: string
  rev: number
}
