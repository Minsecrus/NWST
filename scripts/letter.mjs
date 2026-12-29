// 只跑一次：把 06-hidden-letter.md 里的留信加密成真正的 OpenPGP 密文。
// 产物已入库；重新运行会换密钥，密文与私钥必须一起更新，并重新执行 npm run seal 与 npm run repos。
import { readFileSync, writeFileSync } from 'node:fs'
import * as openpgp from 'openpgp'

const md = readFileSync(new URL('../06-hidden-letter.md', import.meta.url), 'utf8').replace(/\r\n/g, '\n')
const text = /```text\n([\s\S]*?)\n```/.exec(md)[1]
const passphrase = '4102-quorum-3of3-7f1c'
const { privateKey, publicKey } = await openpgp.generateKey({
  type: 'ecc',
  curve: 'ed25519Legacy',
  userIDs: [{ name: '4102', email: 'cabinet@d04.nwst.edu.cn' }],
  passphrase,
  date: new Date('2014-10-20T09:00:00+08:00'),
})
const armored = await openpgp.encrypt({
  message: await openpgp.createMessage({ text }),
  encryptionKeys: await openpgp.readKey({ armoredKey: publicKey }),
  date: new Date('2016-06-24T02:17:43+08:00'),
})
writeFileSync(new URL('../sealed/hw_priv.key', import.meta.url), privateKey)
writeFileSync(new URL('../src/data/override_letter.asc', import.meta.url), armored)
const key = await openpgp.decryptKey({ privateKey: await openpgp.readPrivateKey({ armoredKey: privateKey }), passphrase })
const back = await openpgp.decrypt({ message: await openpgp.readMessage({ armoredMessage: armored }), decryptionKeys: key })
if (back.data !== text) throw new Error('解密回读不一致')
console.log('letter ok', text.length, '字')
