export interface Loc {
  host: string
  port: string
  path: string
  query: URLSearchParams
  hash: string
}

export function parseUrl(input: string): Loc {
  const s = input.trim().replace(/^[a-z]+:\/\//i, '')
  const m = /^([^/:?#]*)(?::(\d+))?([^?#]*)(?:\?([^#]*))?(?:#(.*))?$/.exec(s)
  const [, host = '', port = '', path = '', q = '', hash = ''] = m ?? []
  return {
    host: host.toLowerCase(),
    port,
    path: '/' + path.replace(/^\/+/, '').replace(/\/+$/, ''),
    query: new URLSearchParams(q),
    hash: decodeURIComponent(hash),
  }
}

/** 相对链接解析到当前站点 */
export function resolveUrl(base: string, href: string): string {
  if (/^[a-z]+:\/\//i.test(href)) return href.replace(/^[a-z]+:\/\//i, '')
  if (href.startsWith('/') || href.startsWith('?') || href.startsWith('#')) {
    const b = parseUrl(base)
    const origin = b.host + (b.port ? ':' + b.port : '')
    if (href.startsWith('/')) return origin + (href === '/' ? '' : href)
    if (href.startsWith('?')) return origin + (b.path === '/' ? '/' : b.path) + href
    return base.replace(/#.*$/, '') + href
  }
  return href
}

export const prettyUrl = (u: string) => u.replace(/^[a-z]+:\/\//i, '').replace(/\/$/, '')
