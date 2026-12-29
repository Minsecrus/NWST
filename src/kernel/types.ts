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
  /** 从“下载内容”发出去的文件 */
  file?: { name: string; text: string }
  /** 引用的那一条 */
  quote?: { from: PersonId; text: string }
  /** 撤回了 */
  gone?: boolean
}
/** 还没发出的消息。at 缺省是此刻；补发跳过去的那段时间里别人说的话时写明时间 */
export type Draft = Omit<Msg, 'id' | 'at'> & { at?: number }

export type QueueItem =
  | { t: 'msg'; chat: ChatId; msg: Draft; wait: number }
  | { t: 'clock'; to: number }
  | { t: 'cap'; to: number }
  | { t: 'flag'; k: string; v: unknown }
  | { t: 'clue'; id: string }
  | { t: 'net'; to: 'wlan' | 'lab' }
  | { t: 'open'; url: string }
  | { t: 'pause'; ms: number }
  /** 往截屏记录里放一张（队友传来的） */
  | { t: 'shot'; shot: Shot }

/** 流水账里的一笔。具体字段见 src/world/ledger.ts */
export interface RawAct {
  id: string
  /** 游戏时钟 */
  at: number
  k: string
  [field: string]: unknown
}

export interface Tab {
  id: string
  hist: string[]
  pos: number
  title: string
  rev: number
  /** 固定在最左边，不会被误关 */
  pin?: boolean
}
