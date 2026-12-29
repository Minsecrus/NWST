import { HEI, canvas, rng } from './paint'
import { blend, fuzz, trace, type Look } from './cpu'
import { Photo } from './photo'
import { Geo, type Shoot } from './trace'

/** 旧铝铭牌：冲压填黑漆的字，四角铆钉，划痕和氧化斑。红通道亮度，绿通道是否漆字，蓝通道粗糙度。 */
function plate() {
  const [c, x] = canvas(1280, 640)
  const r = rng(21)
  x.fillStyle = 'rgb(176,0,96)'
  x.fillRect(0, 0, 1280, 640)
  // 拉丝
  for (let i = 0; i < 2600; i++) {
    const v = 140 + r() * 70
    x.fillStyle = `rgba(${v},0,${80 + r() * 50},.16)`
    x.fillRect(r() * 1280 - 200, r() * 640, 200 + r() * 700, 1)
  }
  // 氧化发乌的斑
  for (let i = 0; i < 46; i++) {
    const a = r() * 1280
    const b = r() * 640
    const s = 20 + r() * 120
    const g = x.createRadialGradient(a, b, 0, a, b, s)
    g.addColorStop(0, `rgba(${90 + r() * 40},0,220,${0.1 + r() * 0.3})`)
    g.addColorStop(1, 'rgba(110,0,200,0)')
    x.fillStyle = g
    x.fillRect(a - s, b - s, s * 2, s * 2)
  }
  x.globalCompositeOperation = 'lighter'
  x.strokeStyle = 'rgb(0,255,0)'
  x.lineWidth = 7
  x.beginPath()
  x.roundRect(34, 34, 1212, 572, 26)
  x.stroke()
  x.fillStyle = 'rgb(0,255,0)'
  x.textAlign = 'center'
  x.textBaseline = 'middle'
  x.font = `700 86px ${HEI}`
  const t = '中区4号备用配电与排风亭'
  const w = [...t].map((ch) => (ch === '4' ? 62 : 90))
  let u = 640 - w.reduce((a, b) => a + b, 0) / 2
  ;[...t].forEach((ch, i) => {
    x.fillText(ch, u + w[i] / 2, 226 + (r() - 0.5) * 2)
    u += w[i]
  })
  x.font = '700 104px "Arial Narrow", Arial, "Helvetica Neue", Helvetica, sans-serif'
  x.fillText('GRID-M04 / D04-AUX', 640, 424)
  x.globalCompositeOperation = 'source-over'
  // 漆掉了一点
  for (let i = 0; i < 900; i++) {
    x.fillStyle = `rgba(150,0,140,${0.25 + r() * 0.5})`
    x.fillRect(80 + r() * 1120, 150 + r() * 330, 1 + r() * 4, 1 + r() * 2.5)
  }
  for (let i = 0; i < 26; i++) {
    x.strokeStyle = `rgba(225,0,60,${0.2 + r() * 0.35})`
    x.lineWidth = 0.8 + r() * 1.6
    const a = r() * 1280
    const b = r() * 640
    x.beginPath()
    x.moveTo(a, b)
    x.lineTo(a + (r() - 0.5) * 460, b + (r() - 0.5) * 120)
    x.stroke()
  }
  return c
}

const PLATE = { x: -0.17, y: 1.33, w: 0.68, h: 0.34 }

const GLSL = `
#define EXTRA
#define WARP
// 排风口的热气让背后的灯和树影发飘
vec2 warp(vec2 s){float m=smoothstep(-.42,-.6,s.x)*smoothstep(-.35,.1,s.y);float w=smoothstep(.12,.3,s.y)*(1.-smoothstep(.5,.62,s.y))*.12;
 vec2 d=vec2(fbm(vec3(s*vec2(17.,8.),3.))-.5,fbm(vec3(s*vec2(15.,7.),11.))-.5);return s+d*(.045*m+.014*w);}
vec3 sky(vec3 ro,vec3 rd,int b){
 float az=atan(rd.x,rd.z),h=rd.y;vec3 z=vec3(.17,.24,.40),e=vec3(.44,.42,.50),w=vec3(.71,.655,.66);
 float back=smoothstep(.1,-1.,dot(normalize(vec2(rd.x,rd.z)+1e-5),normalize(vec2(.35,1.))));
 vec3 c=mix(mix(e,w,back),z,smoothstep(-.02,.62,h));c*=.9+.25*fbm(vec3(rd.xz/(abs(h)+.25)*1.4,2.));
 if(b==0){float tl=.045+.075*fbm(vec3(az*7.,1.,0.))+.05*fbm(vec3(az*26.,4.,0.));float f=.55*fbm(vec3(az*34.,h*44.,3.))+.45*fbm(vec3(az*120.,h*130.,3.));f=smoothstep(.3,.7,f);
  float t=smoothstep(tl+.012,tl-.012,h+(f-.5)*.03);c=mix(c,vec3(.020,.032,.026)*(.35+1.5*f)+c*.035,t);
  }
 else if(h<0.)c*=.25;
 return c*1.05;}
float seg(vec3 ro,vec3 rd,vec3 a,vec3 b,float w0,float w1,out float k){vec3 u=b-a,w=ro-a;float B=dot(rd,u),C=dot(u,u),D=dot(rd,w),E=dot(u,w),q=C-B*B;
 k=clamp((E-B*D)/max(q,1e-7),0.,1.);vec3 p=a+u*k;float t=dot(p-ro,rd);vec3 d=ro+rd*t-p;return dot(d,d)<pow(mix(w0,w1,k),2.)&&t>0.?t:1e9;}
bool extra(vec3 ro,vec3 rd,inout float tm,out vec3 n,out int m,out vec3 l){
 const float H=.12;float t0=0.;bool hit=false;
 if(ro.y>H){if(rd.y>=-1e-4)return false;t0=(H-ro.y)/rd.y;}
 if(t0>tm)return false;
 float tg=rd.y<0.?-ro.y/rd.y:(H-ro.y)/max(rd.y,1e-5);bool gr=rd.y<0.;float te=min(tg,tm);
 const float S=.042;vec3 p=ro+rd*(t0+1e-5);vec2 c=floor(p.xz/S),st=sign(rd.xz),iv=1./(abs(rd.xz)+1e-7),sd=((c+max(st,0.))*S-p.xz)*st*iv;float t=t0;
 int N=t0>9.?4:14;
 for(int i=Z;i<N;i++){
  if(!(c.x*S>-.8&&c.x*S<.9&&c.y*S>-.04&&c.y*S<1.4)){
  float dn=.55+.75*vn(vec3(c*.13,5.));
  for(int j=Z;j<9;j++){vec2 h=h22(c*7.13+float(j)*vec2(3.7,11.1)),g=h22(c*3.31+float(j)*vec2(13.1,5.3)+40.);
   vec3 a=vec3((c.x+.12+.76*h.x)*S,0.,(c.y+.12+.76*h.y)*S);float nw=smoothstep(.22,0.,max(max(-.75-a.x,a.x-.95),max(-a.z,a.z-1.4)));float ht=min((.035+.05*g.x)*dn*(1.+.9*nw*g.y),.115);float an=h21(c+float(j)*1.7)*6.283;
   vec2 dr=vec2(cos(an),sin(an));vec3 q=a+vec3(dr.x*ht*.14,ht*.6,dr.y*ht*.14),e=a+vec3(dr.x*ht*.62,ht*(.92+.1*g.y),dr.y*ht*.62);
   float k,wd=.0014+.0009*g.y,tt=seg(ro,rd,a,q,wd,wd*.95,k);bool up=false;float t2,k2;t2=seg(ro,rd,q,e,wd*.95,.0002,k2);if(t2<tt){tt=t2;k=k2;up=true;}
   if(tt<tm&&tt<te+.02){tm=tt;hit=true;m=2;vec3 ax=normalize(up?e-q:q-a);vec3 s=normalize(vec3(-dr.y,.0,dr.x)+.6*vec3(g.x-.5,0.,g.y-.5));n=normalize(cross(ax,s));l=vec3(up?.6+.4*k:.6*k,h.x,g.y);}}}
  if(hit)break;
  if(sd.x<sd.y){t=t0+sd.x;sd.x+=S*iv.x;c.x+=st.x;}else{t=t0+sd.y;sd.y+=S*iv.y;c.y+=st.y;}
  if(t>te)break;}
 if(!hit&&gr&&tg<tm){tm=tg;n=vec3(0.,1.,0.);m=t0>9.||t<te?3:1;l=ro+rd*tg;hit=true;}
 return hit;}
void mat(int m,int id,vec3 p,vec3 l,vec3 h,vec3 rd,inout vec3 n,inout M o){
 if(m==1){o.alb=vec3(.05,.042,.03)*(.6+.8*fbm(p*30.));o.rough=1.;}
 else if(m==2){float dry=smoothstep(.72,.95,l.y);vec3 g=mix(vec3(.12,.19,.05),vec3(.2,.26,.075),l.z);g=mix(g,vec3(.24,.2,.1),dry*.8);
  float pt=fbm(vec3(p.xz*1.7,3.));g*=.7+.7*pt;o.alb=g*(.35+.85*l.x);o.rough=.55;o.spec=.03;}
 else if(m==3){float pt=fbm(vec3(p.xz*1.7,3.)),f=fbm(p*vec3(60.,1.,30.));o.alb=vec3(.11,.16,.05)*(.45+.6*f)*(.7+.7*pt);o.rough=1.;n=normalize(n+vec3(f-.5,0.,vn(p*50.)-.5)*.9);}
 else if(m==4){ // 水泥
  float a=fbm(p*2.1),b=fbm(p*9.),c=fbm(p*44.);vec3 k=mix(vec3(.40,.405,.40),vec3(.55,.555,.545),a);k*=.8+.28*b+.14*(c-.5);
  float side=gN.z<-.5?p.x:p.z;
  float dr=fbm(vec3(side*13.+fbm(p*3.)*1.6,p.y*1.5,1.+gN.x)),run=smoothstep(.5,.74,dr)*smoothstep(.5,1.75,p.y);k*=1.-.5*run;
  float un=smoothstep(1.16,1.1,p.y)*smoothstep(.55,1.1,p.y);float rust=smoothstep(.012,.0,abs(side+.485+.006*(b-.5)*4.))+smoothstep(.012,0.,abs(side-.145+.008*(b-.5)*4.));
  if(gN.z<-.5)k=mix(k,vec3(.30,.19,.11),clamp(rust,0.,1.)*un*.55);
  float ms=smoothstep(.5,.0,p.y)*smoothstep(.4,.62,fbm(p*5.));k=mix(k,vec3(.12,.15,.075),ms*.75);k*=1.-.45*smoothstep(.22,0.,p.y);
  float jy=abs(fract(p.y/.6+.18)-.5);k*=1.-.32*smoothstep(.4975,.4995,jy);
  float ck=abs(fbm(vec3(p.x*3.1,p.y*3.1,p.z*3.)+2.)-.5);k*=1.-.45*smoothstep(.0035,.0005,ck)*smoothstep(.45,.6,a);
  float pit=smoothstep(.8,.86,vn(p*150.))*smoothstep(.55,.85,vn(p*13.+3.));k*=1.-.55*pit;
  o.alb=k;o.rough=.92;n=bump(n,p,7.,.10);n=bump(n,p,60.,.26);}
 else if(m==5){ // 铝牌
  if(gN.z<-.5){vec3 t=T(uA,l.xy/h.xy*.5+.5).rgb;o.metal=1.;o.alb=vec3(.93,.93,.9)*lin(vec3(t.r));o.rough=.42+.5*t.b;
   float dirt=fbm(p*vec3(9.,5.,9.));o.alb*=.72+.5*dirt;if(t.g>.45){o.metal=0.;o.alb=vec3(.022);o.rough=.6;}else if(rnd()<.75*smoothstep(.5,.78,dirt)){o.metal=0.;o.alb=vec3(.34,.33,.31);}
   n=normalize(n+vec3((vn(p*vec3(3.,900.,1.))-.5)*.03,(vn(p*vec3(5.,1300.,1.))-.5)*.10,0.)+.05*vec3(fbm(p*7.)-.5,fbm(p*7.+9.)-.5,0.));}
  else{o.metal=1.;o.alb=vec3(.6);o.rough=.5;}}
 else if(m==6){float r=fbm(p*vec3(14.,60.,14.));o.alb=mix(vec3(.27,.30,.29),vec3(.17,.17,.155),smoothstep(.4,.62,r));float ru=smoothstep(.56,.66,fbm(p*23.));o.alb=mix(o.alb,vec3(.2,.1,.05),ru*.8);
  float du=gN.y>.3?.5:0.;o.alb=mix(o.alb,vec3(.3,.28,.24),du);o.rough=.6;n=bump(n,p,30.,.12);}
 else if(m==7){o.alb=vec3(.012);o.rough=1.;}
 else if(m==8){o.metal=1.;o.alb=vec3(.42,.36,.3);o.rough=.5;}
 else if(m==9){o.alb=vec3(.1);o.rough=.5;}
 else if(m==10){o.emi=vec3(46.,29.,13.);o.lit=1.;o.alb=vec3(.7);}
}`

function make(): Shoot {
  const g = new Geo()
  const lo = -0.75
  const hi = 0.95
  // 亭身：百叶窗是一个真的洞
  const L = { x0: -0.5, x1: 0.66, y0: 0.36, y1: 0.98 }
  const wall = (x0: number, x1: number, y0: number, y1: number) => g.box(4, [(x0 + x1) / 2, (y0 + y1) / 2, 0.06], [(x1 - x0) / 2, (y1 - y0) / 2, 0.06])
  wall(lo, L.x0, 0, 1.62)
  wall(L.x1, hi, 0, 1.62)
  wall(L.x0, L.x1, 0, L.y0)
  wall(L.x0, L.x1, L.y1, 1.62)
  g.box(4, [lo + 0.06, 0.81, 0.76], [0.06, 0.81, 0.64])
  g.box(4, [hi - 0.06, 0.81, 0.76], [0.06, 0.81, 0.64])
  g.box(7, [0.1, 0.8, 0.8], [0.7, 0.8, 0.01])
  g.box(4, [0.1, 1.685, 0.68], [0.97, 0.065, 0.8], [0, 0, 0], 0.012)
  // 百叶
  g.group()
  const w = (L.x1 - L.x0) / 2
  const cx = (L.x1 + L.x0) / 2
  g.box(6, [cx, L.y1 - 0.016, 0.02], [w, 0.016, 0.03], [0, 0, 0], 0.003)
  g.box(6, [cx, L.y0 + 0.016, 0.02], [w, 0.016, 0.03], [0, 0, 0], 0.003)
  g.box(6, [L.x0 + 0.016, 0.67, 0.02], [0.016, 0.31, 0.03], [0, 0, 0], 0.003)
  g.box(6, [L.x1 - 0.016, 0.67, 0.02], [0.016, 0.31, 0.03], [0, 0, 0], 0.003)
  g.box(6, [cx + 0.02, 0.67, 0.035], [0.012, 0.3, 0.02], [0, 0, 0], 0.003)
  const bent = [0, 0, 0.6, 0, -0.5, 0, 2.4, 0, 0, 0.8, 0]
  for (let i = 0; i < 11; i++) g.box(6, [cx, L.y0 + 0.055 + i * 0.0512, 0.04], [w - 0.03, 0.0016, 0.036], [-38 - (i % 3) * 1.4, 0, bent[i] * 0.4], 0.0012)
  // 铭牌
  g.group()
  g.at([PLATE.x, PLATE.y, -0.004], [0.8, 0, -0.7], () => {
    g.box(5, [0, 0, 0], [PLATE.w / 2, PLATE.h / 2, 0.003], [0, 0, 0], 0.0025)
    for (const a of [-1, 1]) for (const b of [-1, 1]) g.cap(8, [a * 0.323, b * 0.153, -0.001], [a * 0.323, b * 0.153, -0.004], 0.0058)
  })
  // 远处的路灯
  g.group()
  const lamps: [number, number][] = [[-9.4, 23], [-17.5, 34], [-7.2, 46]]
  for (const [x, z] of lamps) {
    g.cyl(9, [x, 0, z], [x, 4.3, z], 0.05)
    g.cap(10, [x - 0.13, 4.36, z], [x + 0.13, 4.36, z], 0.1)
  }
  return {
    w: 1040, h: 780, spp: 52, geo: g, tex: [plate], glsl: GLSL,
    lights: [
      { c: [-5.2, 4.4, -4.2], u: [0.3, 0, 0], v: [0, 0.1, 0.28], e: [58, 42, 27] },
      { c: [-9.4, 4.1, 23], u: [0.4, 0, 0], v: [0, 0, 0.4], e: [200, 126, 58] },
      { c: [-7.2, 4.1, 46], u: [0.4, 0, 0], v: [0, 0, 0.4], e: [200, 126, 58] },
    ],
    eye: [-0.62, 1.5, -1.44], look: [-0.3, 1.06, 0], fov: 69, roll: 1.9, aperture: 0.0042, focus: 1.5, barrel: 0.012, bounce: 4,
    post: { ev: 0.3, wb: [1.02, 1, 0.985], con: 0.3, sat: 0.94, vig: 0.4, bloom: 0.08, grain: 0.028, ca: 2.2, sharp: 0.75, lift: 0.012 },
  }
}

export default function Plate() {
  return <Photo id="plate" make={make} flat={flat} tone="#4b4e50" />
}
const EYE = 1.5
const LOOK: Look = {
  scale: 0.75, spp: 3, amb: [0.3, 0.31, 0.345], reach: 0.25,
  sky: (d) => {
    if (d[1] < -0.004) {
      const t = EYE / -d[1]
      const [x, z] = [d[0] * t, d[2] * t]
      const f = 0.35 + 1.1 * fuzz(x * 60, 1, z * 34) * (0.6 + 0.8 * fuzz(x * 1.7, 3, z * 1.7))
      return [0.028 * f, 0.04 * f, 0.02 * f]
    }
    const az = Math.atan2(d[0], d[2])
    const f = fuzz(az * 34, d[1] * 44, 3)
    if (d[1] < 0.05 + 0.09 * fuzz(az * 7, 1, 0) + (f - 0.5) * 0.03) return [0.02 + 0.03 * f, 0.03 + 0.045 * f, 0.026 + 0.034 * f]
    return [0.4, 0.42, 0.52]
  },
  alb: ({ m, p, l, h, n }, tex, e) => {
    if (m === 5) {
      if (n[2] > -0.5) return [0.4, 0.4, 0.38]
      const t = tex[0](l[0] / h[0] / 2 + 0.5, l[1] / h[1] / 2 + 0.5)
      const v = t[1] > 0.2 ? 0.02 : 0.12 + t[0] * 0.42 * (0.6 + 0.7 * fuzz(p[0] * 9, p[1] * 5, 1))
      return [v, v * 0.97, v * 0.9]
    }
    if (m === 6) {
      const v = 0.2 + 0.14 * fuzz(p[0] * 14, p[1] * 60, 2)
      return blend([v, v * 1.03, v], [0.17, 0.105, 0.07], (fuzz(p[0] * 23, p[1] * 23, 7) - 0.52) * 6)
    }
    if (m === 4) {
      const f = 0.36 + 0.2 * fuzz(p[0] * 2.1, p[1] * 2.1, p[2]) + 0.1 * fuzz(p[0] * 40, p[1] * 40, p[2] * 40)
      const run = Math.max(0, Math.min(1, (fuzz(p[0] * 13, p[1] * 1.5, 1) - 0.5) * 5)) * Math.min(1, p[1] / 1.5)
      const v = f * (1 - 0.4 * run) * (0.6 + 0.4 * Math.min(1, p[1] / 0.3))
      return [v, v, v * 0.97]
    }
    if (m === 10) e[0] = 46, e[1] = 29, e[2] = 13
    return m === 7 ? [0.01, 0.01, 0.01] : [0.12, 0.12, 0.12]
  },
}
const flat = () => trace(make(), LOOK)
