import { lazy, type ComponentType } from 'react'

/** 按需加载代码。网络闪断就再试几次，前后约四秒 */
export async function load<T>(f: () => Promise<T>): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await f()
    } catch (e) {
      if (i === 3) throw e
      await new Promise((r) => setTimeout(r, 300 * 3 ** i))
    }
  }
}
export const lazily = (f: () => Promise<{ default: ComponentType }>) => lazy(() => load(f))

/** 代码没拉下来（断网，或者发了新版、旧文件没了）。这种只有整页刷新才救得回来 */
export const isLoadError = (e: unknown) => /dynamically imported module|importing a module|failed to fetch|preload css/i.test(String(e))
