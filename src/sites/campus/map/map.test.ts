import { expect, test } from 'vitest'
import { FRAMES } from '../travel'
import { cellOf, findPlaces, inYear, parseSpot, PLACES, placeOf, roomPlace, SHEETS } from './places'
import { between, nearest } from './route'
import { KEYAN, LOU228 } from '@/sites/teahouse/data/dust'

test('地点编号不重复，轮廓都在图幅内', () => {
  expect(new Set(PLACES.map((p) => p.id)).size).toBe(PLACES.length)
  for (const p of PLACES) for (const [x, y] of [...p.shape.flat(), p.door]) {
    expect(x >= 0 && x <= SHEETS[p.sheet].w && y >= 0 && y <= SHEETS[p.sheet].h, p.id).toBe(true)
  }
  for (const f of FRAMES) expect(placeOf(f.place), f.name).toBeTruthy()
})
test('路程和茶馆里掐表的数对得上', () => {
  const at = (id: string) => placeOf(id)!
  expect(between(at('e-t2'), at('w-t3b')).walk).toBe(18)
  expect(between(at('w-s5'), at('w-t3b')).walk).toBe(12)
  expect(between(at('e-d9'), at('e-t2')).walk).toBeGreaterThan(5)
  expect(between(at('e-d9'), at('e-canteen')).walk).toBeLessThan(5)
})
test('中心绿地一百米内没有停车框', () => {
  expect(nearest(placeOf('m-green')!, FRAMES).d).toBeGreaterThan(100)
})
test('228 号楼和新科研楼的年份与茶馆一致', () => {
  expect(LOU228).toContain('2020 年 9 月腾空，12 月拆改完毕')
  expect(KEYAN).toContain('2022 年 10 月封顶')
  expect(placeOf('e-228')!.past).toContain('2020 年 9 月腾空，12 月拆改完毕')
  expect(placeOf('e-grad')!.past).toContain('2020 年 9 月腾空，12 月拆改完毕')
  expect(placeOf('e-sci')!.past).toContain('2022 年 10 月封顶')
  const on = (y: number) => PLACES.filter((p) => inYear(p, y)).map((p) => p.id)
  expect(on(2009)).toContain('e-228')
  expect(on(2009)).not.toContain('e-sci')
  expect(on(2025)).not.toContain('e-228')
  expect(on(2025)).toEqual(expect.arrayContaining(['e-sci', 'e-grad', 'e-park']))
  // 从东图四楼往东看正好是它
  expect(placeOf('e-sci')!.shape[0][0][0]).toBeGreaterThan(placeOf('e-lib')!.shape[0][1][0])
})
test('定位框认坐标和格号', () => {
  expect(parseSpot('252, 71', 'm')).toEqual({ sheet: 'm', x: 252, y: 71 })
  expect(parseSpot('252 71', 'm')).toEqual({ sheet: 'm', x: 252, y: 71 })
  for (const s of ['M04', 'm04', 'M4', 'GRID-M04', 'grid m04']) expect(parseSpot(s, 'm')).toEqual({ sheet: 'm', x: 250, y: 70 })
  expect(parseSpot('GRID-M04', 'e')!.sheet).toBe('m')
  expect(parseSpot('C07', 'e')).toEqual({ sheet: 'e', x: 100, y: 260 })
  expect(parseSpot('西C07', 'm')!.sheet).toBe('w')
  for (const s of ['', 'Z04', 'M16', 'M0', '你好', '12']) expect(parseSpot(s, 'm')).toBeUndefined()
  expect(cellOf('m', 252, 71)).toBe('M04')
})
test('搜地点', () => {
  expect(findPlaces('五教')[0].id).toBe('e-t5')
  expect(findPlaces('快递').map((p) => p.id)).toEqual(expect.arrayContaining(['e-express', 'w-d6']))
  expect(findPlaces('9号楼')[0].name).toContain('9 号楼')
  expect(findPlaces('228')[0].id).toMatch(/228|grad/)
  expect(roomPlace('5201')?.id).toBe('e-t5')
  expect(roomPlace('3C302')?.id).toBe('w-t3c')
  expect(roomPlace('4102')).toBeUndefined()
})
