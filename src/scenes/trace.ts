// 照片不是画出来的，是算出来的：一个很小的 WebGL2 路径追踪器。
// 几何体打包进一张浮点纹理，分批离屏累积，完成后压成 JPEG 缓存，整站共用一个 GL 上下文。

import { rng } from './paint'

export type V3 = [number, number, number]
type Q = [number, number, number, number]

const qmul = (a: Q, b: Q): Q => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
]
const qrot = (q: Q, v: V3): V3 => {
  const [x, y, z, w] = q
  const tx = 2 * (y * v[2] - z * v[1])
  const ty = 2 * (z * v[0] - x * v[2])
  const tz = 2 * (x * v[1] - y * v[0])
  return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx]
}
/** 角度制，先绕自身 z，再 x，最后 y */
const euler = ([x, y, z]: V3): Q => {
  const h = Math.PI / 360
  const e = (i: 0 | 1 | 2, a: number): Q => {
    const q: Q = [0, 0, 0, Math.cos(a * h)]
    q[i] = Math.sin(a * h)
    return q
  }
  return qmul(qmul(e(1, y), e(0, x)), e(2, z))
}
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]

export class Geo {
  d: number[] = []
  g: { s: number; c: number; k: number; lo: V3; hi: V3 }[] = []
  private st: { p: V3; q: Q }[] = [{ p: [0, 0, 0], q: [0, 0, 0, 1] }]
  private n = 0
  constructor() {
    this.group()
  }
  /** 新开一组。k > 0 时组内圆锥体以 k 为半径融合成一个表面。 */
  group(k = 0) {
    this.g.push({ s: this.n, c: 0, k, lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] })
    return this
  }
  at(p: V3, r: V3, f: () => void) {
    const t = this.st[this.st.length - 1]
    this.st.push({ p: add(t.p, qrot(t.q, p)), q: qmul(t.q, euler(r)) })
    f()
    this.st.pop()
    return this
  }
  private w(v: V3) {
    const t = this.st[this.st.length - 1]
    return add(t.p, qrot(t.q, v))
  }
  private push(lo: V3, hi: V3, d: number[]) {
    const g = this.g[this.g.length - 1]
    for (let i = 0; i < 3; i++) {
      g.lo[i] = Math.min(g.lo[i], lo[i] - g.k)
      g.hi[i] = Math.max(g.hi[i], hi[i] + g.k)
    }
    g.c++
    this.n++
    this.d.push(...d)
  }
  /** h 为半尺寸，b 为倒角 */
  box(m: number, c: V3, h: V3, r: V3 = [0, 0, 0], b = 0, u = 0) {
    const q = qmul(this.st[this.st.length - 1].q, euler(r))
    const p = this.w(c)
    const e: V3 = [0, 0, 0]
    for (let i = 0; i < 3; i++) {
      const a: V3 = [0, 0, 0]
      a[i] = h[i]
      const v = qrot(q, a)
      for (let j = 0; j < 3; j++) e[j] += Math.abs(v[j])
    }
    this.push([p[0] - e[0], p[1] - e[1], p[2] - e[2]], add(p, e), [...p, 0, ...h, m, ...q, b, u, 0, 0])
    return this
  }
  private seg(t: number, m: number, a: V3, b: V3, r: number, r2: number) {
    const p = this.w(a)
    const q = this.w(b)
    const R = Math.max(r, r2)
    this.push(
      [Math.min(p[0], q[0]) - R, Math.min(p[1], q[1]) - R, Math.min(p[2], q[2]) - R],
      [Math.max(p[0], q[0]) + R, Math.max(p[1], q[1]) + R, Math.max(p[2], q[2]) + R],
      [...p, t, ...q, m, r, r2, 0, 0, 0, 0, 0, 0],
    )
    return this
  }
  cyl(m: number, a: V3, b: V3, r: number) {
    return this.seg(1, m, a, b, r, r)
  }
  /** 球头圆锥。普通组里只能 r === r2（胶囊）。 */
  cap(m: number, a: V3, b: V3, r: number, r2 = r) {
    return this.seg(2, m, a, b, r, r2)
  }
  pack() {
    const gs = this.g.filter((g) => g.c)
    const head = gs.flatMap((g) => [...g.lo, g.s, ...g.hi, g.c, g.k, 0, 0, 0])
    const all = [...head, ...this.d]
    const rows = Math.ceil(all.length / 4 / 256)
    const f = new Float32Array(rows * 1024)
    f.set(all)
    return { f, rows, ng: gs.length }
  }
}

/** 矩形面光。u × v 指向发光方向；cone 越大光束越窄。 */
export interface Light { c: V3; u: V3; v: V3; e: V3; cone?: number }

export interface Shoot {
  w: number
  h: number
  spp: number
  geo: Geo
  /** GLSL：void mat(...) 与 vec3 sky(vec3 rd)，可选 #define EXTRA / WARP */
  glsl: string
  tex?: (() => HTMLCanvasElement | Promise<HTMLCanvasElement>)[]
  k?: [number, number, number, number]
  lights?: Light[]
  eye: V3
  look: V3
  fov: number
  roll?: number
  aperture?: number
  focus?: number
  barrel?: number
  bounce?: number
  post?: {
    ev?: number
    wb?: V3
    con?: number
    sat?: number
    vig?: number
    bloom?: number
    grain?: number
    ca?: number
    sharp?: number
    lift?: number
  }
}

// 向量构造里不要混写整数和浮点数：ANGLE 转成 HLSL 后重载会有歧义，编译失败会直接丢上下文
const NOISE = `
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 h22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
`

const HEAD = `#version 300 es
precision highp float;precision highp int;precision highp sampler2D;
uniform sampler2D uGeo,uPrev,uA,uB,uC,uN;
uniform int uNG,uFrame,uSpp,uNL,uMaxB;
uniform vec2 uRes;
uniform vec3 uEye,uF,uR,uU,uL[30];
uniform vec4 uK; // 场景自定义参数
uniform vec4 uLens; // tan(fov/2), aperture, focus, barrel
out vec4 oC;
#define PI 3.14159265
#define Z min(uFrame,0) // 循环起点写成 uniform，D3D 编译器就不会把循环展开
uint _s;
float rnd(){_s=_s*747796405u+2891336453u;uint w=((_s>>((_s>>28u)+4u))^_s)*277803737u;return float((w>>22u)^w)*2.3283064e-10;}
struct M{vec3 alb;float rough;float spec;float metal;vec3 emi;float lit;};
vec3 gN; // 局部法线
float gU; // box 的自定义参数
vec3 lin(vec3 c){return pow(c,vec3(2.2));}
vec4 T(sampler2D s,vec2 uv){return textureLod(s,vec2(uv.x,1.-uv.y),0.);}
${NOISE}
// 噪声查表，编译和运行都比逐点散列快
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);vec2 c=textureLod(uN,(i.xy+vec2(37.,17.)*i.z+f.xy+.5)/256.,0.).yx;return mix(c.x,c.y,f.z);}
float fbm(vec3 p){float a=.5,s=0.;for(int i=Z;i<5;i++){s+=a*vn(p);p=p*2.03+vec3(7.1,3.7,1.9);a*=.5;}return s;}
vec3 bump(vec3 n,vec3 p,float f,float a){vec2 e=vec2(.35/f,0.);float b=fbm(p*f);
 vec3 g=vec3(fbm((p+e.xyy)*f)-b,fbm((p+e.yxy)*f)-b,fbm((p+e.yyx)*f)-b);g-=n*dot(g,n);return normalize(n-g*a);}
`

const BODY = `
vec4 G(int i){return texelFetch(uGeo,ivec2(i&255,i>>8),0);}
vec3 qr(vec4 q,vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
vec3 qi(vec4 q,vec3 v){return qr(vec4(-q.xyz,q.w),v);}
float iBox(vec3 ro,vec3 rd,vec3 h){vec3 m=1./rd,n=m*ro,k=abs(m)*h,a=-n-k,b=-n+k;
 float s=max(max(a.x,a.y),a.z),e=min(min(b.x,b.y),b.z);if(s>e||e<0.)return 1e9;return s>0.?s:e;}
float iCyl(vec3 ro,vec3 rd,vec3 a,vec3 b,float r){vec3 ba=b-a,oc=ro-a;float bb=dot(ba,ba),bd=dot(ba,rd),bo=dot(ba,oc);
 float A=bb-bd*bd,B=bb*dot(oc,rd)-bo*bd,C=bb*dot(oc,oc)-bo*bo-r*r*bb,h=B*B-A*C;if(h<0.)return 1e9;h=sqrt(h);
 float t=(-B-h)/A,y=bo+t*bd;if(y>0.&&y<bb&&t>0.)return t;t=((y<0.?0.:bb)-bo)/bd;if(t>0.&&abs(B+A*t)<h)return t;return 1e9;}
float iCap(vec3 ro,vec3 rd,vec3 a,vec3 b,float r){vec3 ba=b-a,oa=ro-a;float bb=dot(ba,ba),bd=dot(ba,rd),bo=dot(ba,oa),ro_=dot(rd,oa),oo=dot(oa,oa);
 float A=bb-bd*bd,B=bb*ro_-bo*bd,C=bb*oo-bo*bo-r*r*bb,h=B*B-A*C;if(h>=0.){float t=(-B-sqrt(h))/A,y=bo+t*bd;if(y>0.&&y<bb)return t>0.?t:1e9;
 vec3 oc=y<=0.?oa:ro-b;B=dot(rd,oc);C=dot(oc,oc)-r*r;h=B*B-C;if(h>0.){t=-B-sqrt(h);return t>0.?t:1e9;}}return 1e9;}
float sdRC(vec3 p,vec3 a,vec3 b,float r1,float r2){vec3 ba=b-a;float l2=dot(ba,ba),rr=r1-r2,a2=l2-rr*rr,il=1./l2;vec3 pa=p-a;
 float y=dot(pa,ba),z=y-l2;vec3 q=pa*l2-ba*y;float x2=dot(q,q),y2=y*y*l2,z2=z*z*l2,k=sign(rr)*rr*rr*x2;
 if(sign(z)*a2*z2>k)return sqrt(x2+z2)*il-r2;if(sign(y)*a2*y2<k)return sqrt(x2+y2)*il-r1;return(sqrt(x2*a2*il)+y*rr)*il-r1;}
float sdG(vec3 p,int s,int c,float k,out int id){float d=1e9,b=1e9;id=s;
 for(int i=0;i<c;i++){int o=uNG*3+(s+i)*4;vec4 A=G(o),B=G(o+1),R=G(o+2);float e=sdRC(p,A.xyz,B.xyz,R.x,R.y);
 if(e<b){b=e;id=s+i;}float h=max(k-abs(d-e),0.)/k;d=min(d,e)-h*h*k*.25;}return d;}
struct Hit{float t;int id;int g;int m;vec3 n;vec3 l;vec3 h;};
#ifndef EXTRA
bool extra(vec3 ro,vec3 rd,inout float t,out vec3 n,out int m,out vec3 l){return false;}
#endif
bool scan(vec3 ro,vec3 rd,float tm,bool any,out Hit H){
 H.t=tm;H.id=-1;vec3 ir=1./rd;
 for(int g=Z;g<uNG;g++){vec4 lo=G(g*3),hi=G(g*3+1);vec3 a=(lo.xyz-ro)*ir,b=(hi.xyz-ro)*ir,mn=min(a,b),mx=max(a,b);
  float s=max(max(mn.x,mn.y),max(mn.z,0.)),e=min(min(mx.x,mx.y),min(mx.z,H.t));if(s>e)continue;
  int S=int(lo.w),C=int(hi.w);float k=G(g*3+2).x;
  if(k>0.){float t=s;for(int i=Z;i<56;i++){int id;float d=sdG(ro+rd*t,S,C,k,id);if(d<.0008){if(t<H.t&&t>.0005){H.t=t;H.id=id;H.g=g;}break;}t+=d*.92;if(t>e)break;}}
  else for(int i=0;i<C;i++){int o=uNG*3+(S+i)*4;vec4 A=G(o),B=G(o+1),R=G(o+2);float t;
   if(A.w<.5)t=iBox(qi(R,ro-A.xyz),qi(R,rd),B.xyz);else if(A.w<1.5)t=iCyl(ro,rd,A.xyz,B.xyz,R.x);else t=iCap(ro,rd,A.xyz,B.xyz,R.x);
   if(t<H.t){H.t=t;H.id=S+i;H.g=g;if(any)return true;}}
  if(any&&H.id>=0)return true;}
 vec3 n,l;int m;if(extra(ro,rd,H.t,n,m,l)){H.id=-2;H.n=n;H.m=m;H.l=l;H.h=vec3(1.);return true;}
 return H.id>=0;}
void finish(vec3 ro,vec3 rd,inout Hit H){vec3 p=ro+rd*H.t;gN=H.n;gU=0.;if(H.id<0)return;
 int o=uNG*3+H.id*4;vec4 A=G(o),B=G(o+1),R=G(o+2),X=G(o+3);H.m=int(B.w);gU=X.y;float k=G(H.g*3+2).x;
 if(k>0.){int S=int(G(H.g*3).w),C=int(G(H.g*3+1).w),id;vec3 n=vec3(0.);for(int i=Z;i<4;i++){vec3 e=vec3((((i+3)>>1)&1),((i>>1)&1),(i&1))*2.-1.;n+=e*sdG(p+e*.0012,S,C,k,id);}H.n=normalize(n);
  gN=H.n;H.l=p-A.xyz;H.h=vec3(R.xy,1.);}
 else if(A.w<.5){vec3 l=qi(R,p-A.xyz),q=abs(l)/B.xyz,s=sign(l);vec3 f=q.x>q.y&&q.x>q.z?vec3(1.,0.,0.):q.y>q.z?vec3(0.,1.,0.):vec3(0.,0.,1.);
  gN=f*s;vec3 n=gN;if(X.x>0.){vec3 d=max(abs(l)-(B.xyz-X.x),0.);n=normalize(d*s+gN*1e-4);}H.n=qr(R,n);H.l=l;H.h=B.xyz;}
 else{vec3 ba=B.xyz-A.xyz,pa=p-A.xyz;float L=length(ba),y=dot(pa,ba)/L;vec3 u=ba/L;vec3 r=pa-u*(A.w<1.5?y:clamp(y,0.,L));
  if(A.w<1.5&&(y<1e-4||y>L-1e-4))H.n=u*(y<L*.5?-1.:1.);else H.n=normalize(r);gN=H.n;H.l=vec3(y,L,R.x);H.h=pa;}}
vec3 cosDir(vec3 n){float u=rnd()*2.-1.,a=rnd()*2.*PI;vec3 s=vec3(sqrt(1.-u*u)*vec2(cos(a),sin(a)),u);return normalize(n+s*.999);}
vec3 ball(){float u=rnd()*2.-1.,a=rnd()*2.*PI;return vec3(sqrt(1.-u*u)*vec2(cos(a),sin(a)),u)*pow(rnd(),.3333);}
// 面光采样：返回未遮挡时的贡献，方向和距离交给主循环去投影
vec3 aim(vec3 p,vec3 n,out vec3 d,out float D){if(uNL==0)return vec3(0.);int i=min(int(rnd()*float(uNL)),uNL-1)*5;
 vec3 u=uL[i+1],v=uL[i+2],e=uL[i+3],q=uL[i]+u*(rnd()*2.-1.)+v*(rnd()*2.-1.);d=q-p;float d2=dot(d,d);D=sqrt(d2);d/=D;
 vec3 c=cross(u,v);float ar=4.*length(c),cl=-dot(normalize(c),d),cs=dot(n,d);if(cl<=0.||cs<=0.)return vec3(0.);
 if(uL[i+4].x>0.)e*=pow(cl,uL[i+4].x);e*=cs*cl*ar/(d2*PI)*float(uNL);return max(e.x,max(e.y,e.z))<1e-4?vec3(0.):e;}
// 主光线和阴影光线轮流走同一次 scan，着色器只展开一份求交代码
vec3 trace(vec3 ro,vec3 rd){vec3 th=vec3(1.),L=vec3(0.),pend=vec3(0.),no,nr;bool sp=true,sh=false;float tm=1e8;int b=0;
 for(int i=Z;i<24;i++){Hit H;bool hit=scan(ro,rd,tm,sh,H);
  if(sh){if(!hit)L+=pend;ro=no;rd=nr;tm=1e8;sh=false;if(++b>=uMaxB)break;continue;}
  if(!hit){L+=th*sky(ro,rd,b);break;}finish(ro,rd,H);
  vec3 p=ro+rd*H.t,n=H.n;M m;m.alb=vec3(.5);m.rough=.6;m.spec=.04;m.metal=0.;m.emi=vec3(0.);m.lit=0.;
  if(dot(n,rd)>0.)n=-n;vec3 ng=n;mat(H.m,H.id,p,H.l,H.h,rd,n,m);if(dot(n,rd)>-.02)n=normalize(n-rd*(dot(n,rd)+.03));
  if(sp||m.lit<.5)L+=th*(b>0?min(m.emi,vec3(2.5)):m.emi);
  float f0=m.metal>.5?1.:m.spec,F=m.metal>.5?1.:f0+(1.-f0)*pow(1.-max(dot(n,-rd),0.),5.)*(1.-m.rough*.8);
  bool nee=false;
  if(rnd()<F){if(m.metal>.5)th*=m.alb;nr=normalize(reflect(rd,n)+ball()*m.rough*m.rough);if(dot(nr,ng)<0.)nr=reflect(nr,ng);sp=true;
   if(m.rough>.55){nee=true;sp=false;}}
  else{th*=m.alb;nee=true;nr=cosDir(n);if(dot(nr,ng)<0.)nr=reflect(nr,ng);sp=false;}
  no=p+ng*.0015;
  if(nee){vec3 d;float D;vec3 e=aim(p,n,d,D);if(e.x+e.y+e.z>0.){pend=th*e;sh=true;ro=p+n*.0015;rd=d;tm=D-.004;}}
  if(b>1){float q=max(th.x,max(th.y,th.z));if(rnd()>q){if(!sh)break;b=99;}else th/=q;}
  if(!sh){ro=no;rd=nr;if(++b>=uMaxB)break;}}
 return L;}
#ifndef WARP
vec2 warp(vec2 s){return s;}
#endif
void main(){ivec2 px=ivec2(gl_FragCoord.xy);uvec2 k=uvec2(px);_s=k.x*1973u+k.y*9277u+uint(uFrame)*26699u+1u;_s=(_s^61u)^(_s>>16u);_s*=9u;_s^=_s>>4u;_s*=668265261u;_s^=_s>>15u;
 vec2 rot=h22(vec2(px)+.5),rot2=h22(vec2(px)+77.5);vec3 c=vec3(0.);
 for(int i=0;i<uSpp;i++){float N=float(uFrame+i);vec2 j=fract(rot+N*vec2(.7548777,.5698403)),q=fract(rot2+N*vec2(.7548777,.5698403));
  j=vec2(j.x<.5?sqrt(2.*j.x)-1.:1.-sqrt(2.-2.*j.x),j.y<.5?sqrt(2.*j.y)-1.:1.-sqrt(2.-2.*j.y));
  vec2 s=((vec2(px)+.5+j)*2.-uRes)/uRes.x;s=warp(s);s*=1.+uLens.w*dot(s,s);
  vec3 d=uF+(s.x*uR+s.y*uU)*uLens.x;float a=q.x*2.*PI,r=sqrt(q.y)*uLens.y;vec3 o=(uR*cos(a)+uU*sin(a))*r;
  vec3 L=trace(uEye+o,normalize(d*uLens.z-o));if(any(isnan(L))||any(isinf(L)))L=vec3(0.);c+=min(L,vec3(12.));}
 oC=texelFetch(uPrev,px,0)+vec4(c,float(uSpp));}
`

const VS = `#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}`

const AVG = `#version 300 es
precision highp float;uniform sampler2D uPrev;out vec4 o;void main(){vec4 c=texelFetch(uPrev,ivec2(gl_FragCoord.xy),0);o=vec4(c.rgb/max(c.a,1.),1.);}`

const POST = `#version 300 es
precision highp float;uniform sampler2D uPrev;uniform vec2 uRes;uniform vec3 uWb;uniform float uP[9];out vec4 o;
${NOISE}
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(h31(i),h31(i+vec3(1.,0.,0.)),f.x),mix(h31(i+vec3(0.,1.,0.)),h31(i+vec3(1.,1.,0.)),f.x),f.y),
 mix(mix(h31(i+vec3(0.,0.,1.)),h31(i+vec3(1.,0.,1.)),f.x),mix(h31(i+vec3(0.,1.,1.)),h31(i+vec3(1.,1.,1.)),f.x),f.y),f.z);}
vec3 S(vec2 q){return textureLod(uPrev,q/uRes,0.).rgb;}
vec3 blm(vec2 uv){vec3 s=vec3(0.);for(int l=2;l<7;l++){float f=exp2(float(l));for(int i=0;i<9;i++){vec2 d=vec2(i%3-1,i/3-1)*f/uRes;
 float w=(i%2==0?(i==4?4.:1.):2.)/16.;s+=min(textureLod(uPrev,uv+d,float(l)).rgb,vec3(30.))*w*(l<4?1.:1.4);}}return s/6.2;}
vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){vec2 p=gl_FragCoord.xy,uv=p/uRes,c=uv-.5;float ca=uP[6];vec2 d=c*ca*dot(c,c)*4.;
 vec3 x=vec3(S(p+d).r,S(p).g,S(p-d).b);
 vec3 b=(S(p+vec2(1.2,0.))+S(p-vec2(1.2,0.))+S(p+vec2(0.,1.2))+S(p-vec2(0.,1.2)))*.25;
 vec3 lx=log(x+.02),lb=log(b+.02);x=max(exp(lx+clamp((lx-lb)*uP[7],-.25,.25))-.02,0.);
 x=mix(x,blm(uv),uP[4]);x*=uWb*exp2(uP[0]);x*=1.-uP[3]*smoothstep(.1,1.,dot(c,c)*2.2);
 x=aces(x);x=pow(x,vec3(1./2.2));float l=dot(x,vec3(.3,.59,.11));x=mix(vec3(l),x,uP[2]);
 x=mix(x,x*x*(3.-2.*x),uP[1]);
 vec2 g=floor(p);float n=(h21(g)+h21(g+vec2(31.,7.))-1.)*.6+(vn(vec3(p*.6,3.))-.5)*.9;
 vec3 cn=vec3(vn(vec3(p*.33,1.)),vn(vec3(p*.33,5.)),vn(vec3(p*.33,9.)))-.5;
 float dk=mix(1.5,.45,smoothstep(0.,.7,l));x+=(n+cn*.55)*uP[5]*dk;x=x*(1.-uP[8])+uP[8];o=vec4(x,1.);}`

class Gpu {
  gl: WebGL2RenderingContext
  cv = document.createElement('canvas')
  noise: WebGLTexture
  par: { COMPLETION_STATUS_KHR: number } | null
  constructor() {
    const gl = this.cv.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' })
    if (!gl || !gl.getExtension('EXT_color_buffer_float')) throw new Error('no webgl2')
    gl.getExtension('OES_texture_float_linear')
    this.par = gl.getExtension('KHR_parallel_shader_compile')
    this.gl = gl
    gl.bindVertexArray(gl.createVertexArray())
    const r = rng(1)
    const a = Float32Array.from({ length: 65536 }, r)
    const d = new Uint8Array(65536 * 4)
    for (let y = 0; y < 256; y++)
      for (let x = 0; x < 256; x++) {
        const i = (y * 256 + x) * 4
        d[i] = a[y * 256 + x] * 255
        d[i + 1] = a[((y - 17) & 255) * 256 + ((x - 37) & 255)] * 255
      }
    this.noise = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, this.noise)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, d)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  }
  private progs = new Map<string, WebGLProgram>()
  async prog(fs: string) {
    const gl = this.gl
    const old = this.progs.get(fs)
    if (old) return old
    const p = gl.createProgram()
    for (const [t, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, fs]] as const) {
      const sh = gl.createShader(t)!
      gl.shaderSource(sh, s)
      gl.compileShader(sh)
      gl.attachShader(p, sh)
    }
    gl.linkProgram(p)
    while (this.par && !gl.getProgramParameter(p, this.par.COMPLETION_STATUS_KHR)) await nap(8)
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      const log = gl.getAttachedShaders(p)!.map((s) => gl.getShaderInfoLog(s)).join('\n')
      throw new Error(log || gl.getProgramInfoLog(p) || 'link')
    }
    this.progs.set(fs, p)
    return p
  }
  tex(w: number, h: number, inner: number, data: Float32Array | null = null, levels = 1) {
    const gl = this.gl
    const t = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, t)
    gl.texStorage2D(gl.TEXTURE_2D, levels, inner, w, h)
    if (data) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RGBA, gl.FLOAT, data)
    const f = levels > 1 ? gl.LINEAR : gl.NEAREST
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, levels > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    return t
  }
  img(c: HTMLCanvasElement) {
    const gl = this.gl
    const t = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, t)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    return t
  }
  fbo(t: WebGLTexture) {
    const gl = this.gl
    const f = gl.createFramebuffer()
    gl.bindFramebuffer(gl.FRAMEBUFFER, f)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0)
    return f
  }
}
export const nap = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

let gpu: Gpu | undefined
let tail: Promise<unknown> = Promise.resolve()

const norm = (v: V3): V3 => {
  const l = Math.hypot(...v)
  return [v[0] / l, v[1] / l, v[2] / l]
}
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]

export const basis = (s: Pick<Shoot, 'eye' | 'look' | 'roll'>) => {
  const F = norm([s.look[0] - s.eye[0], s.look[1] - s.eye[1], s.look[2] - s.eye[2]])
  const R = norm(cross([0, 1, 0], F))
  const U = cross(F, R)
  const a = ((s.roll ?? 0) * Math.PI) / 180
  const mix = (p: V3, q: V3, x: number, y: number): V3 => [p[0] * x + q[0] * y, p[1] * x + q[1] * y, p[2] * x + q[2] * y]
  return { F, R: mix(R, U, Math.cos(a), Math.sin(a)), U: mix(U, R, Math.cos(a), -Math.sin(a)) }
}
/** 从 c 照向 to 的小方灯 */
export function beam(c: V3, to: V3, half: number, e: V3, cone: number): Light {
  const d = norm([to[0] - c[0], to[1] - c[1], to[2] - c[2]])
  const u = norm(cross([0, 1, 0], d))
  const v = cross(d, u)
  return { c, u: [u[0] * half, u[1] * half, u[2] * half], v: [v[0] * half, v[1] * half, v[2] * half], e, cone }
}
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

/** 世界坐标落在画面的哪个像素上 */
export function project(s: Pick<Shoot, 'eye' | 'look' | 'roll' | 'fov' | 'barrel' | 'w' | 'h'>, p: V3): [number, number] {
  const { F, R, U } = basis(s)
  const d: V3 = [p[0] - s.eye[0], p[1] - s.eye[1], p[2] - s.eye[2]]
  const z = dot(d, F) * Math.tan((s.fov * Math.PI) / 360)
  const x = dot(d, R) / z
  const y = dot(d, U) / z
  let k = 1
  for (let i = 0; i < 12; i++) k = 1 / (1 + (s.barrel ?? 0) * (x * x + y * y) * k * k)
  return [((x * k + 1) * s.w) / 2, s.h / 2 - (y * k * s.w) / 2]
}

async function render(s: Shoot): Promise<HTMLCanvasElement> {
  // 休眠唤醒之类的原因丢过上下文就换新的；渲染途中丢的不重试，直接退回贴图
  if (!gpu || gpu.gl.isContextLost()) gpu = new Gpu()
  const G = gpu
  const gl = G.gl
  const { w, h } = s
  const main = await G.prog(HEAD + s.glsl + BODY)
  const avg = await G.prog(AVG)
  const post = await G.prog(POST)
  const t1 = performance.now()
  const pk = s.geo.pack()
  const geo = G.tex(256, pk.rows, gl.RGBA32F, pk.f)
  const imgs: WebGLTexture[] = []
  for (const f of s.tex ?? []) {
    imgs.push(G.img(await f()))
    await nap(0)
  }
  const acc = [G.tex(w, h, gl.RGBA32F), G.tex(w, h, gl.RGBA32F)]
  const fb = acc.map((t) => G.fbo(t))
  for (const f of fb) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, f)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
  }
  const { F, R, U } = basis(s)
  const u = (p: WebGLProgram, n: string) => gl.getUniformLocation(p, n)
  const setup = () => {
    gl.useProgram(main)
    const bind = (i: number, t: WebGLTexture, n: string) => {
      gl.activeTexture(gl.TEXTURE0 + i)
      gl.bindTexture(gl.TEXTURE_2D, t)
      gl.uniform1i(u(main, n), i)
    }
    bind(1, geo, 'uGeo')
    ;['uA', 'uB', 'uC'].forEach((n, i) => bind(2 + i, imgs[i] ?? geo, n))
    bind(5, G.noise, 'uN')
    gl.uniform4fv(u(main, 'uK'), s.k ?? [0, 0, 0, 0])
    gl.uniform1i(u(main, 'uPrev'), 0)
    gl.uniform1i(u(main, 'uNG'), pk.ng)
    gl.uniform1i(u(main, 'uSpp'), 1)
    gl.uniform1i(u(main, 'uMaxB'), s.bounce ?? 5)
    gl.uniform2f(u(main, 'uRes'), w, h)
    gl.uniform3fv(u(main, 'uEye'), s.eye)
    gl.uniform3fv(u(main, 'uF'), F)
    gl.uniform3fv(u(main, 'uR'), R)
    gl.uniform3fv(u(main, 'uU'), U)
    gl.uniform4f(u(main, 'uLens'), Math.tan((s.fov * Math.PI) / 360), s.aperture ?? 0, s.focus ?? 1, s.barrel ?? 0)
    const L = s.lights ?? []
    gl.uniform1i(u(main, 'uNL'), L.length)
    if (L.length) gl.uniform3fv(u(main, 'uL'), L.flatMap((l) => [...l.c, ...l.u, ...l.v, ...l.e, l.cone ?? 0, 0, 0]))
  }
  setup()
  const uFrame = u(main, 'uFrame')
  // 每批约 14ms 的显卡时间，页面不会卡；慢机器少累积几遍
  let pass = 0
  let y = 0
  let rows = Math.max(8, Math.round(h / 24))
  gl.enable(gl.SCISSOR_TEST)
  gl.viewport(0, 0, w, h)
  while (pass < s.spp) {
    let left = rows
    const a = performance.now()
    while (left > 0 && pass < s.spp) {
      const n = Math.min(left, h - y)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, acc[pass & 1])
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb[1 - (pass & 1)])
      gl.uniform1i(uFrame, pass)
      gl.scissor(0, y, w, n)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      left -= n
      y += n
      if (y >= h) {
        y = 0
        pass++
      }
    }
    const f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)!
    gl.flush()
    for (;;) {
      await nap(0)
      const st = gl.clientWaitSync(f, 0, 0)
      if (st !== gl.TIMEOUT_EXPIRED) break
    }
    gl.deleteSync(f)
    if (gl.isContextLost()) {
      gpu = undefined
      throw new Error('context lost')
    }
    const ms = performance.now() - a
    rows = Math.round(Math.min(h * 8, Math.max(4, rows * Math.min(2, Math.max(0.4, 14 / ms)))))
    if (performance.now() - t1 > 7000 && y === 0 && pass >= 6) break
    if (performance.now() - t1 > 12000 && pass >= 2) {
      if (y !== 0) continue
      break
    }
  }
  gl.disable(gl.SCISSOR_TEST)
  const lv = Math.floor(Math.log2(Math.max(w, h))) + 1
  const mip = G.tex(w, h, gl.RGBA16F, null, lv)
  const mf = G.fbo(mip)
  gl.useProgram(avg)
  gl.activeTexture(gl.TEXTURE0)
  gl.bindTexture(gl.TEXTURE_2D, acc[pass & 1])
  gl.uniform1i(u(avg, 'uPrev'), 0)
  gl.drawArrays(gl.TRIANGLES, 0, 3)
  gl.bindTexture(gl.TEXTURE_2D, mip)
  gl.generateMipmap(gl.TEXTURE_2D)
  G.cv.width = w
  G.cv.height = h
  gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  gl.viewport(0, 0, w, h)
  gl.useProgram(post)
  gl.uniform1i(u(post, 'uPrev'), 0)
  gl.uniform2f(u(post, 'uRes'), w, h)
  const P = s.post ?? {}
  gl.uniform3fv(u(post, 'uWb'), P.wb ?? [1, 1, 1])
  gl.uniform1fv(u(post, 'uP'), [P.ev ?? 0, P.con ?? 0, P.sat ?? 1, P.vig ?? 0.25, P.bloom ?? 0.06, P.grain ?? 0.03, P.ca ?? 2, P.sharp ?? 0.4, P.lift ?? 0.01])
  gl.drawArrays(gl.TRIANGLES, 0, 3)
  const out = document.createElement('canvas')
  out.width = w
  out.height = h
  out.getContext('2d')!.drawImage(G.cv, 0, 0)
  for (const t of [geo, mip, ...imgs, ...acc]) gl.deleteTexture(t)
  for (const f of [mf, ...fb]) gl.deleteFramebuffer(f)
  return out
}

/** 依次渲染，同一时刻只有一张在算 */
export function shoot(s: Shoot): Promise<HTMLCanvasElement> {
  const p = tail.then(() => render(s))
  tail = p.catch(() => {})
  return p
}
