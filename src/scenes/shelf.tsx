import { HEI, SONG, canvas, rng } from './paint'
import { fuzz, trace, type Look } from './cpu'
import { Photo } from './photo'
import { Geo, type Shoot } from './trace'

interface Book { no: string; year: string; title: string; by: string; t: number; h: number; bg: string; ink: string; kind: 'cloth' | 'paper'; band?: string; lean?: number; z?: number; age?: number }

// 索书标签按架位从左到右。A76 之后就是 B12。
const BOOKS: Book[] = [
  { no: 'A12', year: '1986', title: '工程控制基础', by: '艾文涛', t: 2.6, h: 20.3, bg: '#a9a493', ink: '#26211a', kind: 'paper', age: 0.8 },
  { no: 'A24', year: '1980', title: '伺服机构原理', by: '安世昌', t: 2.9, h: 20.6, bg: '#3b4a58', ink: '#cfc6a6', kind: 'cloth', age: 0.8, z: 0.2 },
  { no: 'A31', year: '1981', title: '自动调节系统的品质分析', by: '敖志安', t: 2.2, h: 20.2, bg: '#838d86', ink: '#1d2421', kind: 'paper', age: 0.7 },
  { no: 'A52', year: '1979', title: '反馈系统导引', by: '安维良', t: 3.1, h: 20.9, bg: '#4d2523', ink: '#c9a662', kind: 'cloth', age: 0.5 },
  { no: 'A52', year: '1996', title: '线性系统理论', by: '安秉哲', t: 2.5, h: 20.3, bg: '#d9d5c8', ink: '#22364e', kind: 'paper', band: '#3a4f6b', z: 0.3 },
  { no: 'A76', year: '1988', title: '控制系统的稳定性', by: '艾国桢', t: 2.7, h: 20.7, bg: '#c4b48f', ink: '#2b2118', kind: 'paper', age: 1, z: 0.12 },
  { no: 'B12', year: '1983', title: '生物系统中的控制与通信', by: '白云亭', t: 3.3, h: 21, bg: '#2b4039', ink: '#c8b478', kind: 'cloth', lean: -1.6, z: 0.25, age: 0.4 },
  { no: 'B12', year: '2004', title: '现代控制理论基础', by: '包力行', t: 2.1, h: 23.4, bg: '#e6e4de', ink: '#8f1f1c', kind: 'paper', band: '#8f3a33', lean: -1.3 },
  { no: 'B47', year: '1991', title: '大系统的递阶控制', by: '卞若川', t: 2.6, h: 20.4, bg: '#4a6072', ink: '#eceae2', kind: 'paper', lean: -1.1, z: 0.35, age: 0.5 },
  { no: 'C31', year: '1975', title: '最优过程的数学理论', by: '柴敬之', t: 2.4, h: 18.8, bg: '#b9a47a', ink: '#30241a', kind: 'paper', lean: -0.9, age: 1 },
  { no: 'C31', year: '1998', title: '随机控制', by: '陈望远', t: 3, h: 20.8, bg: '#2a3040', ink: '#cdc6a4', kind: 'cloth', lean: -0.8, z: 0.2, age: 0.4 },
  { no: 'D25', year: '1987', title: '系统辨识', by: '丁一鸣', t: 2.3, h: 20.2, bg: '#c9c2ae', ink: '#3a2c22', kind: 'paper', lean: -0.6, age: 0.8 },
  { no: 'D42', year: '1993', title: '模糊控制', by: '邓秋实', t: 2.8, h: 20.5, bg: '#7a4a35', ink: '#ece3cc', kind: 'paper', lean: -0.5, age: 0.5 },
  { no: 'F36', year: '1978', title: '自动控制原理习题集', by: '方克俭', t: 2.4, h: 20.1, bg: '#9aa08c', ink: '#22261e', kind: 'paper', lean: -0.4, age: 0.9 },
]
const COL = 200
const TALL = 1500
const PX = TALL / 24 // 每厘米

function spines() {
  const [c, x] = canvas(COL * BOOKS.length, TALL)
  const r = rng(404)
  BOOKS.forEach((b, i) => {
    x.save()
    x.beginPath()
    x.rect(i * COL, 0, COL, TALL)
    x.clip()
    // 底边对齐 y=TALL，水平方向按书厚拉伸
    x.translate(i * COL, TALL)
    x.scale(COL / (b.t * PX), 1)
    const w = b.t * PX
    const h = b.h * PX
    x.fillStyle = b.bg
    x.fillRect(0, -h, w, h)
    if (b.band) {
      x.fillStyle = b.band
      x.fillRect(0, -h, w, h * 0.13)
      x.fillRect(0, -h * 0.075, w, h * 0.075)
    }
    if (b.kind === 'cloth') {
      x.fillStyle = b.ink
      for (const k of [0.94, 0.925, 0.272, 0.258]) x.fillRect(w * 0.06, -h * k, w * 0.88, 3)
    }
    x.fillStyle = b.ink
    x.textAlign = 'center'
    x.textBaseline = 'middle'
    const fs = Math.min(w * 0.46, (h * 0.41) / b.title.length / 1.06, 62)
    x.font = `${b.kind === 'cloth' ? 700 : 600} ${fs}px ${b.kind === 'cloth' ? SONG : i % 2 ? HEI : SONG}`
    ;[...b.title].forEach((ch, k) => x.fillText(ch, w / 2, -h * 0.845 + fs * (k + 0.5) * 1.06))
    x.font = `${fs * 0.58}px ${SONG}`
    ;[...b.by].forEach((ch, k) => x.fillText(ch, w / 2, -h * 0.398 + fs * 0.64 * k))
    // 磨损
    const age = b.age ?? 0.15
    for (let k = 0; k < 240 * age; k++) {
      x.fillStyle = `rgba(${r() > 0.4 ? '235,225,200' : '40,30,20'},${r() * 0.22})`
      const edge = r() < 0.6
      const a = edge ? (r() < 0.5 ? r() * w * 0.09 : w - r() * w * 0.09) : r() * w
      x.fillRect(a, -r() * h, 1 + r() * 5, 2 + r() * 16)
    }
    const g = x.createLinearGradient(0, -h, 0, -h * 0.6)
    g.addColorStop(0, `rgba(120,95,50,${0.32 * age})`)
    g.addColorStop(1, 'rgba(120,95,50,0)')
    x.fillStyle = g
    x.fillRect(0, -h, w, h)
    // 索书标签
    const lw = Math.min(w * 0.94, 168)
    const lh = 128
    const lx = (w - lw) / 2 + (r() - 0.5) * 5
    const ly = -(2.1 + r() * 0.35) * PX - lh
    x.save()
    x.translate(lx + lw / 2, ly + lh / 2)
    x.rotate((r() - 0.5) * 0.035)
    x.fillStyle = ['#efece0', '#f3f2ea', '#e9e3d0'][Math.floor(r() * 3)]
    x.fillRect(-lw / 2, -lh / 2, lw, lh)
    x.strokeStyle = '#35548f'
    x.lineWidth = 3
    x.strokeRect(-lw / 2 + 5, -lh / 2 + 5, lw - 10, lh - 10)
    x.fillStyle = '#17171a'
    x.font = `700 40px "Courier New", Consolas, monospace`
    const sc = Math.min(1, (lw - 22) / x.measureText('O231').width)
    x.save()
    x.scale(sc, 1)
    x.fillText('O231', 0, -34)
    x.fillText(b.no, 0, 3)
    x.font = `700 33px "Courier New", Consolas, monospace`
    x.fillText(b.year, 0, 39)
    x.restore()
    x.restore()
    x.restore()
  })
  return c
}

function tag() {
  const [c, x] = canvas(700, 130)
  x.fillStyle = '#eceade'
  x.fillRect(0, 0, 700, 130)
  x.fillStyle = '#1d2226'
  x.textBaseline = 'middle'
  x.font = `700 62px ${HEI}`
  x.fillText('控制论', 250, 70)
  x.font = '700 66px Arial, Helvetica, sans-serif'
  x.fillText('O231', 46, 72)
  return c
}

const GLSL = `
vec3 sky(vec3 ro,vec3 rd,int b){if(b==0)return vec3(.012,.013,.014);float f=smoothstep(.2,-1.,rd.z);return mix(vec3(.02),vec3(.36,.38,.37),f)*(.6+.5*max(rd.y,0.));}
void mat(int m,int id,vec3 p,vec3 l,vec3 h,vec3 rd,inout vec3 n,inout M o){
 if(m==1){float i=floor(gU),cl=fract(gU)*2.;float N=${BOOKS.length}.;
  if(gN.z<-.5||(gN.y<.5&&abs(gN.x)>.5)){vec2 uv=vec2(gN.z<-.5?clamp(l.x/h.x*.5+.5,.01,.99):gN.x<0.?.03:.97,(l.y+h.y)/.24);
   vec3 t=lin(T(uA,vec2((i+uv.x)/N,uv.y)).rgb);o.alb=t*.92;o.rough=cl>.5?.75:.42;
   vec2 q=vec2(l.x,l.y+h.y);bool lab=gN.z<-.5&&q.y>.0195&&q.y<.0465;
   if(cl>.5){float w=vn(vec3(l.xy*2600.,1.));o.alb*=.86+.25*w;n=normalize(n+vec3(vn(vec3(l.xy*1500.,2.))-.5,vn(vec3(l.xy*1500.,7.))-.5,0.)*.22);
    if(gN.z<-.5)n=normalize(n+vec3(l.x/h.x*.75,0.,0.));}
   else if(gN.z<-.5){n=normalize(n+vec3(l.x/h.x*.16+(fbm(vec3(l.x*50.,l.y*9.,i))-.5)*.22,0.,0.));}
   if(lab){o.rough=.24;o.spec=.05;n=normalize(n+vec3(fbm(vec3(l.xy*120.,i))-.5,fbm(vec3(l.xy*120.,i+9.))-.5,0.)*.16);}
   if(gN.z<-.5&&!lab){float ex=abs(l.x)/h.x,ey=max(-l.y,l.y)/h.y,w=fbm(vec3(l.xy*vec2(160.,55.),i)),e=smoothstep(.80,1.02,ex+(w-.5)*.35)+smoothstep(.975,1.,ey+(w-.5)*.05);
    vec3 bare=cl>.5?o.alb*1.9+.02:mix(o.alb,vec3(.62,.58,.5),.65);o.alb=mix(o.alb,bare,clamp(e,0.,1.)*.62);
    float cr=abs(fbm(vec3(l.x*170.,l.y*7.,i*3.))-.5);if(cl<.5)o.alb*=1.-.28*smoothstep(.02,.0,cr)*step(ex,.86);
    float gr=fbm(vec3(l.xy*vec2(40.,16.),i+4.));o.alb=mix(o.alb,o.alb*vec3(.72,.66,.55),smoothstep(.45,.75,gr)*.6);}
   o.alb*=.86+.26*fbm(p*vec3(60.,20.,60.));}
  else{float s=vn(vec3(l.x*2400.,l.z*6.,i));o.alb=mix(vec3(.62,.55,.4),vec3(.78,.73,.6),s)*.8;o.rough=.95;}}
 else if(m==2){o.alb=vec3(.52,.53,.50)*(.9+.15*fbm(p*30.));o.rough=.42;o.spec=.05;float ch=smoothstep(.7,.74,fbm(p*vec3(70.,70.,40.)));o.alb=mix(o.alb,vec3(.16,.12,.09),ch*.8);float du=gN.y>.5?1.:0.;o.alb=mix(o.alb,vec3(.42,.41,.38),du*.5*fbm(p*90.));}
 else if(m==3){o.alb=lin(T(uB,l.xy/h.xy*.5+.5).rgb)*.9;o.rough=.2;o.spec=.05;}
 else if(m==4){o.alb=vec3(.05);o.rough=.9;}
}`

function make(): Shoot {
  const g = new Geo()
  const seam = 6 // B12 从 x=0 起
  let x = 0
  for (let i = seam - 1; i >= 0; i--) {
    const b = BOOKS[i]
    x -= b.t / 100
    put(b, i, x)
    x -= 0.0004
  }
  x = 0.0052
  for (let i = seam; i < BOOKS.length; i++) {
    const b = BOOKS[i]
    put(b, i, x)
    x += b.t / 100 + 0.0012
  }
  function put(b: Book, i: number, x0: number) {
    const w = b.t / 200
    const u = i + (b.kind === 'cloth' ? 0.4 : 0.1)
    // 绕书脚一侧倾斜
    g.at([x0 + (b.lean ? 0 : 0), 0.0002, (b.z ?? 0) / 100], [0, (i % 3) - 1, -(b.lean ?? 0) * -1], () => {
      g.box(1, [w, b.h / 200, 0.072], [w, b.h / 200, 0.072], [0, 0, 0], b.kind === 'cloth' ? 0.0022 : 0.0011, u)
    })
  }
  g.group()
  g.box(2, [0, -0.0012, 0.11], [0.6, 0.0012, 0.14])
  g.box(2, [0, -0.0135, -0.03], [0.6, 0.0135, 0.0012], [0, 0, 0], 0.001)
  g.box(3, [-0.075, -0.0128, -0.0318], [0.05, 0.0092, 0.0005])
  g.box(2, [0, 0.302, 0.1], [0.6, 0.012, 0.14])
  g.box(4, [0, 0.14, 0.42], [0.8, 0.4, 0.01])
  return {
    w: 1040, h: 780, spp: 96, geo: g, tex: [spines, tag], glsl: GLSL,
    lights: [{ c: [0.35, 1.25, -0.62], u: [0.6, 0, 0], v: [0, -0.05, 0.06], e: [34, 36, 34] }],
    eye: [-0.052, 0.136, -0.352], look: [0.006, 0.074, 0], fov: 46, roll: -1.8, aperture: 0.0021, focus: 0.362, barrel: 0.01, bounce: 4,
    post: { ev: 0.5, wb: [0.97, 1.02, 0.97], con: 0.25, sat: 0.95, vig: 0.3, bloom: 0.05, grain: 0.03, ca: 1.6, sharp: 0.8, lift: 0.012 },
  }
}

export default function Shelf() {
  return <Photo id="shelf" make={make} flat={flat} tone="#54514a" />
}
const LOOK: Look = {
  scale: 0.8, spp: 3, amb: [0.3, 0.31, 0.3], reach: 0.05,
  sky: () => [0.012, 0.013, 0.014],
  alb: ({ m, p, l, h, n, u }, tex) => {
    if (m === 1) {
      const i = Math.floor(u)
      if (n[1] > 0.7) return [0.55, 0.49, 0.37]
      const t = n[2] < -0.5 ? Math.min(0.99, Math.max(0.01, l[0] / h[0] / 2 + 0.5)) : n[0] < 0 ? 0.03 : 0.97
      const c = tex[0]((i + t) / BOOKS.length, (l[1] + h[1]) / 0.24)
      // 书脊两侧往后收
      const k = (0.84 + 0.3 * fuzz(p[0] * 160, p[1] * 55, i)) * (n[2] < -0.5 ? 1 - 0.45 * Math.abs(l[0] / h[0]) ** 5 : 1)
      return [c[0] * k, c[1] * k, c[2] * k]
    }
    if (m === 3) return tex[1](l[0] / h[0] / 2 + 0.5, l[1] / h[1] / 2 + 0.5)
    return m === 2 ? [0.5, 0.51, 0.48] : [0.04, 0.04, 0.04]
  },
}
const flat = () => trace(make(), LOOK)
