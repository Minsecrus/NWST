import { readFileSync, writeFileSync } from 'node:fs'
import { webcrypto as c } from 'node:crypto'
import { passphrase, tree } from '../sealed/fs.mjs'

const facts = readFileSync(new URL('../src/kernel/facts.ts', import.meta.url), 'utf8')
const pick = (k) => new RegExp(`${k}: '?([^',\\s]+)'?`).exec(facts.slice(facts.indexOf('export const LAB =')))[1]
const enc = new TextEncoder()
const b64 = (u) => Buffer.from(u).toString('base64')
const salt = enc.encode('b4/4102')
const plain = enc.encode(JSON.stringify({ tree, passphrase }))
// 固定 IV 由明文摘要得出：内容不变时产物也不变
const iv = new Uint8Array(await c.subtle.digest('SHA-256', plain)).slice(0, 12)
const ikm = await c.subtle.importKey('raw', enc.encode(pick('opsKey')), 'HKDF', false, ['deriveKey'])
const info = enc.encode([pick('host'), pick('port'), pick('vlan'), pick('seed')].join('|'))
const key = await c.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt, info }, ikm, { name: 'AES-GCM', length: 256 }, false, ['encrypt'])
const data = new Uint8Array(await c.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain))
writeFileSync(new URL('../src/data/sealed.json', import.meta.url), JSON.stringify({ iv: b64(iv), data: b64(data) }) + '\n')
console.log('sealed', Object.keys(tree).length, 'files')
