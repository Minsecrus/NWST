import { describe, expect, test } from 'vitest'
import { T } from '@/kernel/clock'
import { loadRepos } from '@/kernel/git'
import { stamp } from '@/world/time'
import { lastSync, LAZY, MIRRORS, runs, URL } from './data'
import { ISOS } from './iso'
import { fetchFile, isDir, list, walk } from './tree'

const repos = await loadRepos()
const NOW = T(1, '10:00')

describe('目录', () => {
  test('首页列的每个目录都有东西，一层层点到底都打得开', () => {
    for (const m of MIRRORS) {
      const at = '/' + m.name
      expect(isDir(at, repos), at).toBe(true)
      if (!LAZY.includes(m.name)) expect(list(at, NOW, repos)!.length, at).toBeGreaterThan(0)
    }
    let files = 0
    for (const p of walk()) {
      if (isDir(p)) expect(list(p, NOW)!.length, p).toBeGreaterThan(0)
      else {
        expect(fetchFile(p, NOW)!.size, p).toBeGreaterThan(0)
        files++
      }
      expect(p).not.toMatch(/[$^<{}]|undefined/)
    }
    expect(files).toBeGreaterThan(3000)
  })
  test('帮助里写到的每个地址都在', () => {
    const sub: Record<string, string[]> = { $repo: ['core', 'extra'], $arch: ['x86_64'] }
    for (const m of MIRRORS) {
      for (const [, raw] of (m.help ?? '').matchAll(new RegExp(URL.replace(/[.]/g, '\\.') + '(/[^\\s`"|#\\]]*)', 'g'))) {
        let all = [raw.replace(/[,/]+(direct)?$/, '')]
        for (const [k, vs] of Object.entries(sub)) all = all.flatMap((p) => (p.includes(k) ? vs.map((v) => p.replaceAll(k, v)) : [p]))
        for (const p of all) expect(isDir(p, repos) || fetchFile(p, NOW, repos) !== null, `${m.name}: ${p}`).toBe(true)
      }
      // 正文里用反引号写的相对路径
      for (const [, p] of (m.help ?? '').matchAll(/`((?:systems|dists|pool)\/[^`]+)`/g)) expect(fetchFile(`/${m.name}/${p}`, NOW) ?? isDir(`/${m.name}/${p}`), p).toBeTruthy()
    }
  })
  test('安装镜像页上的文件都在，旁边有校验', () => {
    for (const os of Object.values(ISOS)) for (const [, p] of os.files) expect(fetchFile(p, NOW), p).not.toBeNull()
    expect(fetchFile('/ubuntu-releases/26.04/SHA256SUMS', NOW)!.text).toMatch(/^[0-9a-f]{64} {2}ubuntu-26\.04-desktop-amd64\.iso$/m)
  })
  test('课程附件是真的归档', () => {
    const got = fetchFile('/coursegit-files/cy_ops/cs1002a-lab/cs1002a-lab-2015fall.tar', NOW, repos)!
    expect(got.text!.slice(257, 262)).toBe('ustar')
    expect(got.text).toContain('LC-3')
    expect(list('/coursegit-files/cy_ops/cs1002a-lab', NOW, repos)!.map((e) => e.name)).toEqual(['cs1002a-lab-2014fall.tar', 'cs1002a-lab-2015fall.tar', 'cs1002a-lab-main.tar'])
  })
  test('没有的就是没有', () => {
    expect(fetchFile('/debian/nothing', NOW)).toBeNull()
    expect(list('/debian/README', NOW)).toBeNull()
    expect(isDir('/b4-archive')).toBe(false)
    expect(fetchFile('/npm/react', NOW)!.text).toContain('"latest"')
  })
})

describe('同步', () => {
  test('msys2 周一下午失败两次，15:40 手动补上，和黑板报一致', () => {
    const m = MIRRORS.find((x) => x.name === 'msys2')!
    expect(runs(m, T(1, '15:25')).slice(0, 2).map((r) => [stamp(r.start).slice(11), r.state])).toEqual([['15:18', 'fail'], ['13:18', 'fail']])
    expect(stamp(lastSync(m, T(1, '15:25')))).toMatch(/2026-09-21 11:/)
    expect(stamp(lastSync(m, T(1, '16:00')))).toBe('2026-09-21 15:40')
    expect(runs(m, T(3, '12:00'))[0].state).toBe('ok')
  })
  test('不会从未来同步回来', () => {
    for (const c of [NOW, T(2, '00:03'), T(4, '19:00')]) for (const m of MIRRORS) expect(lastSync(m, c), m.name).toBeLessThanOrEqual(c)
  })
})
