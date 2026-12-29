/** 退课接口。每次都真的发请求，抓包能看到响应头和响应体里的 legacy_course_ref。 */
export interface DropReply {
  code: string
  lesson: string
  legacy_course_ref: string
  ticket?: string
  message: string
}

/** 收到过的回复，工单页直接用，不再闪一下空白 */
export const replies: Record<number, DropReply> = {}

export async function requestDrop(n: number): Promise<DropReply> {
  const res = await fetch(`${import.meta.env.BASE_URL}api/jw/drop/${n}.json`, { cache: 'no-store' })
  if (!res.ok) throw new Error(String(res.status))
  return (replies[n] = await res.json())
}
