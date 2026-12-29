import { useEffect, useRef } from 'react'
import { fuzz, trace, type Look } from './cpu'
import { HEI, canvas, hand, rng } from './paint'
import { sit, stand } from './people'
import { Geo, project, shoot, type Light, type Shoot, type V3 } from './trace'

export type CamFrame = 'empty' | 'enter' | 'seated' | 'last2014' | 'dark'

const W = 480
const H = 360
const M = { wall: 1, floor: 2, ceil: 3, desk: 4, steel: 5, crt: 6, glass: 7, board: 8, wood: 9, seat: 10, tube: 11, rack: 12, lamp: 13, count: 14, breaker: 15, lever: 16, iron: 17, hair: 18, skin: 19, dark: 20, jeans: 21, shoe: 22, light: 23, mid: 24, paper: 25, black: 26, shaft: 27 }

const CAMERA = { eye: [-2.12, 2.36, 0.16] as V3, look: [-0.24, 1.22, 3.1] as V3, fov: 79, roll: -1.2, barrel: 0.07 }
const COUNTER = { x: 1.91, y: 1.93, z: 4.13, w: 1.12, h: 0.52 }

function board() {
  const [c, x] = canvas(1200, 580)
  const r = rng(7)
  x.fillStyle = '#26302b'
  x.fillRect(0, 0, 1200, 580)
  for (let i = 0; i < 260; i++) {
    x.strokeStyle = `rgba(190,200,190,${0.012 + r() * 0.03})`
    x.lineWidth = 20 + r() * 60
    x.beginPath()
    const a = r() * 1200
    const b = r() * 580
    x.moveTo(a, b)
    x.quadraticCurveTo(a + 120 * (r() - 0.5), b + 60 * (r() - 0.5), a + 300 * (r() - 0.5), b + 90 * (r() - 0.5))
    x.stroke()
  }
  const chalk = (px: number, py: number, p: number, q: () => number) => {
    for (let i = 0; i < 5; i++) {
      x.fillStyle = `rgba(240,242,232,${0.35 + q() * 0.5})`
      const w = 4 + 5.5 * p
      x.fillRect(px + (q() - 0.5) * w, py + (q() - 0.5) * w, 1.5 + q() * 3.5, 1.5 + q() * 3.5)
    }
  }
  hand('第一课：', { x: 70, y: 86, size: 128, gap: 6, seed: 11, slope: -2 }, chalk)
  hand('屏幕上的，先别信。', { x: 74, y: 300, size: 126, gap: 2, seed: 12, slope: -2 }, chalk)
  return c
}

function screen() {
  const [c, x] = canvas(256, 200)
  const r = rng(3)
  x.fillStyle = '#20262a'
  x.fillRect(0, 0, 256, 200)
  x.fillStyle = '#e6efe9'
  for (let i = 0; i < 9; i++) x.fillRect(16, 18 + i * 17, 30 + r() * (i % 3 === 2 ? 60 : 180), 6)
  x.fillRect(16, 176, 10, 9)
  return c
}

const GLSL = `
vec3 sky(vec3 ro,vec3 rd,int b){return vec3(.0);}
void mat(int m,int id,vec3 p,vec3 l,vec3 h,vec3 rd,inout vec3 n,inout M o){
 if(m==1){float s=fbm(p*vec3(1.1,.7,1.1)),f=fbm(p*9.);vec3 up=vec3(.70,.70,.66)*(.82+.26*s),lo=vec3(.30,.36,.33)*(.85+.3*s);
  float y=p.y-1.12;o.alb=y>0.?up:lo;if(abs(y)<.012)o.alb=vec3(.16);
  float drip=smoothstep(.52,.75,fbm(vec3(p.x*3.+p.z*3.,p.y*.35,2.)))*smoothstep(1.2,2.5,p.y);o.alb*=1.-.45*drip;
  o.alb*=.9+.2*f;o.alb*=1.-.4*smoothstep(.18,0.,p.y);float pe=smoothstep(.66,.68,fbm(p*2.3+4.));o.alb=mix(o.alb,vec3(.55,.54,.5),pe*step(p.y,1.6)*.8);
  o.rough=y>0.?.9:.35;n=bump(n,p,14.,.12);}
 else if(m==2){vec2 q=p.xz/.6;vec2 c=abs(fract(q)-.5);float g=smoothstep(.485,.495,max(c.x,c.y));float t=h21(floor(q));
  float s=fbm(p*2.2),d=fbm(p*vec3(26.));o.alb=vec3(.36,.355,.335)*(.86+.12*t+.18*(d-.5))*(.6+.75*s);o.alb*=1.-.5*g;o.rough=.28+.4*s;o.spec=.05;}
 else if(m==3){o.alb=vec3(.62)*(.75+.4*fbm(p*1.4));float w=smoothstep(.55,.62,fbm(p*1.1+9.));o.alb*=1.-.35*w;o.rough=.95;}
 else if(m==4){o.alb=mix(vec3(.42,.33,.24),vec3(.5,.41,.31),fbm(p*vec3(3.,20.,34.)))*.9;o.rough=.4;}
 else if(m==5){o.alb=vec3(.23,.24,.24)*(.85+.3*fbm(p*5.));o.rough=.45;o.spec=.06;}
 else if(m==6){o.alb=vec3(.56,.53,.45)*(.88+.2*fbm(p*7.));if(l.y>h.y*.6&&abs(gN.y)<.5)o.alb*=.96;if(abs(gN.y)>.5){float v=step(.5,fract(l.x*42.));o.alb*=mix(1.,.45,v*step(abs(l.x),h.x*.7)*step(abs(l.z),h.z*.6));}o.rough=.55;}
 else if(m==7){vec2 uv=l.xy/h.xy*.5+.5;o.alb=vec3(.035);o.rough=.07;o.spec=.06;n=normalize(n+vec3(l.x*.9,l.y*.9,0.));
  if(uK.z>0.&&gN.z<-.5){float vg=1.-.35*dot(uv-.5,uv-.5)*3.;o.emi=lin(T(uB,uv).rgb)*vec3(.9,1.05,1.)*uK.z*vg;}}
 else if(m==8){o.alb=vec3(.1);if(gN.z<-.5)o.alb=lin(T(uA,l.xy/h.xy*.5+.5).rgb);o.rough=.75;}
 else if(m==9){o.alb=vec3(.34,.25,.16)*(.7+.6*fbm(p*vec3(4.,30.,4.)));o.rough=.5;}
 else if(m==10){o.alb=vec3(.16,.2,.26)*(.8+.4*fbm(p*18.));o.rough=.6;}
 else if(m==11){o.alb=vec3(.6);o.metal=1.;o.rough=.3;}
 else if(m==12){float y=(l.y+h.y)/.0889;float u=fract(y),i=floor(y);float k=h11(i*3.7+floor(p.x*1.6));o.alb=vec3(.055);o.rough=.4;
  if(gN.z<-.5&&abs(l.x)<h.x-.045){float hx=l.x+h.x;if(k>.3){o.alb=vec3(k>.72?.34:.14)*(1.-.75*step(.9,u));
    if(k<.72){float c=step(.45,fract(hx*70.))*step(.25,u)*step(u,.7);o.alb*=1.-.75*c;}}
   else o.alb=vec3(.018);
   if(uK.y<=0.){vec2 q=vec2(l.x+h.x-.07,l.y-.52);if(p.x>-1.9)o.emi=vec3(.45,1.,.6)*30.*step(length(q),.011);}
   else if(k>.45){float s=0.;for(int j=Z;j<3;j++){vec2 q=vec2(hx-.07-float(j)*.028,(u-.5)*.0889);s=max(s,step(length(q),.006)*step(.62,h11(i*1.7+float(j)*9.+floor(p.x*1.6))));}o.emi=vec3(.5,.95,.6)*uK.x*s;}}}
 else if(m==13){o.emi=vec3(1.,1.02,.98)*uK.y;o.lit=1.;o.alb=vec3(.85);}
 else if(m==14){o.alb=vec3(.02);o.rough=.35;}
 else if(m==15){o.alb=vec3(.42,.44,.42)*(.85+.25*fbm(p*6.));o.rough=.4;o.spec=.05;if(gN.x<-.5){float e=max(abs(l.y)/h.y,abs(l.z)/h.z);if(abs(e-.9)<.012)o.alb*=.3;
   vec2 q=vec2(l.z,l.y-h.y*.45);if(abs(q.x)<.09&&abs(q.y)<.05)o.alb=vec3(.7,.68,.62);}}
 else if(m==16){o.alb=vec3(.42,.05,.03);o.rough=.35;}
 else if(m==17){o.alb=mix(vec3(.13,.13,.125),vec3(.2,.13,.09),smoothstep(.45,.7,fbm(p*8.)));o.rough=.5;o.spec=.05;}
 else if(m==18){o.alb=vec3(.014,.012,.011);o.rough=.42;o.spec=.05;n=normalize(n+.35*(vec3(vn(p*vec3(260.,30.,260.)),vn(p*vec3(260.,30.,260.)+9.),vn(p*vec3(240.,30.,240.)+5.))-.5));}
 else if(m==19){o.alb=vec3(.5,.33,.25);o.rough=.55;}
 else if(m==20){o.alb=vec3(.045,.05,.06);o.rough=.9;n=bump(n,p,11.,.55);}
 else if(m==21){o.alb=vec3(.07,.09,.14);o.rough=.9;n=bump(n,p,13.,.5);}
 else if(m==22){o.alb=vec3(.3);o.rough=.6;}
 else if(m==23){o.alb=vec3(.52,.51,.48);o.rough=.9;n=bump(n,p,10.,.55);}
 else if(m==24){o.alb=vec3(.2,.23,.22);o.rough=.9;n=bump(n,p,10.,.55);}
 else if(m==25){o.alb=vec3(.72);o.rough=.9;}
 else if(m==26){o.alb=vec3(.03);o.rough=.5;}
 else if(m==27){o.alb=vec3(.3)*(.6+.6*fbm(p*6.));o.rough=.9;}
}`

/** 三把椅子没归位的样子：中心位置与朝向 */
const CHAIRS: [number, number, number][] = [[-0.66, 1.86, 24], [0.26, 1.62, -17], [1.12, 1.92, 41]]
const DESKS = [-0.52, 0.38, 1.28]

function chair(g: Geo, x: number, z: number, yaw: number) {
  g.group().at([x, 0, z], [0, yaw, 0], () => {
    g.box(M.seat, [0, 0.45, 0], [0.205, 0.018, 0.2], [0, 0, 0], 0.012)
    g.box(M.seat, [0, 0.78, -0.225], [0.2, 0.115, 0.012], [-9, 0, 0], 0.01)
    for (const a of [-1, 1]) {
      g.cyl(M.tube, [a * 0.19, 0, -0.23], [a * 0.19, 0.44, -0.18], 0.011)
      g.cyl(M.tube, [a * 0.19, 0.44, -0.18], [a * 0.185, 0.88, -0.235], 0.011)
      g.cyl(M.tube, [a * 0.19, 0, 0.21], [a * 0.19, 0.44, 0.17], 0.011)
      g.cyl(M.tube, [a * 0.19, 0.43, -0.18], [a * 0.19, 0.43, 0.17], 0.009)
    }
  })
}

function room(f: CamFrame): Shoot {
  const g = new Geo()
  const on = f !== 'dark'
  const X = 2.5
  const Z = 4.2
  // 围护
  g.box(M.wall, [0, 1.3, Z + 0.1], [X + 0.2, 1.5, 0.1])
  g.box(M.wall, [X + 0.1, 1.3, 2], [0.1, 1.5, 2.4])
  g.box(M.wall, [-X - 0.1, 1.3, 2], [0.1, 1.5, 2.4])
  g.box(M.wall, [0, 1.3, -0.2], [X + 0.2, 1.5, 0.1])
  g.box(M.floor, [0, -0.05, 2], [X + 0.2, 0.05, 2.4])
  // 顶棚留出检修口
  g.box(M.ceil, [0.36, 2.6, 2], [2.14, 0.05, 2.4])
  g.box(M.ceil, [-2.15, 2.6, 0.65], [0.38, 0.05, 0.75])
  g.box(M.ceil, [-2.15, 2.6, 3.2], [0.38, 0.05, 1.12])
  g.group()
  g.box(M.shaft, [-1.75, 3.2, 1.74], [0.03, 0.62, 0.36])
  g.box(M.shaft, [-2.52, 3.2, 1.74], [0.03, 0.62, 0.36])
  g.box(M.shaft, [-2.14, 3.2, 2.1], [0.4, 0.62, 0.03])
  g.box(M.shaft, [-2.14, 3.2, 1.38], [0.4, 0.62, 0.03])
  g.box(M.black, [-2.14, 3.8, 1.74], [0.4, 0.03, 0.4])
  // 铁梯
  for (const x of [-2.4, -2.04]) g.box(M.iron, [x, 1.75, 1.98], [0.022, 1.75, 0.007])
  for (let i = 0; i < 12; i++) g.cyl(M.iron, [-2.4, 0.25 + i * 0.28, 1.98], [-2.04, 0.25 + i * 0.28, 1.98], 0.0105)
  // 黑板、线管、风管
  g.group()
  g.box(M.board, [0.08, 1.62, Z - 0.02], [1.14, 0.56, 0.012])
  g.box(M.wood, [0.08, 2.195, Z - 0.025], [1.18, 0.02, 0.025])
  g.box(M.wood, [0.08, 1.04, Z - 0.04], [1.18, 0.02, 0.045])
  g.box(M.wood, [-1.08, 1.62, Z - 0.025], [0.02, 0.6, 0.025])
  g.box(M.wood, [1.24, 1.62, Z - 0.025], [0.02, 0.6, 0.025])
  g.box(M.paper, [0.6, 1.05, Z - 0.06], [0.05, 0.012, 0.02], [0, 14, 0])
  g.box(M.count, [COUNTER.x, COUNTER.y, COUNTER.z + 0.035], [COUNTER.w / 2, COUNTER.h / 2, 0.033], [0, 0, 0], 0.008)
  g.cyl(M.iron, [COUNTER.x + 0.2, 2.2, Z - 0.02], [COUNTER.x + 0.2, 2.56, Z - 0.02], 0.012)
  g.cyl(M.iron, [-2.4, 2.46, Z - 0.03], [2.5, 2.46, Z - 0.03], 0.014)
  g.group()
  g.cyl(M.steel, [2.26, 2.3, -0.1], [2.26, 2.3, 4.2], 0.13)
  g.cyl(M.steel, [2.26, 2.3, 2.1], [2.26, 2.3, 2.14], 0.145)
  g.cyl(M.steel, [2.26, 2.3, 3.3], [2.26, 2.3, 3.34], 0.145)
  // 总闸
  g.group()
  g.box(M.breaker, [2.42, 1.5, 2.44], [0.08, 0.37, 0.25], [0, 0, 0], 0.008)
  g.cyl(M.iron, [2.45, 1.87, 2.36], [2.45, 2.56, 2.36], 0.014)
  g.cyl(M.iron, [2.45, 1.87, 2.46], [2.45, 2.56, 2.46], 0.014)
  g.cyl(M.iron, [2.45, 0, 2.54], [2.45, 1.14, 2.54], 0.014)
  const up = on ? 1 : -1
  g.cyl(M.iron, [2.33, 1.42, 2.3], [2.21, 1.42 + 0.1 * up, 2.3], 0.012)
  g.cap(M.lever, [2.205, 1.42 + 0.105 * up, 2.23], [2.205, 1.42 + 0.105 * up, 2.37], 0.017)
  // 机柜
  g.group()
  for (const x of [-2.18, -1.56]) {
    g.box(M.rack, [x, 1.02, 3.75], [0.3, 0.98, 0.42], [0, 0, 0], 0.006)
    g.box(M.steel, [x - 0.29, 1.02, 3.325], [0.018, 0.98, 0.012])
    g.box(M.steel, [x + 0.29, 1.02, 3.325], [0.018, 0.98, 0.012])
    g.box(M.steel, [x, 1.99, 3.325], [0.3, 0.03, 0.014])
  }
  g.box(M.paper, [-2.2, 2.06, 3.6], [0.16, 0.05, 0.12], [0, 12, 0])
  // 灯管
  g.group()
  for (const [x, z] of [[-0.5, 1.5], [0.75, 3.05]]) {
    g.box(M.paper, [x, 2.515, z], [0.62, 0.03, 0.04])
    g.cyl(M.lamp, [x - 0.59, 2.462, z], [x + 0.59, 2.462, z], 0.013)
  }
  // 桌子与显示器
  DESKS.forEach((x, i) => {
    g.group()
    g.box(M.desk, [x, 0.735, 2.72], [0.445, 0.014, 0.33], [0, 0, 0], 0.004)
    g.box(M.steel, [x, 0.52, 3.0], [0.42, 0.2, 0.008])
    for (const a of [-0.42, 0.42]) {
      g.box(M.steel, [x + a, 0.36, 2.44], [0.014, 0.36, 0.014])
      g.box(M.steel, [x + a, 0.36, 3.0], [0.014, 0.36, 0.014])
    }
    g.group()
    g.at([x + [0.02, -0.03, 0.03][i], 0.75, 2.82], [0, [7, -4, -10][i], 0], () => {
      g.box(M.crt, [0, 0.02, 0.06], [0.13, 0.02, 0.12], [0, 0, 0], 0.01)
      g.at([0, 0.05, 0], [-5, 0, 0], () => {
        g.box(M.crt, [0, 0.185, -0.045], [0.2, 0.18, 0.05], [0, 0, 0], 0.014)
        g.box(M.glass, [0, 0.2, -0.0955], [0.162, 0.126, 0.004], [0, 0, 0], 0.003)
        g.box(M.crt, [0, 0.19, 0.1], [0.175, 0.16, 0.1], [0, 0, 0], 0.03)
        g.box(M.crt, [0, 0.185, 0.24], [0.115, 0.11, 0.06], [0, 0, 0], 0.03)
      })
      g.box(M.crt, [0.0, 0.012, -0.26], [0.215, 0.011, 0.07], [3, [3, -2, 6][i], 0], 0.006)
      g.box(M.crt, [0.29, 0.014, -0.25], [0.028, 0.013, 0.045], [0, 8, 0], 0.012)
    })
    g.box(M.paper, [x - 0.33, 0.752, 2.56], [0.105, 0.002, 0.148], [0, [11, -14, 5][i], 0])
  })
  if (f !== 'seated') CHAIRS.forEach((c, i) => (f === 'last2014' ? chair(g, c[0] + [0.1, 0.05, -0.12][i], c[1] - [0.16, 0.02, 0.22][i], c[2] * -1.5) : chair(g, ...c)))
  const zhou = { hair: M.hair, skin: M.skin, top: M.mid, pants: M.dark, shoe: M.shoe }
  const shen = { hair: M.hair, skin: M.skin, top: M.light, pants: M.jeans, shoe: M.shoe }
  const lu = { hair: M.hair, skin: M.skin, top: M.dark, pants: M.jeans, shoe: M.shoe, bag: M.black }
  if (f === 'enter') {
    stand(g.group(0.035), lu, [-0.98, 0, 1.98], 40, 1.0, { hair: 'short', step: 0.75 })
    stand(g.group(0.035), shen, [-0.28, 0, 1.5], 62, 0.945, { hair: 'tail', step: -0.55 })
    stand(g.group(0.035), zhou, [0.86, 0, 1.55], 48, 1.055, { hair: 'short', step: -0.9 })
  }
  if (f === 'seated') {
    const seats: [number, number, number][] = [[-0.5, 2.0, 5], [0.36, 1.95, -3], [1.27, 2.0, -4]]
    seats.forEach((c) => chair(g, ...c))
    sit(g.group(0.035), { ...lu, bag: undefined }, [seats[0][0], 0, seats[0][1]], 5, 1.0, { hair: 'short' })
    sit(g.group(0.035), zhou, [seats[1][0], 0, seats[1][1]], -5, 1.05, { hair: 'short', lean: 0.3 })
    sit(g.group(0.035), shen, [seats[2][0], 0, seats[2][1]], -2, 0.95, { hair: 'tail', lean: 0.12 })
  }
  if (f === 'last2014') {
    stand(g.group(0.035), { hair: M.hair, skin: M.skin, top: M.mid, pants: M.dark, shoe: M.shoe }, [1.87, 0, 2.62], 86, 1.02, {
      hair: 'short', step: 0.12, lean: 0.05, armR: [[0.37, 1.19, 0.08], [0.32, 1.42, 0.24]],
    })
  }
  const lights: Light[] = on
    ? [[-0.5, 1.5], [0.75, 3.05]].map(([x, z]) => ({ c: [x, 2.446, z], u: [0.59, 0, 0], v: [0, 0, 0.02], e: [80, 82, 78] }))
    : [{ c: [COUNTER.x, COUNTER.y, COUNTER.z - 0.02], u: [0, 0.1, 0], v: [0.3, 0, 0], e: [9, 1.6, 1.1] }]
  return {
    w: W, h: H, spp: f === 'dark' ? 160 : 72, geo: g, tex: [board, screen], lights, ...CAMERA, bounce: 5,
    glsl: GLSL, k: on ? [1.1, 14, f === 'seated' ? 1.5 : 0, 0] : [0, 0, 0, 0],
    post: { ev: f === 'dark' ? 1.2 : 0.7, sat: f === 'dark' ? 0.3 : 0.16, wb: [0.98, 1.02, 1], con: 0.35, vig: 0.5, bloom: 0.1, grain: 0.0, ca: 0, sharp: 0.9, lift: 0.035 },
  }
}

const ALL: CamFrame[] = ['enter', 'seated', 'last2014', 'empty', 'dark']
const bases = new Map<CamFrame, Promise<HTMLCanvasElement>>()
const base = (f: CamFrame) => {
  let p = bases.get(f)
  if (!p) {
    p = shoot(room(f)).catch((e) => {
      if (import.meta.env.DEV) console.warn('cam', f, e)
      return trace(room(f), look(f))
    })
    bases.set(f, p)
  }
  return p
}
const look = (f: CamFrame): Look => ({
  scale: 0.85, spp: 3, amb: f === 'dark' ? [0.002, 0.002, 0.002] : [0.085, 0.085, 0.08], reach: 0.45,
  sky: () => [0, 0, 0],
  alb: ({ m, p, l, h, n }, tex, e) => {
    const v = 0.75 + 0.5 * fuzz(p[0] * 2, p[1] * 2, p[2] * 2)
    const g = (k: number): V3 => [k * v, k * v, k * v]
    if (m === M.wall) return Math.abs(p[1] - 1.12) < 0.012 ? g(0.15) : g(p[1] > 1.12 ? 0.68 : 0.32)
    if (m === M.floor) {
      const t = Math.max(Math.abs((((p[0] / 0.6) % 1) + 1) % 1 - 0.5), Math.abs((((p[2] / 0.6) % 1) + 1) % 1 - 0.5))
      return g(t > 0.487 ? 0.17 : 0.34)
    }
    const uv = [l[0] / h[0] / 2 + 0.5, l[1] / h[1] / 2 + 0.5] as const
    if (m === M.board && n[2] < -0.5) return tex[0](...uv)
    if (m === M.glass && f === 'seated' && n[2] < -0.5) {
      const c = tex[1](...uv)
      for (let i = 0; i < 3; i++) e[i] = c[i] * 1.5
    }
    if (m === M.lamp && f !== 'dark') e.fill(14)
    if (m === M.rack && n[2] < -0.5) {
      const y = (l[1] + h[1]) / 0.0889
      const k = fuzz(Math.floor(y) * 3.7, Math.floor(p[0] * 1.6), 1, 1)
      if (f === 'dark') {
        if (p[0] > -1.9 && Math.hypot(l[0] + h[0] - 0.07, l[1] - 0.52) < 0.012) e[0] = 14, e[1] = 30, e[2] = 18
      } else if (k > 0.5 && y % 1 > 0.4 && y % 1 < 0.6 && Math.abs(l[0] + h[0] - 0.08) < 0.006) e.fill(1.1)
      return g(Math.abs(l[0]) > h[0] - 0.045 ? 0.05 : y % 1 > 0.9 ? 0.03 : k > 0.6 ? 0.3 : k > 0.35 ? 0.12 : 0.02)
    }
    const flatAlb: Record<number, number> = {
      [M.ceil]: 0.6, [M.desk]: 0.36, [M.steel]: 0.23, [M.crt]: 0.5, [M.glass]: 0.035, [M.wood]: 0.24, [M.seat]: 0.2, [M.tube]: 0.4, [M.breaker]: 0.42, [M.lever]: 0.14,
      [M.iron]: 0.13, [M.hair]: 0.014, [M.skin]: 0.36, [M.dark]: 0.05, [M.jeans]: 0.09, [M.shoe]: 0.3, [M.light]: 0.5, [M.mid]: 0.22, [M.paper]: 0.72, [M.shaft]: 0.2,
    }
    return g(flatAlb[m] ?? 0.03)
  },
})

// a b c d e f g
const SEG: [number, number, number, number][] = [
  [1, 0, 6, 0], [7, 1, 7, 6], [7, 8, 7, 13], [1, 14, 6, 14], [0, 8, 0, 13], [0, 1, 0, 6], [1, 7, 6, 7],
]
const DIGIT = [0x3f, 0x06, 0x5b, 0x4f, 0x66, 0x6d, 0x7d, 0x07, 0x7f, 0x6f]

/** 计数器面板，按 500×240 画好再贴到墙上的透视里 */
function panel(inN: number, outN: number, on: boolean) {
  const [c, x] = canvas(500, 240)
  x.font = `bold 100px ${HEI}`
  x.textBaseline = 'middle'
  const draw = (n: number, ox: number) => {
    const bits = DIGIT[Math.abs(Math.trunc(n)) % 10]
    SEG.forEach(([a, b, d, e], i) => {
      const lit = (bits >> i) & 1
      x.strokeStyle = lit ? '#fff0ea' : 'rgba(120,60,50,.2)'
      x.lineWidth = 23
      x.lineCap = 'round'
      const sx = 12
      const sy = 12.4
      const flat = b === e
      x.beginPath()
      x.moveTo(ox + a * sx + (flat ? 5 : 0) - b * 1.1, 34 + b * sy + (flat ? 0 : 6))
      x.lineTo(ox + d * sx - (flat ? 5 : 0) - e * 1.1, 34 + e * sy - (flat ? 0 : 6))
      x.stroke()
    })
  }
  x.fillStyle = on ? '#c9cbc4' : '#5b403a'
  x.fillText('进', 0, 126)
  x.fillText('出', 250, 126)
  draw(inN, 130)
  draw(outN, 380)
  return c
}

function compose(b: HTMLCanvasElement, f: CamFrame, inN: number, outN: number) {
  const [c, x] = canvas(W, H, true)
  x.drawImage(b, 0, 0, W, H)
  const { x: cx, y: cy, z, w, h } = COUNTER
  const P = (a: number, d: number) => project({ ...CAMERA, w: W, h: H }, [cx + (a * w) / 2, cy + (d * h) / 2, z])
  const o = P(-1, 1)
  const r = P(1, 1)
  const d = P(-1, -1)
  const p = panel(inN, outN, f !== 'dark')
  const put = () => {
    x.setTransform((r[0] - o[0]) / 500, (r[1] - o[1]) / 500, (d[0] - o[0]) / 240, (d[1] - o[1]) / 240, o[0], o[1])
    x.drawImage(p, 0, 0)
    x.setTransform(1, 0, 0, 1, 0, 0)
  }
  put()
  x.globalCompositeOperation = 'lighter'
  // 数码管把周围的墙面照亮一点
  const m = [(r[0] + d[0]) / 2, (r[1] + d[1]) / 2]
  const gl = x.createRadialGradient(m[0], m[1], 4, m[0], m[1], f === 'dark' ? 70 : 34)
  gl.addColorStop(0, f === 'dark' ? 'rgba(120,58,48,.5)' : 'rgba(110,60,50,.3)')
  gl.addColorStop(1, 'rgba(60,30,25,0)')
  x.fillStyle = gl
  x.fillRect(0, 0, W, H)
  x.globalAlpha = 0.35
  put()
  x.globalAlpha = 1
  x.globalCompositeOperation = 'source-over'
  return c
}

let tiles: HTMLCanvasElement | undefined
const noise = () => {
  if (tiles) return tiles
  const [c, x] = canvas(512, 384, true)
  const d = x.createImageData(512, 384)
  const r = rng(99)
  let k = 0
  for (let i = 0; i < d.data.length; i += 4) {
    // 横向拖一点尾，像模拟信号
    k = k * 0.45 + (r() - 0.5) * 0.9
    const v = 128 + k * 190
    d.data[i] = d.data[i + 1] = d.data[i + 2] = v
    d.data[i + 3] = 255
  }
  x.putImageData(d, 0, 0)
  return (tiles = c)
}

const VW = 400
const VH = 300

/** 提前把几帧算好，进 4102 时就不会黑屏等着 */
export const warmCam = () => ALL.forEach(base)

export function Cam({ frame, inN, outN, stamp }: { frame: CamFrame; inN: number; outN: number; stamp: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const pic = useRef<HTMLCanvasElement | null>(null)
  const osd = useRef(stamp)
  const dark = useRef(false)
  osd.current = stamp
  useEffect(() => {
    let live = true
    base(frame).then((b) => {
      if (!live) return
      pic.current = compose(b, frame, inN, outN)
      dark.current = frame === 'dark'
      // 这几帧会连着用到，趁空先算好
      ALL.forEach(base)
    })
    return () => {
      live = false
    }
  }, [frame, inN, outN])
  useEffect(() => {
    const cv = ref.current!
    const out = cv.getContext('2d')!
    const [lo, x] = canvas(VW, VH, true)
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    let n = 0
    let last = ''
    const draw = () => {
      n++
      const key = `${osd.current}|${pic.current ? 1 : 0}`
      if (still && key === last && n > 3) return
      last = key
      const j = still ? 0 : n
      x.globalAlpha = 1
      x.globalCompositeOperation = 'source-over'
      x.fillStyle = '#0c0d0d'
      x.fillRect(0, 0, VW, VH)
      if (pic.current) {
        x.imageSmoothingQuality = 'high'
        x.drawImage(pic.current, 0, 0, VW, VH)
        // 亮边右侧的重影
        x.globalAlpha = 0.07
        x.drawImage(pic.current, 2.5, 0, VW, VH)
      }
      const t = noise()
      const ox = -((j * 137) % 112)
      const oy = -((j * 71) % 84)
      x.globalCompositeOperation = 'overlay'
      x.globalAlpha = dark.current ? 0.42 : 0.22
      x.drawImage(t, ox, oy)
      x.globalCompositeOperation = 'screen'
      x.globalAlpha = dark.current ? 0.085 : 0.035
      x.drawImage(t, oy, ox / 2)
      x.globalCompositeOperation = 'source-over'
      x.globalAlpha = 1
      x.font = '700 13px Consolas, "Courier New", "Maple Mono", monospace'
      x.textBaseline = 'top'
      x.lineWidth = 3
      x.lineJoin = 'round'
      x.strokeStyle = 'rgba(0,0,0,.75)'
      x.strokeText(osd.current, 9, 9)
      x.fillStyle = '#e9ebe7'
      x.fillText(osd.current, 9, 9)
      out.imageSmoothingEnabled = true
      out.imageSmoothingQuality = 'medium'
      out.globalAlpha = 1
      out.drawImage(lo, 0, 0, 800, 600)
      // 扫描线
      out.fillStyle = 'rgba(0,0,0,.17)'
      for (let y = 0; y < 600; y += 4) out.fillRect(0, y, 800, 1.6)
      const by = ((j * 9) % 900) - 150
      const g = out.createLinearGradient(0, by, 0, by + 150)
      g.addColorStop(0, 'rgba(255,255,255,0)')
      g.addColorStop(0.5, 'rgba(255,255,255,.022)')
      g.addColorStop(1, 'rgba(255,255,255,0)')
      out.fillStyle = g
      out.fillRect(0, by, 800, 150)
    }
    draw()
    const id = setInterval(draw, 110)
    return () => clearInterval(id)
  }, [])
  return (
    <div role="img" aria-label={`${stamp} 观察室，进 ${inN}，出 ${outN}`.trim()} style={{ width: '100%', aspectRatio: '4 / 3', flex: 'none', background: '#0c0d0d' }}>
      <canvas ref={ref} width={800} height={600} style={{ width: '100%', height: '100%', display: 'block' }} />
    </div>
  )
}
