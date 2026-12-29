import { defineConfig } from 'vitest/config'
import type { Plugin } from 'vite'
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
  build: {
    sourcemap: true,
    target: 'es2022',
    // 各站的 world.ts 开局就要，合成一个文件，少十几次请求
    rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'world', test: /[\\/]sites[\\/][^\\/]+[\\/]world\.ts$/ }] } } },
  },
  server: { port: 5178, strictPort: true, watch: { ignored: ['**/src-tauri/**'] }, hmr: { overlay: false } },
  // 各站的那一面是异步加载的，测试开始前先等它们到齐
  test: { setupFiles: ['src/world/setup.ts'], testTimeout: 30000 },
})
