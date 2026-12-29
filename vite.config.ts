import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'

// 开发服务器上补出线上 public/_headers 里的线索响应头
const clueHeaders: Plugin = {
  name: 'clue-headers',
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      if (req.url?.includes('/api/jw/drop/')) res.setHeader('X-Legacy-Course', '011400')
      if (req.url?.includes('/api/learn/lab0/')) res.setHeader('X-D04-Observation-Slot', 'Group-A')
      next()
    })
  },
}

export default defineConfig({
  base: './',
  plugins: [react(), clueHeaders],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: { sourcemap: true, target: 'es2022' },
  server: { port: 5178, strictPort: true, watch: { ignored: ['**/src-tauri/**'] } },
})
