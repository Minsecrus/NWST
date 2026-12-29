import { game } from '@/kernel/store'

const KINDS = {
  dns: ['找不到这个网站', (h: string) => `${h} 的服务器 IP 地址无法解析。`, 'ERR_NAME_NOT_RESOLVED'],
  timeout: ['无法访问此网站', (h: string) => `${h} 响应时间过长。`, 'ERR_CONNECTION_TIMED_OUT'],
  refused: ['无法访问此网站', (h: string) => `${h} 拒绝了连接请求。`, 'ERR_CONNECTION_REFUSED'],
} as const
export type NetErrorKind = keyof typeof KINDS

export function NetError({ kind, host, onReload = game().reload }: { kind: NetErrorKind; host: string; onReload?(): void }) {
  const [title, text, code] = KINDS[kind]
  return (
    <div className="neterr">
      <h1>{title}</h1>
      <p>{text(host)}</p>
      <code>{code}</code>
      <button onClick={() => onReload()}>重新加载</button>
    </div>
  )
}
