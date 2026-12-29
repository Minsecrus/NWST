import type { Ctx } from './shell'
import { CmdError, defs, msg, need } from './util'

const UID = '"4102 <cabinet@d04.nwst.edu.cn>"'

interface Packet {
  off: number
  ctb: number
  tag: number
  hlen: number
  plen: number
  body: Uint8Array
}
/** 读出 OpenPGP 数据包。文本是 ASCII armor，正文为 base64 */
function packets(text: string): Packet[] | null {
  const m = /-----BEGIN PGP MESSAGE-----\r?\n(?:[^\n]*:[^\n]*\n)*\r?\n([\s\S]*?)\n=?[A-Za-z0-9+/]{0,4}\r?\n?-----END PGP MESSAGE-----/.exec(text)
  if (!m) return null
  let b: Uint8Array
  try {
    b = Uint8Array.from(atob(m[1].replace(/\s/g, '').replace(/=[A-Za-z0-9+/]{4}$/, '')), (x) => x.charCodeAt(0))
  } catch {
    return null
  }
  const out: Packet[] = []
  for (let p = 0; p < b.length; ) {
    const off = p
    const ctb = b[p++]
    if (!(ctb & 0x80)) return out.length ? out : null
    let tag: number
    let plen: number
    if (ctb & 0x40) {
      tag = ctb & 63
      plen = b[p++]
      if (plen >= 192 && plen < 224) plen = ((plen - 192) << 8) + b[p++] + 192
      else if (plen === 255) plen = ((b[p++] << 24) | (b[p++] << 16) | (b[p++] << 8) | b[p++]) >>> 0
      else if (plen >= 224) plen = b.length - p
    } else {
      tag = (ctb >> 2) & 15
      const n = [1, 2, 4, 0][ctb & 3]
      plen = 0
      for (let i = 0; i < n; i++) plen = plen * 256 + b[p++]
      if (!n) plen = b.length - p
    }
    out.push({ off, ctb, tag, hlen: p - off, plen, body: b.subarray(p, p + plen) })
    p += plen
  }
  return out.length ? out : null
}

function load(c: Ctx, name: string | undefined): Packet[] {
  let text = c.stdin
  if (name && name !== '-') {
    try {
      need(c, name)
      text = c.sh.vfs.read(c.sh.path(name))
    } catch (e) {
      throw new CmdError(`can't open '${name}': ${msg(e)}\ngpg: decrypt_message failed: ${msg(e)}`, 2)
    }
  }
  const p = packets(text)
  if (!p) throw new CmdError('no valid OpenPGP data found.\ngpg: decrypt_message failed: Unknown system error', 2)
  return p
}

const locked = `gpg: encrypted with cv25519 key, ${UID}\ngpg: decryption failed: No secret key`

export const gpg = defs({
  gpg(c) {
    const flags = c.args.filter((a) => a.startsWith('-') && a !== '-')
    const files = c.args.filter((a, i) => (!a.startsWith('-') || a === '-') && !/^(-o|--output|-r|--recipient|-u|--homedir)$/.test(c.args[i - 1] ?? ''))
    const has = (...f: string[]) => flags.some((x) => f.includes(x))
    if (has('--version')) return c.out('gpg (GnuPG) 2.2.40\nlibgcrypt 1.10.1\nHome: ' + c.sh.opts.home + '/.gnupg\nSupported algorithms:\nPubkey: RSA, ELG, DSA, ECDH, ECDSA, EDDSA\nCipher: IDEA, 3DES, CAST5, BLOWFISH, AES, AES192, AES256, TWOFISH,\n        CAMELLIA128, CAMELLIA192, CAMELLIA256\nHash: SHA1, RIPEMD160, SHA256, SHA384, SHA512, SHA224\nCompression: Uncompressed, ZIP, ZLIB, BZIP2')
    // 钥匙串是空的
    if (has('--list-keys', '-k', '--list-public-keys', '--list-secret-keys', '-K', '--fingerprint', '--list-sigs')) {
      if (!files.length) return
      c.err(`gpg: error reading key: ${has('-K', '--list-secret-keys') ? 'No secret key' : 'No public key'}`)
      return 2
    }
    if (has('--list-packets')) {
      const ps = load(c, files[0])
      const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
      if (ps.some((p) => p.tag === 1)) c.err(locked)
      for (const { off, ctb, tag, hlen, plen, body } of ps) {
        c.out(`# off=${off} ctb=${hex(Uint8Array.of(ctb))} tag=${tag} hlen=${hlen} plen=${plen}${ctb & 0x40 ? ' new-ctb' : ''}`)
        if (tag === 1) {
          c.out(`:pubkey enc packet: version ${body[0]}, algo ${body[9]}, keyid ${hex(body.subarray(1, 9)).toUpperCase()}`)
          // ECDH：一个 MPI 形式的临时公钥，后面是一字节长度加密文
          const bits = (body[10] << 8) | body[11]
          c.out(`\tdata: [${bits} bits]\n\tdata: [${(body.length - 12 - Math.ceil(bits / 8)) * 8} bits]`)
        } else if (tag === 18) c.out(`:encrypted data packet:\n\tlength: ${plen}\n\tmdc_method: 2`)
        else if (tag === 20) c.out(`:aead encrypted packet:\n\tlength: ${plen}`)
        else c.out(`:unknown packet: type ${tag}, length ${plen}`)
      }
      return 2
    }
    if (has('--encrypt', '-e', '-ea', '-ae')) throw new CmdError('no valid addressees\ngpg: encryption failed: No user ID', 2)
    if (has('--sign', '-s', '--clearsign', '--clear-sign', '--detach-sign', '-b')) throw new CmdError('no default secret key: No secret key\ngpg: signing failed: No secret key', 2)
    if (has('--gen-key', '--full-generate-key', '--generate-key')) throw new CmdError('agent_genkey failed: No pinentry\nKey generation failed: No pinentry', 2)
    if (has('--import')) {
      load(c, files[0])
      throw new CmdError('Total number processed: 0', 2)
    }
    if (!files.length && !c.piped) {
      if (has('--decrypt', '-d')) throw new CmdError('需要一个文件名，例如 gpg --decrypt 文件.asc', 2)
      c.err('gpg: Go ahead and type your message ...\ngpg: no valid OpenPGP data found.')
      return 2
    }
    load(c, files[0])
    if (!has('--decrypt', '-d')) c.err('gpg: WARNING: no command supplied.  Trying to guess what you mean ...')
    c.err(locked)
    return 2
  },
})
