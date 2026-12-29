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

/** 服务器会替你跳转的几个写法 */
const ALIAS: Record<string, string> = { 'nwst.edu.cn': 'www.nwst.edu.cn', '108.nwst.edu.cn': 'next.108.nwst.edu.cn' }
export const prettyUrl = (u: string) => {
  const s = u.replace(/^[a-z]+:\/\//i, '').replace(/\/$/, '')
  const host = /^[^/:?#]*/.exec(s)![0]
  const low = host.toLowerCase()
  // www.jw.nwst.edu.cn 这种多打的 www 去掉
  const real = ALIAS[low] ?? (/^www\.[\w-]+(\.[\w-]+)*\.nwst\.edu\.cn$/.test(low) ? low.slice(4) : low)
  return real + s.slice(host.length)
}

/** 浏览器自己的页面，和“课后” */
export const INNER = ['历史记录', '下载内容', '书签', '设置', '课后']
const SEARCH = 'so.nwst.edu.cn/?q='
/** 地址栏里敲的东西：像网址就去那儿，不像就拿去搜。中文输入法打出来的全角标点也认 */
export function typed(input: string) {
  const s = input.trim()
  const half = s.replace(/：/g, ':').replace(/[。．]/g, '.').replace(/／/g, '/').replace(/？/g, '?')
  if (INNER.includes(s.split('/')[0])) return s
  return /^([a-z]+:\/\/)?(localhost|\d{1,3}(\.\d{1,3}){3}|([\w-]+\.)+(cn|com|net|org|edu|io|dev))(:\d+)?([/?#]\S*)?$/i.test(half) ? half : SEARCH + encodeURIComponent(s)
}
