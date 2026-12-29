// 只在 GitHub Pages 镜像上注册：那里不能自定义响应头，由这里补上。
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))
self.addEventListener('fetch', (e) => {
  const { pathname } = new URL(e.request.url)
  const extra = pathname.includes('/api/jw/drop/')
    ? ['X-Legacy-Course', '011400']
    : pathname.includes('/api/learn/lab0/')
      ? ['X-D04-Observation-Slot', 'Group-A']
      : null
  if (!extra) return
  e.respondWith(
    fetch(e.request).then((r) => {
      const headers = new Headers(r.headers)
      headers.set(...extra)
      return new Response(r.body, { status: r.status, statusText: r.statusText, headers })
    }),
  )
})
