import { A, useSite, useTitle } from '@/kernel/site'
import { Modern } from '@/ui/modern'
import { of, useWorld } from '@/world/ledger'
import { ME } from '@/world/me'
import { Account } from './account'
import { Ask, Thread } from './ask'
import { Files } from './files'
import { Docs, News, Notice } from './reading'
import { JobPage, Mine } from './mine'
import { NodePage, Nodes } from './nodes'
import { Queue } from './queue'
import { Submit } from './write'
import './hpc.css'

export function Missing() {
  useTitle('一〇八')
  return <p>没有这个页面。</p>
}
const under = (p: string) => (path: string) => path === p || path.startsWith(p + '/')

export default function Site() {
  const { path } = useSite()
  const w = useWorld()
  const [, a = '', b, c] = path.split('/')
  const own = a === 'job' && of(w, 'hpc.submit').some((x) => String(x.job) === b)
  const page = () => {
    if (a === 'files') return <Files path={decodeURIComponent(path.slice(7))} />
    if (c) return <Missing />
    if (a === 'job' && b) return <JobPage key={b} id={b} />
    if (a === 'node' && b) return <NodePage key={b} name={b} />
    if (a === 'docs') return <Docs slug={b ?? ''} />
    if (a === 'news') return b ? <Notice id={b} /> : <News />
    if (a === 'ask') return b ? <Thread key={b} id={b} /> : <Ask />
    if (b) return <Missing />
    switch (a) {
      case '':
      case 'queue': return <Queue />
      case 'nodes': return <Nodes />
      case 'mine': return <Mine />
      case 'submit': return <Submit />
      case 'account': return <Account />
      case 'about': return <Docs slug="about" />
    }
    return <Missing />
  }
  return (
    <Modern
      name="一〇八"
      accent="#1f5583"
      nav={[
        { href: '/queue', label: '队列', match: () => ['', 'queue'].includes(a) || (a === 'job' && !own) },
        { href: '/nodes', label: '节点', match: (p) => p === '/nodes' || p.startsWith('/node/') },
        { href: '/mine', label: '我的作业', match: () => ['mine', 'submit'].includes(a) || own },
        { href: '/files', label: '文件', match: under('/files') },
        { href: '/docs', label: '文档', match: (p) => under('/docs')(p) || p === '/about' },
        { href: '/news', label: '公告', match: under('/news') },
        { href: '/ask', label: '答疑', match: under('/ask') },
      ]}
      tools={<A href="/account">{ME.name}</A>}
    >
      {page()}
    </Modern>
  )
}
