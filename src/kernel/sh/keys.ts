// 密钥、known_hosts。连到哪里去由各台机器自己的 ssh 决定，这里只管本机上的文件。
import { sha256 } from './digest'
import type { Ctx } from './shell'
import { Interrupt } from './tty'
import { CmdError, defs, getopt } from './util'

const bytes = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0))
const text = (b: Uint8Array) => String.fromCharCode(...b)
const field = (s: string) => String.fromCharCode(0, 0, s.length >> 8, s.length & 255) + s
const blob = (type: string, body: string) => btoa(field(type) + (type === 'ssh-rsa' ? field('\x01\0\x01') + field('\0' + body) : field(body)))
/** 公钥的指纹 */
export const finger = (key: string) => 'SHA256:' + btoa(text(sha256(bytes(atob(key))))).replace(/=+$/, '')
/** 每台机器的主机公钥是固定的 */
export const hostKey = (host: string) => blob('ssh-ed25519', text(sha256(bytes('sshd ' + host))))

/** 指纹画成的图 */
function art(key: string, label: string, algo: string) {
  const grid = Array.from({ length: 9 }, () => Array<number>(17).fill(0))
  let [x, y] = [8, 4]
  for (const b of sha256(bytes(atob(key))))
    for (let i = 0; i < 8; i += 2) {
      const d = (b >> i) & 3
      x = Math.max(0, Math.min(16, x + (d & 1 ? 1 : -1)))
      y = Math.max(0, Math.min(8, y + (d & 2 ? 1 : -1)))
      grid[y][x]++
    }
  const rows = grid.map((r, j) => '|' + r.map((n, i) => (i === 8 && j === 4 ? 'S' : i === x && j === y ? 'E' : ' .o+=*BOX@%&#/^'[Math.min(n, 14)])).join('') + '|')
  const cap = (s: string) => `+${'-'.repeat(Math.floor((17 - s.length) / 2))}${s}${'-'.repeat(Math.ceil((17 - s.length) / 2))}+`
  return [cap(`[${label}]`), ...rows, cap(`[${algo}]`)].join('\n')
}

const NAMES = ['id_rsa', 'id_ecdsa', 'id_ed25519']
/** 本机上能用的密钥对。私钥别人也能读的不算，warn 里带上那段警告 */
export function pairs(c: Ctx, only?: string): { keys: { path: string; pub: string }[]; warn: string } {
  const { vfs, opts: { home } } = c.sh
  const keys: { path: string; pub: string }[] = []
  let warn = ''
  for (const path of only ? [c.sh.path(only)] : NAMES.map((n) => `${home}/.ssh/${n}`)) {
    const st = vfs.stat(path)
    if (st?.type !== 'file') continue
    if (st.mode & 0o077) {
      warn += `@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@\n@         WARNING: UNPROTECTED PRIVATE KEY FILE!          @\n@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@\nPermissions 0${(st.mode & 0o777).toString(8)} for '${path}' are too open.\nIt is required that your private key files are NOT accessible by others.\nThis private key will be ignored.\nLoad key "${path}": bad permissions\n`
      continue
    }
    const pub = publicOf(vfs.read(path))
    if (pub) keys.push({ path, pub })
  }
  return { keys, warn }
}
/** 从私钥文件里取出公钥那一段 */
function publicOf(priv: string): string | null {
  const m = /-----BEGIN OPENSSH PRIVATE KEY-----\n([\s\S]+?)\n-----END/.exec(priv)
  if (!m) return null
  try {
    const raw = atob(m[1].replace(/\s/g, ''))
    const at = raw.indexOf('\0\0\0\x01') + 4
    const n = (raw.charCodeAt(at + 2) << 8) | raw.charCodeAt(at + 3)
    return btoa(raw.slice(at + 4, at + 4 + n))
  } catch {
    return null
  }
}
/** authorized_keys 或网站上登记的公钥里有没有这一把 */
export const holds = (list: string[], pub: string) => list.some((l) => l.trim().split(/\s+/).includes(pub))

/** 头一回连一台机器要确认指纹。返回要不要接着连 */
export async function trust(c: Ctx, host: string, ip: string, port = 22): Promise<boolean> {
  const { vfs, opts: { home } } = c.sh
  const file = `${home}/.ssh/known_hosts`
  const name = port === 22 ? host : `[${host}]:${port}`
  const key = hostKey(ip)
  const lines = vfs.stat(file) ? vfs.read(file).split('\n') : []
  const old = lines.find((l) => l.split(' ')[0].split(',').includes(name))
  if (old) {
    if (old.split(' ')[2] === key) return true
    c.err(`@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@\n@    WARNING: REMOTE HOST IDENTIFICATION HAS CHANGED!     @\n@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@\nThe fingerprint for the ED25519 key sent by the remote host is\n${finger(key)}.\nOffending ED25519 key in ${file}:${lines.indexOf(old) + 1}\nHost key for ${host} has changed and you have requested strict checking.\nHost key verification failed.`)
    return false
  }
  // 没人能回答的时候照直连上，和 StrictHostKeyChecking=accept-new 一样
  if (c.term) {
    c.err(`The authenticity of host '${host} (${ip})' can't be established.\nED25519 key fingerprint is ${finger(key)}.\nThis key is not known by any other names.`)
    let q = 'Are you sure you want to continue connecting (yes/no/[fingerprint])? '
    for (;;) {
      const a = (await c.term.line(q))?.trim()
      if (a === undefined || /^no?$/i.test(a)) return c.err('Host key verification failed.'), false
      if (/^yes$/i.test(a) || a === finger(key)) break
      q = "Please type 'yes', 'no' or the fingerprint: "
    }
  }
  vfs.mkdir(`${home}/.ssh`, true)
  vfs.chmod(`${home}/.ssh`, 0o700)
  vfs.write(file, `${name} ssh-ed25519 ${key}\n`, { append: true, mode: 0o600 })
  c.err(`Warning: Permanently added '${name}' (ED25519) to the list of known hosts.`)
  return true
}

const ALGO: Record<string, [type: string, name: string, size: string, bytes: number]> = { ed25519: ['ssh-ed25519', 'ED25519', '256', 32], rsa: ['ssh-rsa', 'RSA', '3072', 384], ecdsa: ['ecdsa-sha2-nistp256', 'ECDSA', '256', 65] }

async function keygen(c: Ctx) {
  const { o } = getopt(c, 't:b:C:f:N:P:R:F:E:lypqvA', {}, 1)
  const { vfs, opts } = c.sh
  const known = `${opts.home}/.ssh/known_hosts`
  const load = (p: string) => {
    const at = c.sh.path(p)
    if (vfs.stat(at)?.type !== 'file') throw new CmdError(`${p}: No such file or directory`, 255)
    return vfs.read(at)
  }
  if (o.R || o.F) {
    const all = vfs.stat(known) ? vfs.read(known).split('\n') : []
    const hit = all.findIndex((l) => l.split(' ')[0].split(',').includes(o.R ?? o.F))
    if (o.F) return hit < 0 ? 1 : c.out(`# Host ${o.F} found: line ${hit + 1}\n${all[hit]}`)
    if (hit < 0) return c.err(`Host ${o.R} not found in ${known}`)
    vfs.write(known + '.old', all.join('\n'))
    vfs.write(known, all.filter((_, i) => i !== hit).join('\n'))
    return c.out(`# Host ${o.R} found: line ${hit + 1}\n${known} updated.\nOriginal contents retained as ${known}.old`)
  }
  const def = `${opts.home}/.ssh/${o.l || o.y ? (NAMES.findLast((n) => vfs.stat(`${opts.home}/.ssh/${n}`)) ?? 'id_ed25519') : `id_${o.t ?? 'ed25519'}`}`
  if (o.l) {
    const file = o.f ?? def
    const body = load(vfs.stat(c.sh.path(file + '.pub')) ? file + '.pub' : file)
    const rows = body.split('\n').map((l) => /(?:^|\s)(ssh-ed25519|ssh-rsa|ecdsa-sha2-nistp256) (\S+)\s*(.*)$/.exec(l)).filter((m) => m !== null)
    if (!rows.length) throw new CmdError(`${file} is not a public key file.`, 255)
    for (const [, type, key, note] of rows) {
      const a = Object.values(ALGO).find((x) => x[0] === type)!
      c.out(`${a[2]} ${finger(key)} ${note || 'no comment'} (${a[1]})`)
      if (o.v) c.out(art(key, `${a[1]} ${a[2]}`, 'SHA256'))
    }
    return
  }
  if (o.y) {
    const pub = publicOf(load(o.f ?? def))
    if (!pub) throw new CmdError(`Load key "${o.f ?? def}": error in libcrypto`, 255)
    return c.out(`${atob(pub).slice(4, 4 + atob(pub).charCodeAt(3))} ${pub}`)
  }
  const algo = ALGO[o.t ?? 'ed25519']
  if (o.t === 'dsa') throw new CmdError('unknown key type dsa', 255)
  if (!algo) throw new CmdError(`unknown key type ${o.t}`, 255)
  const say = (t: string) => !o.q && c.out(t)
  const ask = async (q: string, secret = false) => {
    const a = c.term ? await c.term.line(q, { secret }) : await c.io.ask(q)
    if (a === null) throw new Interrupt()
    return a
  }
  say(`Generating public/private ${o.t ?? 'ed25519'} key pair.`)
  const file = o.f ?? ((await ask(`Enter file in which to save the key (${def}): `)).trim() || def)
  const path = c.sh.path(file)
  if (vfs.stat(path)) {
    c.out(`${file} already exists.`)
    if (!/^y/i.test(await ask('Overwrite (y/n)? '))) return 1
  }
  // 口令只在这里走个过场，不存也不校验
  if (o.N === undefined)
    for (;;) {
      const a = await ask('Enter passphrase (empty for no passphrase): ', true)
      if ((await ask('Enter same passphrase again: ', true)) === a) break
      c.out('Passphrases do not match.  Try again.')
    }
  const dir = path.slice(0, path.lastIndexOf('/'))
  if (!vfs.stat(dir)) {
    if (dir !== `${opts.home}/.ssh`) throw new CmdError(`Saving key "${file}" failed: No such file or directory`, 1)
    vfs.mkdir(dir)
    vfs.chmod(dir, 0o700)
    say(`Created directory '${dir}'.`)
  }
  const rnd = (n: number) => text(crypto.getRandomValues(new Uint8Array(n)))
  const pub = blob(algo[0], rnd(algo[3]))
  const priv = btoa('openssh-key-v1\0' + field('none') + field('none') + field('') + '\0\0\0\x01' + field(atob(pub)) + field(rnd(algo[3] + 72)))
  const note = o.C ?? `${opts.user}@${opts.host}`
  vfs.write(path, `-----BEGIN OPENSSH PRIVATE KEY-----\n${priv.match(/.{1,70}/g)!.join('\n')}\n-----END OPENSSH PRIVATE KEY-----\n`, { mode: 0o600 })
  vfs.chmod(path, 0o600)
  vfs.write(path + '.pub', `${algo[0]} ${pub} ${note}\n`)
  say(`Your identification has been saved in ${file}\nYour public key has been saved in ${file}.pub\nThe key fingerprint is:\n${finger(pub)} ${note}\nThe key's randomart image is:\n${art(pub, `${algo[1]} ${algo[2]}`, 'SHA256')}`)
}

export const keys = defs({
  'ssh-keygen': keygen,
  'ssh-agent': (c) => c.out('SSH_AUTH_SOCK=/tmp/ssh-XXXXXXAJq2pV/agent.20431; export SSH_AUTH_SOCK;\nSSH_AGENT_PID=20432; export SSH_AGENT_PID;\necho Agent pid 20432;'),
  'ssh-add'(c) {
    if (!c.sh.env.SSH_AUTH_SOCK) return c.err('Could not open a connection to your authentication agent.'), 2
    const { keys: all, warn } = pairs(c, c.args.find((a) => !a.startsWith('-')))
    if (warn) c.err(warn.trimEnd())
    if (c.args.some((a) => a === '-l' || a === '-L')) return all.length ? c.out(all.map((k) => `256 ${finger(k.pub)} ${k.path} (ED25519)`).join('\n')) : (c.out('The agent has no identities.'), 1)
    if (!all.length) return 1
    c.err(all.map((k) => `Identity added: ${k.path} (${c.sh.opts.user}@${c.sh.opts.host})`).join('\n'))
  },
})
