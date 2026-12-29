import { useEffect, useState } from 'react'
import { useTitle } from '@/kernel/site'
import { game, useGame } from '@/kernel/store'
import armored from '@/data/override_letter.asc?raw'
import { archive } from './archive'

/** 用机柜私钥真正解开那封信 */
export async function decryptLetter(): Promise<string | null> {
  const a = await archive()
  const key = a?.tree['/etc/4102/hw_priv.key']
  if (!a || typeof key !== 'object') return null
  const pgp = await import('openpgp')
  const priv = await pgp.decryptKey({ privateKey: await pgp.readPrivateKey({ armoredKey: key.content }), passphrase: a.passphrase })
  const { data } = await pgp.decrypt({ message: await pgp.readMessage({ armoredMessage: armored }), decryptionKeys: priv })
  return data as string
}

export function Letter() {
  useTitle('.override_letter')
  const ok = useGame((s) => !!s.flags['lab.quorum'])
  const [text, setText] = useState<string | null>(null)
  useEffect(() => {
    if (ok) void decryptLetter().then((t) => (setText(t), t && game().flag('letterRead', true)))
  }, [ok])
  if (!ok) return <div className="b4 b4-page">404 Not Found</div>
  if (!text) return <div className="b4" />
  const [head, ...body] = text.replace(/`/g, '').split('\n\n')
  return (
    <article className="letter">
      <pre>{head}</pre>
      {body.map((p, i) => (
        <p key={i}>{p}</p>
      ))}
    </article>
  )
}
