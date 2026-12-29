import { LAB } from '@/kernel/facts'
import type { Io } from '@/kernel/term'
import { session } from './host'

/** Freeshell 的 ssh 命令调用它。返回退出码。 */
export async function sshTo(io: Io, user: string, host: string, port: number): Promise<number> {
  if (host !== LAB.host) {
    await io.sleep(1800)
    io.print(`ssh: connect to host ${host} port ${port}: ${/^10\./.test(host) ? 'Connection timed out' : 'Connection refused'}`)
    return 255
  }
  if (port !== LAB.port) {
    io.print(`ssh: connect to host ${host} port ${port}: Connection refused`)
    return 255
  }
  void user
  await session()(io)
  io.print(`Connection to ${host} closed.`)
  return 0
}
