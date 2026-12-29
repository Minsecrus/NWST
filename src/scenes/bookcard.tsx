import { SONG, canvas, rng } from './paint'
import { fuzz, trace, type Look } from './cpu'
import { Photo } from './photo'
import { Geo, nap, type Light, type Shoot } from './trace'

const STAMPS = [
  '1978.03.21', '1979.10.09', '1980.04.15', '1981.11.02', '1982.05.27', '1983.09.30', '1984.12.06', '1985.06.18', '1986.10.23', '1988.03.11',
  '1989.11.14', '1991.04.26', '1993.05.19', '1996.10.08', '1999.12.21', '2005.03.17', '2009.11.26', '2012.04.10', '2014.11.06',
]
const ROWS = 11
const CW = 1188 // 13.2cm，每厘米 90 像素
const CH = 1692

/** 封底里页：衬纸、糊上去的期限卡、三十多年的日期戳 */
function inside() {
  const [c, x] = canvas(CW, CH)
  const r = rng(1106)
  x.fillStyle = '#cbb892'
  x.fillRect(0, 0, CW, CH)
  for (let i = 0; i < 500; i++) {
    x.fillStyle = `rgba(${r() < 0.5 ? '120,90,50' : '235,220,180'},${r() * 0.05})`
    x.beginPath()
    x.ellipse(r() * CW, r() * CH, 10 + r() * 90, 6 + r() * 50, r() * 3, 0, 7)
    x.fill()
  }
  const kw = 846
  const kh = 1236
  x.save()
  x.translate(CW / 2 + 22, CH / 2 + 26)
  x.rotate(-0.013)
  // 浆糊渗出的深色边
  x.shadowColor = 'rgba(80,52,20,.55)'
  x.shadowBlur = 20
  x.fillStyle = '#e4d9b9'
  x.fillRect(-kw / 2, -kh / 2, kw, kh)
  x.shadowBlur = 0
  for (let i = 0; i < 260; i++) {
    x.fillStyle = `rgba(${r() < 0.6 ? '150,115,60' : '250,244,220'},${r() * 0.055})`
    x.beginPath()
    x.ellipse((r() - 0.5) * kw, (r() - 0.5) * kh, 8 + r() * 60, 6 + r() * 40, r() * 3, 0, 7)
    x.fill()
  }
  const ink = '#4a3f36'
  x.fillStyle = x.strokeStyle = ink
  x.textAlign = 'center'
  x.textBaseline = 'middle'
  x.font = `700 62px ${SONG}`
  ;[...'借书期限卡'].forEach((ch, i) => x.fillText(ch, (i - 2) * 96, -kh / 2 + 88))
  const L = -kw / 2 + 48
  const T = -kh / 2 + 168
  const w = kw - 96
  const rh = 91
  x.lineWidth = 3.4
  x.strokeRect(L, T, w, rh * ROWS)
  x.lineWidth = 1.8
  for (let i = 1; i < ROWS; i++) {
    x.beginPath()
    x.moveTo(L, T + i * rh + (r() - 0.5) * 2)
    x.lineTo(L + w, T + i * rh + (r() - 0.5) * 2)
    x.stroke()
  }
  x.beginPath()
  x.moveTo(L + w / 2, T)
  x.lineTo(L + w / 2, T + rh * ROWS)
  x.stroke()
  STAMPS.forEach((d, i) => {
    const col = Math.floor(i / ROWS)
    const row = i % ROWS
    const old = i < 11
    const hue = i === 8 || i === 13 ? [150, 38, 40] : i > 14 ? [44, 42, 112] : r() < 0.4 ? [72, 50, 120] : [42, 48, 96]
    const [s, q] = canvas(400, 110)
    q.fillStyle = `rgb(${hue})`
    q.textAlign = 'center'
    q.textBaseline = 'middle'
    q.font = old ? '700 58px "Courier New", Courier, monospace' : '700 57px Arial, Helvetica, sans-serif'
    const sq = 330 / q.measureText(d).width
    q.setTransform(sq, 0, 0, 1.08, 200, 56)
    // 橡皮戳的字轮高低不齐
    const cw = q.measureText(d).width / d.length
    ;[...d].forEach((ch, k) => q.fillText(ch, (k - (d.length - 1) / 2) * (old ? cw : cw * 1.0), (r() - 0.5) * 5))
    q.setTransform(1, 0, 0, 1, 0, 0)
    q.globalCompositeOperation = 'destination-out'
    const last = i === STAMPS.length - 1
    for (let k = 0; k < (last ? 260 : 620); k++) {
      q.fillStyle = `rgba(0,0,0,${r() * (last ? 0.5 : 0.8)})`
      q.fillRect(r() * 400, r() * 110, 1 + r() * 4, 1 + r() * 3)
    }
    x.save()
    x.translate(L + w * (0.25 + col * 0.5) + (r() - 0.5) * 26, T + rh * (row + 0.52) + (r() - 0.5) * 16)
    x.rotate((r() - 0.5) * 0.11)
    x.globalAlpha = last ? 0.93 : 0.5 + r() * 0.36
    x.drawImage(s, -200, -55)
    // 没干透，拖出一点影子
    if (r() < 0.3) {
      x.globalAlpha = 0.12
      x.drawImage(s, -196 + r() * 5, -52)
    }
    x.restore()
  })
  x.restore()
  return c
}

const VW = 1600
const VH = 992 // 每度 16 像素，方位 ±50°，仰角 -28°..34°
const EL = (d: number) => (34 - d) * 16
const AZ = (d: number) => (d + 50) * 16

/** 东图四楼往外看：树冠、旧教学楼的坡屋顶、老水塔，再远是鸡笼山。没有 2022 年以后才有的新科研楼。 */
async function outside() {
  const [c, x] = canvas(VW, VH)
  const r = rng(2014)
  const sky = x.createLinearGradient(0, 0, 0, EL(0))
  sky.addColorStop(0, '#a9c3dc')
  sky.addColorStop(0.6, '#cfdde8')
  sky.addColorStop(1, '#e9ebe6')
  x.fillStyle = sky
  x.fillRect(0, 0, VW, VH)
  for (let i = 0; i < 90; i++) {
    const a = r() * VW
    const b = r() * EL(4)
    const s = 60 + r() * 160
    const g = x.createRadialGradient(a, b, 0, a, b, s)
    g.addColorStop(0, `rgba(255,255,252,${r() * 0.16})`)
    g.addColorStop(1, 'rgba(255,255,252,0)')
    x.fillStyle = g
    x.save()
    x.translate(0, b * 0.6)
    x.scale(1, 0.4)
    x.fillRect(a - s, b - s, s * 2, s * 2)
    x.restore()
  }
  const tree = (cx: number, cy: number, R: number, squash: number, n: number, hue: number, light: number) => {
    // 先铺暗部，再从左上往下点亮叶簇
    for (let i = 0; i < n; i++) {
      const t = i / n
      const a = r() * 6.283
      const q = Math.sqrt(r()) * R
      const px = cx + Math.cos(a) * q * (1 + 0.25 * Math.sin(a * 3 + cx))
      const py = cy + Math.sin(a) * q * squash
      const up = -(py - cy) / (R * squash)
      const lit = t < 0.45 ? 0 : 0.5 + 0.5 * up + 0.35 * -Math.cos(a)
      const yel = r() < hue ? 1 : 0
      const k = light * (0.34 + 0.62 * Math.max(0, lit) * (0.6 + r() * 0.6))
      const cr = (yel ? 142 : 66) * k + 10
      const cg = (yel ? 118 : 84) * k + 12
      const cb = (yel ? 58 : 46) * k + 12
      x.fillStyle = `rgba(${cr},${cg},${cb},.86)`
      const s = Math.max(2.2, R * (0.018 + r() * 0.04))
      x.beginPath()
      x.ellipse(px, py, s, s * 0.7, r() * 3, 0, 7)
      x.fill()
    }
  }
  // 鸡笼山，两层，隔着空气发蓝
  const ridge = (peaks: [number, number, number][], base: number, color: string) => {
    x.fillStyle = color
    x.beginPath()
    x.moveTo(0, EL(-2))
    for (let u = 0; u <= VW; u += 4) {
      const az = u / 16 - 50
      const h = peaks.reduce((m, [c, w, e]) => m + e * Math.exp(-(((az - c) / w) ** 2)), base) + 0.09 * Math.sin(az * 2.3) + 0.05 * Math.sin(az * 5.9 + 1)
      x.lineTo(u, EL(h))
    }
    x.lineTo(VW, EL(-2))
    x.fill()
  }
  ridge([[19, 11, 4.6], [-6, 9, 2.4], [40, 12, 2.6]], 0.8, '#a2b5c6')
  ridge([[4, 10, 2.2], [31, 9, 2.7], [-30, 14, 1.9]], 0.5, '#8fa2af')
  // 远处一线树和雾
  for (let i = 0; i < 90; i++) tree(r() * VW, EL(-0.6 + r() * 0.8), 26 + r() * 26, 0.55, 26, 0.12, 1.25)
  x.fillStyle = 'rgba(214,221,222,.42)'
  x.fillRect(0, EL(3), VW, 90)
  // 旧楼：az 起止、檐口仰角、屋脊仰角、层数
  const house = (a0: number, a1: number, eave: number, ridge: number, wall: string, roof: string, floors: number, fh: number, bays: number) => {
    const [l, rr, e, t] = [AZ(a0), AZ(a1), EL(eave), EL(ridge)]
    const g = x.createLinearGradient(0, e, 0, e + floors * fh)
    g.addColorStop(0, wall)
    g.addColorStop(1, '#5a4c40')
    x.fillStyle = g
    x.fillRect(l, e, rr - l, floors * fh + 40)
    for (let f = 0; f < floors; f++)
      for (let b = 0; b < bays; b++) {
        const bw = (rr - l) / bays
        const wx = l + b * bw + bw * 0.24
        const wy = e + f * fh + fh * 0.27
        x.fillStyle = 'rgba(196,186,168,.7)'
        x.fillRect(wx - 2, wy - 2, bw * 0.52 + 4, fh * 0.52 + 5)
        const v = 46 + r() * 50
        x.fillStyle = r() < 0.12 ? '#b9c4c6' : `rgb(${v},${v + 8},${v + 12})`
        x.fillRect(wx, wy, bw * 0.52, fh * 0.52)
        x.fillStyle = 'rgba(190,184,170,.8)'
        x.fillRect(wx + bw * 0.25, wy, 1.6, fh * 0.52)
      }
    const hip = (e - t) * 1.25
    x.fillStyle = 'rgba(30,22,18,.5)'
    x.fillRect(l - 7, e - 1, rr - l + 14, 7)
    x.fillStyle = roof
    x.beginPath()
    x.moveTo(l - 11, e)
    x.lineTo(l + hip, t)
    x.lineTo(rr - hip, t)
    x.lineTo(rr + 11, e)
    x.fill()
    x.save()
    x.clip()
    for (let i = 0; i < 1500; i++) {
      const v = r()
      x.fillStyle = v < 0.5 ? `rgba(30,18,12,${r() * 0.22})` : `rgba(235,200,170,${r() * 0.16})`
      x.fillRect(l + r() * (rr - l), t + r() * (e - t), 2 + r() * 8, 1.5 + r() * 2.5)
    }
    x.fillStyle = 'rgba(20,14,12,.2)'
    x.beginPath()
    x.moveTo(rr + 11, e)
    x.lineTo(rr - hip, t)
    x.lineTo(rr - hip * 1.9, e)
    x.fill()
    x.restore()
    x.strokeStyle = 'rgba(240,215,190,.5)'
    x.lineWidth = 2.5
    x.beginPath()
    x.moveTo(l + hip, t)
    x.lineTo(rr - hip, t)
    x.stroke()
  }
  house(-44, -21, -2.6, -0.4, '#a79c8b', '#6d6964', 3, 40, 12)
  house(-3, 11, -0.9, 0.9, '#a89a88', '#77706a', 3, 40, 9)
  house(26, 47, -0.8, 1.6, '#9c705c', '#7f4c3f', 3, 44, 11)
  // 老水塔：一根筒，顶上一只上宽下窄的水柜
  const tower = (az: number) => {
    const c = AZ(az)
    const g = x.createLinearGradient(c - 26, 0, c + 26, 0)
    g.addColorStop(0, '#bcb3a4')
    g.addColorStop(0.45, '#a3998a')
    g.addColorStop(1, '#7d7468')
    x.fillStyle = g
    x.fillRect(c - 9, EL(7.4), 18, 180)
    x.beginPath()
    x.moveTo(c - 10, EL(7.2))
    x.lineTo(c - 25, EL(8.2))
    x.lineTo(c - 25, EL(10))
    x.lineTo(c + 25, EL(10))
    x.lineTo(c + 25, EL(8.2))
    x.lineTo(c + 10, EL(7.2))
    x.fill()
    x.beginPath()
    x.moveTo(c - 28, EL(9.95))
    x.lineTo(c, EL(10.9))
    x.lineTo(c + 28, EL(9.95))
    x.fillStyle = '#8b8174'
    x.fill()
    x.fillStyle = 'rgba(60,52,44,.45)'
    x.fillRect(c - 25, EL(8.25), 50, 2)
    for (const k of [-15, 0, 15]) x.fillRect(c + k - 2.5, EL(9.3), 5, 7)
    x.fillRect(c + 5, EL(7.2), 1.4, 170)
  }
  tower(12.6)
  await nap(0)
  for (let i = 0; i < 26; i++) tree(r() * VW, EL(-5 - r() * 2.5), 62 + r() * 40, 0.72, 330, 0.16, 1.05)
  x.fillStyle = 'rgba(208,216,220,.16)'
  x.fillRect(0, EL(4), VW, 260)
  await nap(0)
  house(7.5, 29, 0.6, 4.1, '#96634f', '#80493a', 4, 64, 10)
  x.fillStyle = '#7b5546'
  x.fillRect(AZ(21.5), EL(5.4), 24, 40)
  for (let i = 0; i < 34; i++) {
    tree(r() * VW, EL(-14 - r() * 9), 92 + r() * 60, 0.72, 620, 0.2, 0.95)
    if (i % 8 === 7) await nap(0)
  }
  tree(AZ(4), EL(-7), 128, 0.85, 1700, 0.24, 1.0)
  tree(AZ(15), EL(-10.5), 104, 0.8, 1300, 0.3, 1.05)
  await nap(0)
  tree(AZ(33), EL(-6), 170, 0.95, 2800, 0.3, 1.0)
  tree(AZ(39), EL(4), 130, 1, 1900, 0.34, 0.95)
  return c
}

const GLSL = `
vec3 sky(vec3 ro,vec3 rd,int b){
 float az=degrees(atan(rd.x,rd.z)),el=degrees(asin(clamp(rd.y,-1.,1.)));
 if(rd.z>0.){vec3 c=lin(T(uB,vec2((az+50.)/100.,(el+28.)/62.)).rgb);if(b>0)c=mix(c,vec3(.62,.7,.78),.35);return c*uK.x;}
 return vec3(.42,.40,.37)*(.75+.35*rd.y);}
void mat(int m,int id,vec3 p,vec3 l,vec3 h,vec3 rd,inout vec3 n,inout M o){
 if(m==1){ // 封底里页
  if(gN.z<-.5){vec2 uv=l.xy/h.xy*.5+.5;vec3 t=lin(T(uA,uv).rgb);float f=fbm(vec3(l.xy*60.,1.)),e=min(min(uv.x*h.x,(1.-uv.x)*h.x),min(uv.y*h.y,(1.-uv.y)*h.y))*2.;
   t*=.9+.2*f;t=mix(t,vec3(.36,.25,.13),smoothstep(.009,.0,e+(f-.5)*.006)*.6);t*=1.-.35*smoothstep(.012,0.,uv.x*h.x*2.);o.alb=t;o.rough=.9;o.spec=.025;
   n=normalize(n+vec3(fbm(vec3(l.xy*55.,2.))-.5,fbm(vec3(l.xy*55.,8.))-.5,0.)*.13+vec3(vn(vec3(l.xy*1500.,2.))-.5,vn(vec3(l.xy*1500.,8.))-.5,0.)*.09);
   vec2 q=(uv-vec2(.5185,.4846))*vec2(${CW}.,${CH}.);q=mat2(cos(.013),sin(-.013),sin(.013),cos(.013))*q;vec2 d=abs(q)-vec2(423.,618.);float ed=max(d.x,d.y);if(ed>-7.&&ed<0.)n=normalize(n+vec3(sign(q.x)*step(d.y,d.x),sign(q.y)*step(d.x,d.y),0.)*.35);if(ed>=0.&&ed<9.)o.alb*=.72;}
  else{o.alb=vec3(.34,.30,.22)*(.7+.5*fbm(p*200.));o.rough=.95;}}
 else if(m==2){ // 书芯
  if(gN.z<-.5){float f=fbm(vec3(l.xy*50.,4.));vec2 e2=h.xy-abs(l.xy);float e=min(e2.x,e2.y);o.alb=mix(vec3(.72,.62,.44),vec3(.45,.32,.17),smoothstep(.014,0.,e+(f-.5)*.008)*.6)*(.88+.2*f);n=normalize(n+vec3(l.x*-3.,0.,0.));}
  else{float s=vn(vec3(l.z*5200.,(l.x+l.y)*20.,1.));o.alb=mix(vec3(.42,.31,.18),vec3(.70,.59,.41),s);}o.rough=.95;}
 else if(m==3){o.alb=vec3(.16,.17,.15)*(.6+.8*vn(p*1700.));o.rough=.8;}
 else if(m==4){float f=fbm(p*14.),g=vn(p*vec3(420.,1.,420.)),k=vn(p*vec3(150.,1.,150.)+3.);o.alb=vec3(.58,.57,.54)*(.8+.3*f);o.alb=mix(o.alb,vec3(.30,.29,.27),smoothstep(.55,.85,k)*.35);o.alb=mix(o.alb,vec3(.8,.79,.75),smoothstep(.62,.95,g)*.35);
  float du=smoothstep(.4,.7,fbm(p*7.+3.));o.alb=mix(o.alb,vec3(.42,.39,.34),du*.5);o.alb*=.86+.24*fbm(p*90.);o.rough=.3+.4*du;o.spec=.045;}
 else if(m==5){float f=fbm(p*vec3(26.,9.,26.));vec3 k=vec3(.66,.66,.62)*(.85+.2*f);float ch=smoothstep(.62,.64,fbm(p*vec3(75.,34.,75.)+2.));k=mix(k,vec3(.27,.19,.12),ch);k*=1.-.3*smoothstep(.45,.7,fbm(p*vec3(60.,8.,60.)));o.alb=k;o.rough=.5;n=bump(n,p,34.,.16);}
 else if(m==6){o.alb=vec3(.13);o.rough=.4;}
}`

function make(): Shoot {
  const g = new Geo()
  // 窗台与窗框
  g.box(4, [0.1, -0.02, 0.0], [1, 0.02, 0.17])
  g.group()
  g.box(5, [0.1, 0.012, 0.145], [1, 0.016, 0.022], [0, 0, 0], 0.003)
  g.box(5, [0.1, 0.037, 0.152], [1, 0.012, 0.014], [0, 0, 0], 0.003)
  g.box(5, [0.262, 0.4, 0.152], [0.017, 0.4, 0.016], [0, 0, 0], 0.003)
  g.box(5, [0.262, 0.4, 0.142], [0.006, 0.4, 0.02], [0, 0, 0], 0.002)
  g.box(5, [-0.36, 0.4, 0.15], [0.03, 0.4, 0.022], [0, 0, 0], 0.003)
  g.box(6, [0.241, 0.075, 0.13], [0.009, 0.022, 0.003], [0, 0, 0], 0.002)
  g.cap(6, [0.241, 0.079, 0.126], [0.222, 0.083, 0.122], 0.0032)
  // 立着的书，翻到封底
  g.group()
  g.at([-0.046, 0.0008, 0.004], [3.5, -7, -0.9], () => {
    g.box(1, [0.0665, 0.0945, 0.0], [0.066, 0.094, 0.0012], [0, 0, 0], 0.0009)
    g.box(3, [0.0665, 0.0945, 0.0014], [0.0664, 0.0944, 0.0006], [0, 0, 0], 0.0005)
    g.at([0.0, 0, -0.002], [0, 38, 0], () => {
      g.box(2, [-0.066, 0.0945, 0.0095], [0.0655, 0.0915, 0.0088], [0, 0, 0], 0.0006)
      g.box(3, [-0.0665, 0.0945, 0.0196], [0.0675, 0.0945, 0.0012], [0, 0, 0], 0.0009)
    })
    g.cap(3, [-0.004, 0.001, 0.008], [-0.004, 0.188, 0.008], 0.007)
  })
  const sun: Light = { c: [1.7, 1.75, 1.5], u: [0.06, 0, -0.068], v: [0.045, -0.05, 0.04], e: [900, 820, 690] }
  return {
    w: 1040, h: 780, spp: 110, geo: g, tex: [inside, outside], k: [1.35, 0, 0, 0], glsl: GLSL,
    lights: [sun, { c: [-0.7, 1.1, -1.1], u: [0.4, 0, 0.2], v: [-0.14, -0.3, 0.28], e: [1.5, 1.45, 1.35] }],
    eye: [0.066, 0.137, -0.262], look: [0.083, 0.1035, 0], fov: 60, roll: -1.6, aperture: 0.0018, focus: 0.266, barrel: 0.012, bounce: 5,
    post: { ev: 0.05, wb: [1.02, 1, 0.97], con: 0.2, sat: 0.92, vig: 0.28, bloom: 0.09, grain: 0.022, ca: 1.6, sharp: 0.75, lift: 0.012 },
  }
}

export default function BookCard() {
  return <Photo id="bookcard" make={make} flat={flat} tone="#a49a82" />
}
const LOOK: Look = {
  scale: 0.8, spp: 3, amb: [0.44, 0.435, 0.42], reach: 0.05,
  sky: (d, tex) => {
    const c = tex[1]((Math.atan2(d[0], d[2]) * 57.3 + 50) / 100, (Math.asin(d[1]) * 57.3 + 28) / 62)
    return [c[0] * 1.35, c[1] * 1.35, c[2] * 1.35]
  },
  alb: ({ m, p, l, h, n }, tex) => {
    const f = fuzz(p[0] * 26, p[1] * 26, p[2] * 26)
    if (m === 1) return n[2] < -0.5 ? tex[0](l[0] / h[0] / 2 + 0.5, l[1] / h[1] / 2 + 0.5) : [0.3, 0.26, 0.19]
    if (m === 2) return [0.62 * (0.8 + 0.3 * f), 0.53 * (0.8 + 0.3 * f), 0.37 * (0.8 + 0.3 * f)]
    if (m === 4) return [0.5 + 0.12 * f, 0.49 + 0.12 * f, 0.46 + 0.12 * f]
    if (m === 5) return fuzz(p[0] * 75, p[1] * 34, p[2] * 75) > 0.68 ? [0.27, 0.19, 0.12] : [0.62, 0.62, 0.58]
    return [0.13, 0.13, 0.12]
  },
}
/** CPU 版没有景深，窗外先糊掉 */
async function haze() {
  const [c, x] = canvas(100, 62)
  x.imageSmoothingQuality = 'high'
  x.drawImage(await outside(), 0, 0, 100, 62)
  const [d, y] = canvas(800, 496)
  y.imageSmoothingQuality = 'high'
  y.drawImage(c, 0, 0, 800, 496)
  return d
}
const flat = () => trace({ ...make(), tex: [inside, haze] }, LOOK)
