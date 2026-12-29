import { canvas, hand, rng } from './paint'
import { Photo } from './photo'
import { Geo, nap, type Shoot } from './trace'

const TYPE = 'STSong, "华文宋体", "Songti SC", "Noto Serif SC", "Noto Serif CJK SC", SimSun, serif'
const PW = 1400
const PH = 1930
const EM = 37
const COLS = 26
const PITCH = 57

const LEFT = [
  '上一节所举的水箱，水位的高低由浮子带动阀门来改变。浮子升起，阀门关小；浮子落下，阀门开大。看管的人可以走开，水位仍旧停留在规定的地方，不论用水的一方取去多少。',
  '同样的道理也见于其他场合。司炉根据压力表增减煤量，舵手根据罗盘转动舵轮，医生根据体温决定用药的分量。做法各不相同，然而都包含三件事：先量出现在的情形，再与所要求的情形相比较，然后依照两者的差别去行动。',
  '凡能完成这三件事的装置，不论是由人、由机械还是由电路构成，都称为调节器。被它所支配的部分，称为对象。对象所受到的种种外来作用，凡不出自调节器的，一概称为扰动。',
  '扰动有时来得缓慢，例如季节的变化；有时来得突然，例如负载的切断。好的调节器对于二者都应当有所准备，但两方面的要求往往互相抵触，设计时只能权衡轻重，不能求其全备。',
  '试考察一只恒温箱。箱内的温度计把温度变成电流，电流与给定的数值相比，其差数经放大后送入加热丝。箱温愈低，差数愈大，加热愈猛。这样，当箱温与给定值',
]
const P1 = '的偏差愈大，调节器送出的修正也愈大；偏差消失，修正随之停止。这里并不需要调节器预先知道扰动从何而来，它只须知道结果与目标相差多少。'
const P2 = '把上面的例子画成图2.3的样子，就可以看出它与开环装置的区别。在开环装置中，命令由左向右传送，一去不返；而在这里，对象的输出又被送回入口，与给定值相比较，得出的差数再去推动对象。信号沿着一条闭合的路线循环不已，这样的路线称为反馈回路。'
const P3 = '倘若回送的信号使偏差减小，便称为负反馈；倘若使偏差加大，则称为正反馈。离心调速器以及人体维持体温的机能，都属于前一类。后一类回路往往趋于极端，或者发散，或者停在某一端点上不再返回。'
const P4 = '应当注意，量测本身总要从对象取走一点什么，也总要费去一点时间。仪器愈精，这种影响愈小，但不会等于零。在大多数工程问题里，这一差别可以略去不计，观测者被当作站在回路之外的人。'
const P5 = '下一节将说明，当回路中存在延迟时，同样的修正可能来得太晚，使系统在目标附近来回摆动。'

async function pages() {
  const [c, x] = canvas(PW * 2, PH)
  const r = rng(1965)
  x.fillStyle = '#fff'
  x.fillRect(0, 0, PW * 2, PH)
  x.textBaseline = 'alphabetic'
  const glyph = (ch: string, a: number, b: number, size = EM) => {
    // 铅字：深浅不一，略有高低，边缘洇开
    const v = 26 + r() * 34 + (r() < 0.03 ? 46 : 0)
    x.fillStyle = x.strokeStyle = `rgb(${v},${v},${v + 3})`
    x.lineWidth = 0.7 + r() * 0.8
    x.font = `${size}px ${TYPE}`
    const w = x.measureText(ch).width
    const px = a + (size - w) / 2 + (r() - 0.5) * 1.3
    const py = b + (r() - 0.5) * 1.6
    x.fillText(ch, px, py)
    x.strokeText(ch, px, py)
  }
  const para = (t: string, ox: number, y: number, indent: boolean) => {
    let col = indent ? 2 : 0
    const marks: [string, number, number][] = []
    for (const ch of t) {
      if (col >= COLS && !'，。；、：'.includes(ch)) {
        col = 0
        y += PITCH
      }
      if (/[\d.]/.test(ch)) {
        glyph(ch, ox + (col - 0.24) * EM, y)
        col += ch === '.' ? 0.3 : 0.5
      } else {
        glyph(ch, ox + col * EM, y)
        col += 1
      }
      marks.push([ch, ox + col * EM, y])
    }
    return { y: y + PITCH, marks }
  }
  // 左页只露出右半边
  const lx = 262
  let y = 190
  for (const t of LEFT) {
    y = para(t, lx, y, true).y
    await nap(0)
  }
  // 右页
  const ox = PW + 168
  y = para(P1, ox, 190, false).y
  await nap(0)
  y += 34
  ;[...'§2.5'].forEach((ch, i) => glyph(ch, ox + 262 + [0, 34, 52, 64][i], y, 40))
  ;[...'闭合的回路'].forEach((ch, i) => glyph(ch, ox + 400 + i * 48, y, 42))
  y += PITCH + 26
  y = para(P2, ox, y, true).y
  await nap(0)
  // 图 2.3
  const fy = y + 62
  x.strokeStyle = '#2c2c2e'
  x.lineWidth = 3
  const line = (...p: number[]) => {
    x.beginPath()
    x.moveTo(p[0], p[1])
    for (let i = 2; i < p.length; i += 2) x.lineTo(p[i] + (r() - 0.5), p[i + 1] + (r() - 0.5))
    x.stroke()
  }
  const arrow = (a: number, b: number, dx: number, dy: number) => {
    x.fillStyle = '#2c2c2e'
    x.beginPath()
    x.moveTo(a, b)
    x.lineTo(a - dx * 17 - dy * 6, b - dy * 17 - dx * 6)
    x.lineTo(a - dx * 17 + dy * 6, b - dy * 17 + dx * 6)
    x.fill()
  }
  const label = (t: string, a: number, b: number) => [...t].forEach((ch, i) => glyph(ch, a + i * 31, b, 30))
  label('给定值', ox + 36, fy - 14)
  line(ox + 40, fy, ox + 208, fy)
  arrow(ox + 210, fy, 1, 0)
  x.beginPath()
  x.arc(ox + 236, fy, 25, 0, 7)
  x.stroke()
  line(ox + 219, fy - 17, ox + 253, fy + 17)
  line(ox + 219, fy + 17, ox + 253, fy - 17)
  line(ox + 262, fy, ox + 340, fy)
  arrow(ox + 342, fy, 1, 0)
  x.strokeRect(ox + 343, fy - 38, 156, 76)
  label('调节器', ox + 374, fy + 11)
  line(ox + 499, fy, ox + 588, fy)
  arrow(ox + 590, fy, 1, 0)
  x.strokeRect(ox + 591, fy - 38, 140, 76)
  label('对象', ox + 630, fy + 11)
  line(ox + 731, fy, ox + 930, fy)
  arrow(ox + 932, fy, 1, 0)
  label('输出', ox + 858, fy - 14)
  line(ox + 800, fy, ox + 800, fy + 108, ox + 594, fy + 108)
  arrow(ox + 592, fy + 108, -1, 0)
  x.strokeRect(ox + 450, fy + 78, 140, 60)
  label('量测', ox + 489, fy + 119)
  line(ox + 450, fy + 108, ox + 236, fy + 108, ox + 236, fy + 30)
  arrow(ox + 236, fy + 27, 0, -1)
  ;[...'图2.3'].forEach((ch, i) => glyph(ch, ox + 352 + [0, 32, 48, 58][i], fy + 190, 31))
  ;[...'反馈回路'].forEach((ch, i) => glyph(ch, ox + 466 + i * 32, fy + 190, 31))
  y = fy + 190 + PITCH + 18
  y = para(P3, ox, y, true).y
  await nap(0)
  const p4 = para(P4, ox, y, true)
  y = para(P5, ox, p4.y, true).y
  ;[...'19'].forEach((ch, i) => glyph(ch, ox + COLS * EM - 54 + i * 17, PH - 118, 35))
  await nap(0)
  // 背面透过来的字
  const [ghost, q] = canvas(PW * 2, PH)
  q.translate(PW * 2, 0)
  q.scale(-1, 1)
  q.drawImage(c, 6, 9)
  x.globalCompositeOperation = 'multiply'
  x.globalAlpha = 0.07
  x.drawImage(ghost, 0, 0)
  x.globalAlpha = 1
  x.globalCompositeOperation = 'source-over'
  await nap(0)
  // 铅笔
  const lead = (dark: number, wd: number) => (px: number, py: number, p: number, k: () => number) => {
    for (let i = 0; i < 3; i++) {
      if (k() < 0.24) continue
      const w = wd * (0.55 + 0.6 * p)
      const v = 104 - dark * 30 * p
      x.fillStyle = `rgba(${v},${v},${v + 6},${0.1 + 0.24 * p})`
      x.beginPath()
      x.arc(px + (k() - 0.5) * w * 0.9, py + (k() - 0.5) * w * 0.9, w * (0.25 + k() * 0.3), 0, 7)
      x.fill()
    }
  }
  // “观测者被当作站在回路之外的人”底下一道线
  const from = p4.marks.length - 15
  const rows = new Map<number, [number, number]>()
  p4.marks.slice(from, -1).forEach(([, a, b]) => {
    const o = rows.get(b)
    rows.set(b, [Math.min(o?.[0] ?? 1e9, a - EM), Math.max(o?.[1] ?? 0, a)])
  })
  const pen = lead(0.9, 3)
  let last: [number, number] = [0, 0]
  rows.forEach(([a, b], ry) => {
    let w = 0
    for (let u = a - 4; u < b + 5; u += 0.9) {
      w += (r() - 0.5) * 0.35
      w *= 0.985
      pen(u, ry + 13 + w + Math.sin(u / 90) * 1.6, 0.75, r)
    }
    last = [b, ry]
  })
  const nx = ox + COLS * EM + 34
  const ny = last[1] - 236
  const w = lead(1, 3.7)
  hand('若观测者', { x: nx, y: ny, size: 53, gap: -1, seed: 41, slope: -2.2, wild: 1.15 }, w)
  hand('自己也在', { x: nx + 5, y: ny + 68, size: 52, gap: 0, seed: 45, slope: -2.6, wild: 1.15 }, w)
  hand('回路里？', { x: nx - 1, y: ny + 135, size: 54, gap: -1, seed: 43, slope: -2, wild: 1.15 }, w)
  return c
}

const GLSL = `
#define EXTRA
const vec2 SZ=vec2(.1345,.093);
float hh(vec2 q){float a=abs(q.x),s=q.x>0.?1.:.86;float d=1.-exp(-a/.0105);float r=clamp(a/SZ.x,0.,1.);
 return (.0125*d*s+.0045*sin(r*3.14)*(1.+.35*q.y/SZ.y)-.0035*r*r)+.0035*pow(r,5.)*smoothstep(-.3,-1.,q.y/SZ.y)*step(0.,q.x)+.0003*sin(q.y*70.+q.x*30.)*r;}
bool extra(vec3 ro,vec3 rd,inout float tm,out vec3 n,out int m,out vec3 l){n=vec3(0.,1.,0.);m=1;l=vec3(0.);bool ok=false;
 vec3 c=vec3(0.,.0105,0.),h=vec3(SZ.x,.0105,SZ.y),k=1./rd,a=(c-h-ro)*k,b=(c+h-ro)*k,mn=min(a,b),mx=max(a,b);
 float s=max(max(mn.x,mn.y),max(mn.z,0.)),e=min(min(mx.x,mx.y),min(mx.z,tm));
 if(s<e){vec3 p=ro+rd*(s+1e-6);float pd=p.y-hh(p.xz),dt=(e-s)/22.,t=s,d=pd;
  if(pd<0.){if(s>1e-6){ok=true;tm=s;m=2;n=mn.x>mn.z?vec3(-sign(rd.x),0.,0.):vec3(0.,0.,-sign(rd.z));l=p;}}
  else{for(int i=Z;i<22;i++){if(d>=0.){pd=d;t+=dt;p=ro+rd*t;d=p.y-hh(p.xz);}}
   if(d<0.){ok=true;t-=dt*(1.-pd/(pd-d));p=ro+rd*t;tm=t;l=p;float o=.0004;
    n=normalize(vec3(hh(p.xz-vec2(o,0.))-hh(p.xz+vec2(o,0.)),2.*o,hh(p.xz-vec2(0.,o))-hh(p.xz+vec2(0.,o))));}}}
 return ok;}
vec3 sky(vec3 ro,vec3 rd,int b){return mix(vec3(.10,.095,.085),vec3(.34,.33,.31),smoothstep(-.4,.9,rd.y-.5*rd.x))*.9;}
void mat(int m,int id,vec3 p,vec3 l,vec3 h,vec3 rd,inout vec3 n,inout M o){
 if(m==1){float a=abs(l.x),ex=a+.0052*(1.-exp(-a/.006));vec2 uv=vec2(.5+.5*sign(l.x)*ex/(SZ.x+.0052),l.z/SZ.y*.5+.5);
  vec3 t=lin(T(uA,uv).rgb);vec3 q=vec3(l.x,l.z,sign(l.x));float f=fbm(q*38.),g=fbm(q*420.),r=vn(q*vec3(2600.,900.,1.));
  vec3 pa=mix(vec3(.80,.715,.545),vec3(.72,.60,.40),smoothstep(.35,.75,f)*.6);
  float ed=min(min(SZ.x-a,SZ.y-abs(l.z)),.05);float br=smoothstep(.026,0.,ed+(f-.5)*.018);pa=mix(pa,vec3(.55,.40,.22),br*.62);pa*=1.-.22*smoothstep(.02,0.,a);
  float sp=smoothstep(.70,.86,vn(q*520.+7.))*smoothstep(.45,.8,fbm(q*34.+3.));pa=mix(pa,vec3(.50,.33,.17),sp*.42);
  float wt=abs(fbm(q*11.+5.)-.56);pa*=1.-.09*smoothstep(.02,0.,wt);
  pa*=.93+.09*g+.05*r;o.alb=pa*t;o.rough=.95;o.spec=.02;n=normalize(n+vec3(fbm(q*90.)-.5,0.,fbm(q*90.+9.)-.5)*.10+vec3(vn(q*1300.)-.5,0.,vn(q*1300.+5.)-.5)*.10);}
 else if(m==2){float s=vn(vec3(l.y*5200.,(l.x+l.z)*25.,1.));o.alb=mix(vec3(.45,.33,.19),vec3(.72,.60,.42),s);o.rough=1.;}
 else if(m==3){float w=vn(p*vec3(1900.,1.,1900.));o.alb=vec3(.10,.13,.12)*(.6+.8*w);o.rough=.8;}
 else if(m==4){float g=fbm(vec3(p.x*7.+fbm(p*5.)*1.1,p.z*95.,1.));o.alb=mix(vec3(.30,.185,.10),vec3(.46,.31,.18),g)*.85;o.rough=.32;o.spec=.045;n=normalize(n+vec3(fbm(p*40.)-.5,0.,fbm(p*40.+3.)-.5)*.05);}
}`

function make(): Shoot {
  const g = new Geo()
  g.box(3, [0, -0.0014, 0], [0.1385, 0.0014, 0.0965], [0, 0, 0], 0.001)
  g.box(4, [0, -0.02, 0], [1, 0.0172, 1])
  return {
    w: 840, h: 1120, spp: 72, geo: g, tex: [pages], glsl: GLSL,
    lights: [{ c: [-0.62, 0.62, 0.42], u: [0.18, 0, 0.26], v: [0.2, 0.2, -0.14], e: [7.4, 7.1, 6.5] }],
    eye: [0.0555, 0.262, -0.066], look: [0.0605, 0.008, -0.006], fov: 36, roll: 0, aperture: 0.0016, focus: 0.252, barrel: 0.02, bounce: 4,
    post: { ev: 0.75, wb: [0.99, 1, 1.02], con: 0.22, sat: 0.92, vig: 0.4, bloom: 0.04, grain: 0.026, ca: 1.4, sharp: 0.7, lift: 0.014 },
  }
}

export default function BookPage() {
  return <Photo id="bookpage" make={make} flat={flat} tone="#a5916c" />
}
async function flat() {
  const [c, x] = canvas(840, 1120)
  x.fillStyle = '#d8c59c'
  x.fillRect(0, 0, 840, 1120)
  x.globalCompositeOperation = 'multiply'
  x.drawImage(await pages(), PW, 0, PW, PH, 14, 0, 812, 1120)
  return c
}
