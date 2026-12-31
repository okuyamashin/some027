// 石積みの通路。石の高さ・目地・汚れをGPUで一度だけ焼き、実際に凹凸のある面として並べる。
import * as THREE from 'three';
import { N, CELL, DIR, open } from './mazepath.js';

export const H = 2.7;
const NOISE = /* glsl */`
float h1(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031+.071); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 g2(vec2 p){ float a=6.2831853*h1(p); return vec2(cos(a),sin(a)); }
float vn(vec2 p, vec2 per){ vec2 i=floor(p), f=p-i, u=f*f*f*(f*(f*6.-15.)+10.);
  vec2 a=mod(i,per), b=mod(i+1.,per); return .5+.75*mix(mix(dot(g2(a),f),dot(g2(vec2(b.x,a.y)),f-vec2(1,0)),u.x),mix(dot(g2(vec2(a.x,b.y)),f-vec2(0,1)),dot(g2(b),f-1.),u.x),u.y); }
float fbm(vec2 p, vec2 per, int n){ float s=0., a=.5; for(int i=0;i<n;i++){ s+=a*(vn(p,per)-.5); p=p*2.+per*0.; per*=2.; a*=.5; } return s; }
`;
// 壁 9.6m×2.7m、床 4.8m×4.8m で一巡する。壁はマスの境目(2.4mごと)に縦の目地を置かない＝どこで角になっても石が欠けない
const PATTERN = /* glsl */`
#ifdef WALL
const vec2 SIZE=vec2(9.6,2.7);
float row(int i){ return i<=0?0.:i==1?.36:i==2?.70:i==3?1.06:i==4?1.38:i==5?1.72:i==6?2.04:i==7?2.38:2.7; }
#else
const vec2 SIZE=vec2(4.8,4.8);
#endif
float per(float m){ return floor(SIZE.x*m+.5); }
vec2 P(float m){ return floor(SIZE*m+.5); }
#define NV(m) p*P(m)/SIZE, P(m)
void block(vec2 p, out vec4 e, out vec2 id){   // e: 石の左右下上の端
#ifdef WALL
  int r=0; for(int i=1;i<8;i++) if(p.y>row(i)) r=i; float R=float(r); e.zw=vec2(row(r),row(r+1)); float k0=floor(p.x/.6)-1.; e.xy=vec2(-99.,99.);
  for(int i=0;i<4;i++){ float k=k0+float(i), q=mod(k,16.), j=.3+.6*k+(mod(R,2.)<.5?-.15:.15)+(h1(vec2(q,R)+3.1)-.5)*.17; if(j<=p.x){ e.x=j; id=vec2(q,R); } else { e.y=j; break; } }
#else
  float R=floor(p.y/.6); e.zw=vec2(R,R+1.)*.6; R=mod(R,8.); float k0=floor(p.x/.8)-1.; e.xy=vec2(-99.,99.);
  for(int i=0;i<4;i++){ float k=k0+float(i), q=mod(k,6.), j=.8*k+(mod(R,2.)<.5?.2:.6)+(h1(vec2(q,R)+7.7)-.5)*.22; if(j<=p.x){ e.x=j; id=vec2(q,R+20.); } else { e.y=j; break; } }
#endif
}
/** x: 高さ(m, 石の面が0)  y: 石なら1・目地なら0  zw: 石の番号 */
vec4 stone(vec2 p){
  vec2 w=vec2(fbm(NV(5.),3),fbm(NV(5.)+.5,3)); vec2 q=p+w*.022; vec4 e; vec2 id; block(vec2(q.x,clamp(q.y,.0,SIZE.y-.0001)),e,id);
  vec2 c=.5*vec2(e.x+e.y,e.z+e.w), hs=.5*vec2(e.y-e.x,e.w-e.z)-.007; float R=.028+.02*h1(id+5.);
  vec2 d=abs(q-c)-hs+R; float sd=length(max(d,0.))+min(max(d.x,d.y),0.)-R;                 // 角の取れた石の輪郭
  float chip=max(0.,fbm(NV(6.),3)-.06)*.10+max(0.,vn(NV(19.))-.66)*.03; sd+=chip;
  float face=1.-smoothstep(-.024,.006,sd), a=h1(id), b=h1(id+11.);
  float big=fbm(NV(4.),4), mid=fbm(NV(17.),4), fine=fbm(NV(70.),3), pit=smoothstep(.66,.9,vn(NV(38.)))*smoothstep(.4,.7,vn(NV(7.)));
#ifdef WALL
  float top=(a-.5)*.011+(q.x-c.x)*(b-.5)*.016+big*.017+mid*.010+fine*.0026-pit*.005; float bot=-.024+mid*.008+fine*.005;
#else
  float top=(a-.5)*.005+big*.006+mid*.0045+fine*.0016-pit*.003; float bot=-.011+mid*.004+fine*.003;
#endif
  return vec4(mix(bot,top,face),face,id);
}
`;
const vert = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;
function bake(renderer, wall, w, h) {
  const make = body => {
    const rt = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: wall ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping, anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()) });
    const mat = new THREE.ShaderMaterial({ defines: wall ? { WALL: 1 } : {}, vertexShader: vert, fragmentShader: `precision highp float; varying vec2 vUv;\n${NOISE}${PATTERN}\nvoid main(){ vec2 p=vUv*SIZE; ${body} }`, depthTest: false, depthWrite: false });
    const s = new THREE.Scene(), m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); m.frustumCulled = false; s.add(m);
    renderer.setRenderTarget(rt); renderer.render(s, new THREE.Camera()); renderer.setRenderTarget(null); mat.dispose(); m.geometry.dispose(); return rt.texture;
  };
  // A: 高さ・色の濃さ・石か目地か・石ごとの色み   B: 傾きxy・くぼみの暗さ・ざらつき
  const A = make(`vec4 s=stone(p); float t=mix(.62,.70+.42*h1(s.zw+2.),s.y); t*=1.+fbm(NV(3.),5)*.55+fbm(NV(40.),4)*.55; t*=1.-.35*smoothstep(.58,.8,vn(NV(55.)))*smoothstep(.45,.7,vn(NV(2.5)));
    gl_FragColor=vec4((s.x+.04)/.06,clamp(t*.6,0.,1.),s.y,h1(s.zw+8.));`);
  const B = make(`float e=.0016, h=stone(p).x; vec2 g=vec2(stone(p+vec2(e,0.)).x-h,stone(p+vec2(0.,e)).x-h)/e; float o=0.; for(int i=0;i<8;i++){ float a=float(i)*.785; o+=max(0.,stone(p+vec2(cos(a),sin(a))*.016).x-h); }
    vec3 n=normalize(vec3(-g,1.)); gl_FragColor=vec4(n.xy*.5+.5,exp(-o*24.),.5+fbm(NV(6.),4));`);
  return { A, B };
}

const LIT = (steps, rays, day) => /* glsl */`
uniform sampler2D uA,uB,uMap; uniform vec3 uTorch,uDay; uniform float uFlame,uDayOn,uTime,uCeil; uniform vec3 uEye;
varying vec3 vP,vN,vT; varying vec2 vUv2; varying vec2 vEdge; varying float vKind; varying vec3 vMid;
float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float wn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float gpx; float oct(vec2 p, float f){ float w=1.-smoothstep(.22,.55,f*gpx); return w>0.?(wn(p*f+f)-.5)*w:0.; }
float grain(vec2 p){ return oct(p,52.)*.8+oct(mat2(.6,.8,-.8,.6)*p,131.)*.75+oct(p,320.)*.7+oct(mat2(.6,.8,-.8,.6)*p,760.)*.5; }
float solid(vec2 c){ if(c.x<0.||c.y<0.||c.x>${N - 1}.5||c.y>${N - 1}.5) return 0.; return texelFetch(uMap,ivec2(c),0).r; }
/** 迷路の壁に遮られず a から b が見えるか */
float sees(vec2 a, vec2 b){
  a=a/${CELL}+.5; b=b/${CELL}+.5; vec2 d=b-a, c=floor(a), e=floor(b), s=sign(d), inv=1./max(abs(d),1e-5), t=mix(a-c,c+1.-a,step(0.,d))*inv;
  for(int i=0;i<26;i++){ if(all(lessThan(abs(c-e),vec2(.5)))) return 1.; if(t.x<t.y){ c.x+=s.x; t.x+=inv.x; } else { c.y+=s.y; t.y+=inv.y; } if(min(t.x-inv.x,t.y-inv.y)>1.) return 1.; if(solid(c)>.5) return 0.; }
  return 1.; }
void main(){
  vec4 A=texture2D(uA,vUv2), B=texture2D(uB,vUv2); vec3 n=normalize(vN), t=normalize(vT), b=vKind>3.5?vec3(0.,0.,1.):vec3(0.,1.,0.);
  vec3 V=uEye-vP; float dist=length(V); V/=dist;
  vec2 nn=B.xy*2.-1.; vec2 up=mat2(.8,.6,-.6,.8)*(vUv2*SZ); gpx=max(length(dFdx(up)),length(dFdy(up))); float near=smoothstep(4.,.6,dist), c0=grain(up), grit=c0*near;   // 近づいたときの石の粒
  if(near>0.) nn+=(c0-vec2(grain(up+mat2(.8,.6,-.6,.8)*vec2(.0022,0.)),grain(up+mat2(.8,.6,-.6,.8)*vec2(0.,.0022))))*.55*near;
  vec3 nrm=normalize(t*nn.x+b*nn.y+n*sqrt(max(.05,1.-dot(nn,nn))));
  // 迷路の場所ごとのむら。同じ石積みの繰り返しを目立たなくする
  vec2 wp=vKind>3.5?vP.xz:vec2(dot(vP,t)+dot(vP,n)*3.7,vP.y); float m1=wn(wp*.55+9.), m2=wn(wp*vec2(1.7,.5)+3.), m3=wn(wp*2.6);
  float low=vKind>3.5?0.:smoothstep(.75,.0,vP.y+m3*.35), damp=clamp(smoothstep(.55,.85,m2*.65+m1*.45)*.8+low*.6,0.,1.);
  float tone=A.g/.6*(.80+.42*m1)*(1.+grit*.28-.20*near*smoothstep(.66,.80,wn(up*88.+40.))); tone*=1.-.42*damp;
  vec3 col=mix(vec3(.255,.238,.212),vec3(.215,.224,.228),A.a); col=mix(vec3(.21,.195,.17),col,A.b)*tone; col=mix(col,col*vec3(.80,.92,.74),damp*.45);
  if(vKind>4.5) col*=.62; else if(vKind>3.5) col*=.80;
  float rough=clamp(.78+(B.a-.5)*.6-.36*damp+(1.-A.b)*.2,.30,1.);
  // 隅の暗さ
  float occ=B.b; vec2 g=vP.xz/${CELL}+.5, c=floor(g), f=(g-c)*${CELL};
  if(vKind>3.5){ occ*=1.-.42*(solid(c+vec2(-1,0))*exp(-f.x*3.2)+solid(c+vec2(1,0))*exp(-(${CELL}-f.x)*3.2)+solid(c+vec2(0,-1))*exp(-f.y*3.2)+solid(c+vec2(0,1))*exp(-(${CELL}-f.y)*3.2)); }
  else occ*=(1.-.45*exp(-max(0.,vP.y)*3.4))*(1.-.35*exp(-max(0.,${H}-vP.y)*3.4))*(1.-.40*exp(-max(0.,vEdge.x)*3.4))*(1.-.40*exp(-max(0.,vEdge.y)*3.4));
  // 松明
  float ign=hash(gl_FragCoord.xy);
  vec3 L=uTorch-vP; float d2=dot(L,L); L/=sqrt(d2); vec3 mq=vP-vMid; vec2 q=vMid.xz+n.xz*.06+(vKind>3.5?clamp(mq.xz,vec2(-1.17),vec2(1.17)):t.xz*clamp(dot(mq,t),-1.17,1.17)); float vis=0.; vec2 side=normalize(vec2(-L.z,L.x)+1e-5);
  for(int i=0;i<${rays};i++) vis+=sees(uTorch.xz+side*((float(i)+ign)/${rays}.-.5)*.09,q); vis/=${rays}.;
  float shade=1.; vec2 lt=vec2(dot(L,t),dot(L,b)); float lz=max(dot(L,n),.45);   // 石の出っぱりが目地に落とす影
  if(vis>0.&&dist<9.){ float h0=max(A.r,texture2D(uA,vUv2,3.).r)*.06; vec2 st=lt/lz*.030/${steps}.; float up=.030/${steps}.; for(int i=0;i<${steps};i++){ float k=float(i)+.8; float h=texture2D(uA,vUv2+st*k/SZ,2.5).r*.06; shade=min(shade,1.-smoothstep(0.,.013,h-h0-up*k-.002)*.85); } shade=mix(shade,1.,smoothstep(6.,9.,dist)); }
  float ndl=max(dot(nrm,L),0.); vec3 Hf=normalize(L+V); float a2=rough*rough; a2*=a2; float nh=max(dot(nrm,Hf),0.), D=a2/pow(nh*nh*(a2-1.)+1.,2.), sp=.04*D*.25/max(.1,dot(L,Hf)*dot(L,Hf)*(rough+.5));
  float fall=uFlame/(d2*.8+2.3); vec3 fire=vec3(1.,.69,.43);
  vec3 o=fire*fall*vis*shade*ndl*(col+sp*.9*mix(.5,1.,A.b));
  o+=col*vec3(1.,.64,.37)*uFlame*occ*(.040/(1.+d2*.22))*mix(.35,1.,vis);                      // 壁どうしの照り返し
  // ゴールから差し込む外の光
  if(uDayOn>.5){ vec3 D0=uDay-vP; if(dot(D0,D0)<1300.){ float jit=ign; for(int i=0;i<${day};i++){ vec3 S=uDay+vec3(((float(i)+jit)/${day}.-.5)*2.1,0.,0.); vec3 l=S-vP; float r2=dot(l,l); l/=sqrt(r2); float cs=max(-l.z,0.);
    float w=max(dot(nrm,l)*.8+dot(n,l)*.2,0.)*cs*6.5/(3.1416*(r2+1.)); if(w>.0002) o+=vec3(.80,.92,1.05)*col*w*sees(S.xz+vec2(0.,.2),q)*7.*occ/${day}.; } } }
  gl_FragColor=vec4(o,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb+=(hash(gl_FragCoord.xy+fract(uTime)*61.)-.5)*(1.6/255.);
}`;
const VERT = /* glsl */`
attribute vec3 iPos; attribute vec4 iInfo; uniform sampler2D uA; uniform float uLod;
varying vec3 vP,vN,vT; varying vec2 vUv2; varying vec2 vEdge; varying float vKind; varying vec3 vMid;
float groove(float y){ float d=9.; float r[9]; r[0]=0.;r[1]=.36;r[2]=.70;r[3]=1.06;r[4]=1.38;r[5]=1.72;r[6]=2.04;r[7]=2.38;r[8]=2.7; for(int i=0;i<9;i++) d=min(d,abs(y-r[i])); return -.022*(1.-smoothstep(.006,.026,d)); }
void main(){
  float k=iInfo.x; vec3 n=k<.5?vec3(0,0,1):k<1.5?vec3(-1,0,0):k<2.5?vec3(0,0,-1):k<3.5?vec3(1,0,0):k<4.5?vec3(0,1,0):vec3(0,-1,0);
  vec3 t=(k>.5&&k<1.5)||(k>2.5&&k<3.5)?vec3(0,0,1):vec3(1,0,0); vec2 u=position.xy; vec3 p; float h;
  if(k<3.5){                                                                            // 壁。角が出っぱるか(-1)、引っこむか(+1)で端の納め方を変える
    float ed=u.x<0.?iInfo.y:iInfo.z, far=1.-abs(u.x)*2.; float y=u.y*(${H}+.08)+${H / 2}; p=iPos+t*u.x*${CELL}; p.y=y;
    vUv2=vec2((dot(p,t)+iInfo.w*${CELL})/9.6,clamp(y/${H},.002,.998)); h=(textureLod(uA,vUv2,uLod).r*.06-.04);
    if(ed<-.5){ h=mix(groove(y),h,smoothstep(0.,.10,far*${CELL / 2})); if(far<.001) p+=t*sign(u.x)*h; } else if(far<.001) p+=t*sign(u.x)*(ed>.5?.045:.012);
    p-=n*h*(1.-smoothstep(.01,.05,min(y,${H}-y)));
    vEdge=vec2(iInfo.y>.5?(u.x+.5)*${CELL}:9.,iInfo.z>.5?(.5-u.x)*${CELL}:9.);
  } else { float bx=mod(floor(iInfo.y/(u.x<0.?1.:2.)),2.), bz=mod(floor(iInfo.y/(u.y<0.?4.:8.)),2.); p=iPos+vec3(u.x,0.,u.y)*${CELL}; if(abs(u.x)>.499) p.x+=sign(u.x)*mix(.012,.045,bx); if(abs(u.y)>.499) p.z+=sign(u.y)*mix(.012,.045,bz); vec2 w=k>4.5?p.xz+vec2(1.3,.7):p.xz; vUv2=w/4.8; h=textureLod(uA,vUv2,uLod).r*.06-.04; if(k>4.5) h*=1.6; vEdge=vec2(9.); }
  p+=n*h; vP=p; vN=n; vT=t; vKind=k; vMid=iPos; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`;

/** 見えているマスの面だけを、近くは細かく遠くは粗く並べる */
export class Dungeon {
  constructor(renderer, light) {
    const big = light ? 2048 : 4096, wall = bake(renderer, true, big, light ? 576 : 1152), floor = bake(renderer, false, light ? 1024 : 2048, light ? 1024 : 2048);
    this.u = { uMap: { value: null }, uTorch: { value: new THREE.Vector3() }, uDay: { value: new THREE.Vector3() }, uFlame: { value: 1 }, uDayOn: { value: 1 }, uTime: { value: 0 }, uEye: { value: new THREE.Vector3() } };
    this.group = new THREE.Group(); this.sets = [];
    const add = (tex, isWall, nx, ny, cap, lod) => {
      const g = new THREE.PlaneGeometry(1, 1, nx, ny), ig = new THREE.InstancedBufferGeometry(); ig.index = g.index; ig.attributes.position = g.attributes.position;
      ig.setAttribute('iPos', new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3).setUsage(THREE.DynamicDrawUsage)); ig.setAttribute('iInfo', new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage)); ig.instanceCount = 0;
      const mat = new THREE.ShaderMaterial({ defines: { SZ: isWall ? 'vec2(9.6,2.7)' : 'vec2(4.8,4.8)' }, uniforms: { ...this.u, uA: { value: tex.A }, uB: { value: tex.B }, uLod: { value: lod } }, vertexShader: VERT, fragmentShader: light ? LIT(5, 2, 2) : LIT(9, 4, 5), side: THREE.DoubleSide });
      const m = new THREE.Mesh(ig, mat); m.frustumCulled = false; this.group.add(m); return { g: ig, cap, n: 0 };
    };
    const q = light ? .6 : 1; this.near = [add(wall, true, 96 * q | 0, 108 * q | 0, 64, light ? 2 : 3), add(floor, false, 60 * q | 0, 60 * q | 0, 48, light ? 3 : 4)]; this.far = [add(wall, true, 20, 22, 400, 5), add(floor, false, 12, 12, 300, 6)];
    const day = new THREE.Mesh(new THREE.PlaneGeometry(CELL + .06, H + .06), new THREE.ShaderMaterial({ vertexShader: 'varying vec3 p; void main(){ p=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec3 p; void main(){ gl_FragColor=vec4(mix(vec3(2.6,2.75,2.8),vec3(3.4,3.7,4.2),smoothstep(-1.4,1.4,p.y)),1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }));
    this.day = day; this.group.add(day);
  }
  setMaze(m) {
    this.m = m; const d = new Uint8Array(N * N * 4); for (let i = 0; i < N * N; i++) d[i * 4] = m.grid[i] ? 255 : 0;
    this.u.uMap.value?.dispose(); const t = new THREE.DataTexture(d, N, N); t.needsUpdate = true; this.u.uMap.value = t;
    this.day.position.set(m.exit[0] * CELL, H / 2, -CELL / 2 - .02); this.u.uDay.value.set(m.exit[0] * CELL, 1.4, -CELL / 2);
  }
  update(x, z, yaw, half) {
    const m = this.m, seen = new Map(), gx = x / CELL + .5, gz = z / CELL + .5, mark = (i, j) => { const k = j * N + i; if (!seen.has(k)) seen.set(k, [i, j]); };
    for (let a = -half; a <= half; a += .012) {
      const dx = -Math.sin(yaw + a), dz = -Math.cos(yaw + a); let i = Math.floor(gx), j = Math.floor(gz); const sx = Math.sign(dx) || 1, sz = Math.sign(dz) || 1, ix = 1 / Math.max(1e-6, Math.abs(dx)), iz = 1 / Math.max(1e-6, Math.abs(dz)); let tx = (dx > 0 ? i + 1 - gx : gx - i) * ix, tz = (dz > 0 ? j + 1 - gz : gz - j) * iz;
      while (open(m, i, j)) { mark(i, j); if (tx < tz) { i += sx; tx += ix; } else { j += sz; tz += iz; } }
    }
    const sets = [...this.near, ...this.far]; for (const s of sets) s.n = 0;
    const put = (wall, r, px, py, pz, k, a = 0, b = 0, w = 0) => { let s = (r < 5.5 ? this.near : this.far)[wall ? 0 : 1]; if (s.n >= s.cap) s = this.far[wall ? 0 : 1]; if (s.n >= s.cap) return; s.g.attributes.iPos.array.set([px, py, pz], s.n * 3); s.g.attributes.iInfo.array.set([k, a, b, w], s.n * 4); s.n++; };
    for (const [i, j] of [...seen.values()].sort((p, q) => Math.hypot(p[0] - gx, p[1] - gz) - Math.hypot(q[0] - gx, q[1] - gz))) {
      const cx = i * CELL, cz = j * CELL, r = Math.hypot(cx - x, cz - z); const rim = !open(m, i - 1, j) + 2 * !open(m, i + 1, j) + 4 * !open(m, i, j - 1) + 8 * !open(m, i, j + 1); put(false, r, cx, 0, cz, 4, rim); put(false, r, cx, H, cz, 5, rim);
      for (let k = 0; k < 4; k++) {
        const [a, b] = DIR[k]; if (open(m, i + a, j + b) || (j === 0 && k === 0)) continue;
        const [tx, tz] = b ? [1, 0] : [0, 1], end = s => !open(m, i + tx * s, j + tz * s) ? (j + tz * s < 0 ? -1 : 1) : open(m, i + a + tx * s, j + b + tz * s) ? -1 : 0;
        const line = (b ? j * 2 + b : i * 2 + a + 97), shift = (line * 7 + (line >> 2)) % 4;
        put(true, r, cx + a * CELL / 2, 0, cz + b * CELL / 2, k, end(-1), end(1), shift);
      }
    }
    for (const s of sets) { s.g.instanceCount = s.n; for (const a of ['iPos', 'iInfo']) s.g.attributes[a].needsUpdate = true; }
    this.day.visible = [...seen.values()].some(c => c[1] === 0); this.cells = seen.size;
  }
}
