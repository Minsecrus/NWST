import { useEffect } from 'react'
import { usePageShot, useSite, useTitle } from '@/kernel/site'
import { act, of, worldNow } from '@/world/ledger'

/** 9 月 16 日钓鱼演练的落地页。没有任何输入框 */
export default function Drill() {
  const { path } = useSite()
  useTitle('这是一次演练')
  usePageShot({ title: '这是一次演练', lines: ['网络信息中心', '你刚才点开的是一封假的通知。'] })
  useEffect(() => {
    if (!of(worldNow(), 'mail.bait').length) act('mail.bait', { where: path })
  }, [])
  return (
    <div className="mail-drill" style={{ minHeight: '100%', background: '#fff7e2', padding: '12vh 40px 60px' }}>
      <div style={{ maxWidth: 620, margin: '0 auto', font: '17px/1.9 var(--sans)' }}>
        <h1 style={{ fontSize: 34, lineHeight: 1.35, marginBottom: 22 }}>这是一次演练。</h1>
        <p>你刚才点开的是一封假的通知。真的钓鱼网站在这一页会放一个登录框，等你输入学号和密码。</p>
        <p style={{ marginTop: 16 }}>回头看看地址栏：这里是 <b>nwst-mail.com</b>。学校的系统都以 nwst.edu.cn 结尾，中间多一个字母、少一个点，都不是我们。</p>
        <p style={{ marginTop: 16 }}>网络信息中心</p>
      </div>
    </div>
  )
}
