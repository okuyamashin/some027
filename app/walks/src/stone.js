// 石積み・レンガ・木組み・岩壁の通路とそこに生える苔、奥の大理石の部屋。石の高さ・目地・汚れをGPUで一度だけ焼き、実際に凹凸のある面として並べる。
import * as THREE from 'three';
import { N, CELL, DIR, KIND, UP, RISE, open, inRoom, lift } from './mazepath.js';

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
#define NA(a,b) p*floor(SIZE*vec2(a,b)+.5)/SIZE, floor(SIZE*vec2(a,b)+.5)
#define NV(m) p*P(m)/SIZE, P(m)
void block(vec2 p, out vec4 e, out vec2 id){   // e: 石の左右下上の端
#ifdef BRICK
  float R=floor(p.y/.075), hd=mod(R,2.), L=hd>.5?.12:.24, k=floor((p.x-(hd>.5?0.:.06))/L); e=vec4(k*L+(hd>.5?0.:.06),0.,R*.075,(R+1.)*.075); e.y=e.x+L; id=vec2(mod(k,9.6/L)+hd*50.,R);   // 長手と小口を一段おきに積む
#elif defined(WALL)
  int r=0; for(int i=1;i<8;i++) if(p.y>row(i)) r=i; float R=float(r); e.zw=vec2(row(r),row(r+1)); float k0=floor(p.x/.6)-1.; e.xy=vec2(-99.,99.);
  for(int i=0;i<4;i++){ float k=k0+float(i), q=mod(k,16.), j=.3+.6*k+(mod(R,2.)<.5?-.15:.15)+(h1(vec2(q,R)+3.1)-.5)*.17; if(j<=p.x){ e.x=j; id=vec2(q,R); } else { e.y=j; break; } }
#else
  float R=floor(p.y/.6); e.zw=vec2(R,R+1.)*.6; R=mod(R,8.); float k0=floor(p.x/.8)-1.; e.xy=vec2(-99.,99.);
  for(int i=0;i<4;i++){ float k=k0+float(i), q=mod(k,6.), j=.8*k+(mod(R,2.)<.5?.2:.6)+(h1(vec2(q,R)+7.7)-.5)*.22; if(j<=p.x){ e.x=j; id=vec2(q,R+20.); } else { e.y=j; break; } }
#endif
}
#ifdef MARBLE
// 大理石の筋と曇り。板の継ぎ目や色分けは描くときに決める
vec4 stone(vec2 p){ p+=vec2(fbm(NV(.8),5),fbm(NV(.8)+.5,5))*1.1; float a=abs(fbm(NV(.6),6)), cloud=.5+fbm(NV(1.3),5)*1.5; p+=.77; float b=abs(fbm(NV(1.9),5)), k=smoothstep(.42,.62,vn(NV(.9)));
  return vec4(0.,1.,clamp((1.-smoothstep(0.,.022,a))*.75+exp(-a*17.)*.42+(1.-smoothstep(0.,.016,b))*.45*k,0.,1.),clamp(cloud,0.,1.)); }
#elif defined(WOOD)
// 横に張った板。17cmと13cmが交互。木目は板ごとにずらす。継ぎ目は柱の裏にだけ来る
vec4 stone(vec2 p){
  float k=floor(p.y/.3), f=p.y-k*.3, up=step(.17,f), w=up>.5?.13:.17, y=(up>.5?f-.17:f)-w*.5; vec2 id=vec2(k,up); float a=h1(id+.5), b=h1(id+7.5), x0=p.x;
  p.x+=a*9.6; float warp=fbm(NA(.9,7.),3), ring=sin((y*58.+warp*22.+b*20.)*1.7), g=fbm(NA(1.6,95.),4), fine=fbm(NA(5.,260.),3);
  vec2 kc=vec2(floor(p.x/.8),k*2.+up); vec2 kp=vec2((kc.x+.2+.6*h1(kc))*.8,(h1(kc+3.)-.5)*w*.6); vec2 kd=(vec2(p.x,y)-kp)*vec2(.6,1.); float kn=length(kd)/(.010+.012*h1(kc+5.)), knot=step(.55,h1(kc+9.))*(1.-smoothstep(.8,1.5,kn));
  float edge=w*.5-.004-abs(y)+fbm(NA(2.,2.),3)*.007, jd=mod(k,2.)<.5?abs(mod(x0,2.4)-1.2)-.003:1.; edge=min(edge,jd); float face=smoothstep(-.002,.007,edge);
  float crack=smoothstep(.20,.30,fbm(NA(.7,34.),3))*smoothstep(.45,.75,vn(NA(.8,5.)));
  float top=(a-.5)*.010+y*(b-.5)*.10+ring*.0009+g*.0045+fine*.0016-crack*.007-knot*.002*(1.+sin(kn*9.));
  return vec4(mix(-.034,top,face),face*(1.-crack*.8),.5+ring*.16+g*.9-knot*.55,a); }
#elif defined(ROCK)
// 割れた岩肌。大小の割れ面が、それぞれ別の向きに傾いている
vec4 facet(vec2 p, float m){ vec2 P0=P(m), q=p*P0/SIZE, i=floor(q); float d1=9.,d2=9.; vec2 v=vec2(0.),id=v; for(int y=-1;y<2;y++) for(int x=-1;x<2;x++){ vec2 c=i+vec2(x,y), h=mod(c,P0); vec2 e=c+vec2(h1(h),h1(h+31.))-q; float d=dot(e,e); if(d<d1){ d2=d1; d1=d; v=e; id=h; } else d2=min(d2,d); }
  return vec4(dot(v,vec2(h1(id+3.),h1(id+17.))-.5)*2.+(h1(id+23.)-.5),sqrt(d2)-sqrt(d1),h1(id+41.),0.); }
vec4 stone(vec2 p){ vec2 q=p+vec2(fbm(NV(3.),4),fbm(NV(3.)+.5,4))*.16; vec4 A=facet(q,2.2), B=facet(q+.7,6.5), C=facet(q+.3,17.);
  float cr=(1.-smoothstep(0.,.012+.05*vn(NV(4.)),A.y))*smoothstep(.52,.70,vn(NV(1.7))), h=A.x*.021+B.x*.013+C.x*.0022+fbm(NV(9.),5)*.013+fbm(NV(60.),3)*.003-cr*.010;
  return vec4(clamp(h-.008,-.039,.019),1.-cr*.55,.5+(A.z-.5)*.25+(B.z-.5)*.22+fbm(NV(5.),5)*.7,A.z); }
#else
/** x: 高さ(m, 石の面が0)  y: 石なら1・目地なら0  zw: 石の番号 */
vec4 stone(vec2 p){
  vec2 w=vec2(fbm(NV(5.),3),fbm(NV(5.)+.5,3)); 
#ifdef BRICK
  w*=.32;
#endif
  vec2 q=p+w*.022; vec4 e; vec2 id; block(vec2(q.x,clamp(q.y,.0,SIZE.y-.0001)),e,id);
  vec2 c=.5*vec2(e.x+e.y,e.z+e.w), hs=.5*vec2(e.y-e.x,e.w-e.z)-.007; float R=.028+.02*h1(id+5.);
#ifdef BRICK
  hs=.5*vec2(e.y-e.x,e.w-e.z)-.0045-.002*h1(id+5.); R=.005+.006*h1(id+6.);
#endif
 
  vec2 d=abs(q-c)-hs+R; float sd=length(max(d,0.))+min(max(d.x,d.y),0.)-R;                 // 角の取れた石の輪郭
  float chip=max(0.,fbm(NV(6.),3)-.06)*.10+max(0.,vn(NV(19.))-.66)*.03; 
#ifdef BRICK
  chip=max(0.,fbm(NV(10.),3)-.10)*.05*step(.45,h1(id+3.)); sd+=chip; float face=1.-smoothstep(-.005,.0025,sd),
#else
  sd+=chip; float face=1.-smoothstep(-.024,.006,sd),
#endif
  a=h1(id), b=h1(id+11.);
  float big=fbm(NV(4.),4), mid=fbm(NV(17.),4), fine=fbm(NV(70.),3), pit=smoothstep(.66,.9,vn(NV(38.)))*smoothstep(.4,.7,vn(NV(7.)));
#ifdef BRICK
  float top=(a-.5)*.007+(q.x-c.x)*(b-.5)*.03+mid*.0035+fine*.0022-pit*.003-step(.93,h1(id+9.))*.006; float bot=-.010+mid*.005+fine*.004;
#elif defined(WALL)
  float top=(a-.5)*.011+(q.x-c.x)*(b-.5)*.016+big*.017+mid*.010+fine*.0026-pit*.005; float bot=-.024+mid*.008+fine*.005;
#else
  float top=(a-.5)*.005+big*.006+mid*.0045+fine*.0016-pit*.003; float bot=-.011+mid*.004+fine*.003;
#endif
  return vec4(mix(bot,top,face),face,id);
}
#endif
`;
const vert = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;
function bake(renderer, wall, w, h, kind = '') {
  const make = body => {
    const rt = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()) });
    const mat = new THREE.ShaderMaterial({ defines: { ...(wall && { WALL: 1 }), ...(kind && { [kind]: 1 }) }, vertexShader: vert, fragmentShader: `precision highp float; varying vec2 vUv;\n${NOISE}${PATTERN}\nvoid main(){ vec2 p=vUv*SIZE; ${body} }`, depthTest: false, depthWrite: false });
    const s = new THREE.Scene(), m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); m.frustumCulled = false; s.add(m);
    renderer.setRenderTarget(rt); renderer.render(s, new THREE.Camera()); renderer.setRenderTarget(null); mat.dispose(); m.geometry.dispose(); return rt.texture;
  };
  // A: 高さ・色の濃さ・石か目地か・石ごとの色み   B: 傾きxy・くぼみの暗さ・ざらつき
  const A = make(kind === 'MARBLE' ? `vec4 s=stone(p); gl_FragColor=vec4(.04/.06,s.z,1.,s.w);` : kind === 'WOOD' || kind === 'ROCK' ? `vec4 s=stone(p); gl_FragColor=vec4((s.x+.04)/.06,clamp((.35+s.z*1.1)*.6*mix(.45,1.,s.y),0.,1.),s.y,s.w);` : `vec4 s=stone(p); float t=mix(.62,.70+.42*h1(s.zw+2.),s.y); t*=1.+fbm(NV(3.),5)*.55+fbm(NV(40.),4)*.55; t*=1.-.35*smoothstep(.58,.8,vn(NV(55.)))*smoothstep(.45,.7,vn(NV(2.5)));
    gl_FragColor=vec4((s.x+.04)/.06,clamp(t*.6,0.,1.),s.y,h1(s.zw+8.));`);
  const B = make(`float e=.0016, h=stone(p).x; vec2 g=vec2(stone(p+vec2(e,0.)).x-h,stone(p+vec2(0.,e)).x-h)/e; float o=0.; for(int i=0;i<8;i++){ float a=float(i)*.785; o+=max(0.,stone(p+vec2(cos(a),sin(a))*${kind === 'BRICK' ? '.007' : '.016'}).x-h); }
    vec3 n=normalize(vec3(-g,1.)); gl_FragColor=vec4(n.xy*.5+.5,exp(-o*${kind === 'BRICK' ? '40.' : '24.'}),.5+fbm(NV(6.),4));`);
  return { A, B };
}

// 苔。迷路のマスごとの濃さ(uMap.g)に、立体のむらを掛けて、生えるところと厚みを決める。頂点とピクセルで同じ式を使う
const MOSS = /* glsl */`
float h3(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float n3(vec3 p){ vec3 i=floor(p), f=p-i; f=f*f*(3.-2.*f); vec2 o=vec2(0,1);
  return mix(mix(mix(h3(i),h3(i+o.yxx),f.x),mix(h3(i+o.xyx),h3(i+o.yyx),f.x),f.y),mix(mix(h3(i+o.xxy),h3(i+o.yxy),f.x),mix(h3(i+o.xyy),h3(i+o.yyy),f.x),f.y),f.z); }
float mossAt(vec3 p){
#ifdef MARBLE
 return 0.;
#endif
 return texture2D(uMap,(p.xz/${CELL}+.5)/${N}.).g; }
const mat3 TURN=mat3(.36,.48,-.8,-.8,.6,0.,.48,.64,.6);   // 格子の向きが壁とそろわないように回す
float mossBody(vec3 p, float M){ vec3 q=TURN*p; return M*.98-.69+(n3(q*1.5)-.5)*1.0+(n3(q*6.+3.)-.5)*.55+(n3(q*21.)-.5)*.30+M*(.22*exp(-max(0.,p.y)*1.6)-.16*smoothstep(1.9,2.7,p.y)); }
float mossThick(float s){ return .026*smoothstep(0.,.42,s); }
`;

const LIT = (steps, rays, day) => /* glsl */`
uniform sampler2D uA,uB,uMap; uniform vec3 uTorch,uDay; uniform float uFlame,uDayOn,uTime,uCeil; uniform vec3 uEye;
varying vec3 vG,vB; varying vec2 vH; varying float vDeep; uniform vec4 uLeaf[2],uRoom,uGate; const float PR=.42; varying vec3 vP,vN,vT; varying vec2 vUv2; varying vec2 vEdge; varying float vKind; varying vec3 vMid,vBase;
float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float wn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
${MOSS}
float gpx; float oct(vec2 p, float f){ float w=1.-smoothstep(.22,.55,f*gpx); return w>0.?(wn(p*f+f)-.5)*w:0.; }
float grain(vec2 p){ return oct(p,52.)*.8+oct(mat2(.6,.8,-.8,.6)*p,131.)*.75+oct(p,320.)*.7+oct(mat2(.6,.8,-.8,.6)*p,760.)*.5; }
float solid(vec2 c){ if(c.x<0.||c.y<0.||c.x>${N - 1}.5||c.y>${N - 1}.5) return 0.; return texelFetch(uMap,ivec2(c),0).r; }
/** 迷路の壁に遮られず a から b が見えるか */
float posts(vec2 c, vec2 a, vec2 d){   // 木組みの柱が落とす影
  if(c.x<0.||c.y<0.||c.x>${N - 1}.5||c.y>${N - 1}.5) return 1.; vec4 m=texelFetch(uMap,ivec2(c),0); if(m.b<.5) return 1.; float k=floor(m.a*15.+.5), v=1., dd=max(dot(d,d),1e-6);
  for(int i=0;i<4;i++){ if(mod(k,2.)>.5){ vec2 o=i==0?vec2(0,-1):i==1?vec2(1,0):i==2?vec2(0,1):vec2(-1,0); vec2 q=c+.5+o*.475-a; v*=smoothstep(.024,.034,length(d*clamp(dot(q,d)/dd,0.,1.)-q)); } k=floor(k*.5); } return v; }
vec2 pillar(int i){ return vec2(i<2?uRoom.x+1.65:uRoom.z-1.65,(i==0||i==2)?uRoom.y+1.65:uRoom.w-1.65); }
#ifdef MARBLE
/** 磨いた面に映る部屋。箱と4本の柱だけを光線で追い、松明の明るさで塗る */
vec3 mirror(vec3 p, vec3 d){
  vec3 lo=vec3(uRoom.x,0.,uRoom.y), hi=vec3(uRoom.z,${H * 2},uRoom.w), k=(mix(lo,hi,step(0.,d))-p)/(abs(d)+1e-5)*sign(d+1e-6); float T=min(k.x,min(k.y,k.z)); vec3 n=T==k.x?vec3(-sign(d.x),0,0):T==k.y?vec3(0,-sign(d.y),0):vec3(0,0,-sign(d.z)); vec3 h=p+d*T; vec3 alb=vec3(.40,.385,.36);
  if(n.y>.5){ if(mod(floor((h.x-uRoom.x)/1.2)+floor((h.z-uRoom.y)/1.2),2.)>.5) alb=vec3(.03); } else if(abs(n.y)<.5){ if(h.y<.36||abs(h.y-2.7)<.12||h.y>5.16) alb=vec3(.035); if(h.y<2.7&&min(length(h.xz-uGate.xy),length(h.xz-uGate.zw))<1.2) alb=vec3(.055,.034,.022); }
  float A=dot(d.xz,d.xz); for(int i=0;i<4;i++){ vec2 o=p.xz-pillar(i); float b=dot(o,d.xz), c=dot(o,o)-PR*PR, q=b*b-A*c; if(q>0.&&c>.0){ float t=(-b-sqrt(q))/A; if(t>.02&&t<T){ T=t; h=p+d*t; n=vec3(normalize(o+d.xz*t),0.).xzy; alb=vec3(.40,.385,.36)*(.8+.2*cos(atan(n.z,n.x)*20.)); } } }
  vec3 L=uTorch-h; float d2=dot(L,L); return alb*uFlame*(vec3(1.,.69,.43)*max(dot(n,L)/sqrt(d2),0.)/(d2*.8+2.3)+vec3(1.,.64,.37)*.10/(1.+d2*.22)); }
#endif
float cr2(vec2 a, vec2 b){ return a.x*b.y-a.y*b.x; }
float leaves(vec2 a, vec2 b){ float v=1.; for(int i=0;i<2;i++){ vec2 q=uLeaf[i].xy-a, e=uLeaf[i].zw-uLeaf[i].xy, d=b-a; float k=cr2(d,e); if(abs(k)>1e-6){ float t=cr2(q,e)/k, u=cr2(q,d)/k; if(t>0.&&t<1.&&u>0.&&u<1.) v=0.; } }
  return v; }
float columns(vec2 a, vec2 b){ float v=1.; vec2 d=b-a; for(int i=0;i<4;i++){ vec2 q=pillar(i)-a; float h=clamp(dot(q,d)/max(dot(d,d),1e-6),0.,1.), w=.004+.055*(1.-h); v*=smoothstep(PR-.02-w,PR-.02+w,length(d*h-q)); } return v; }   // 柱の影。遠くへ落ちるほど縁がぼける   // 扉の板がさえぎる影
float sees(vec2 a, vec2 b){ float v=1.;
  a=a/${CELL}+.5; b=b/${CELL}+.5; vec2 d=b-a, c=floor(a), e=floor(b), s=sign(d), inv=1./max(abs(d),1e-5), t=mix(a-c,c+1.-a,step(0.,d))*inv;
  for(int i=0;i<26;i++){ v*=posts(c,a,d); if(v<.01) return 0.; if(all(lessThan(abs(c-e),vec2(.5)))) return v; if(t.x<t.y){ c.x+=s.x; t.x+=inv.x; } else { c.y+=s.y; t.y+=inv.y; } if(min(t.x-inv.x,t.y-inv.y)>1.) return v; if(solid(c)>.5) return 0.; }
  return v; }
void main(){
  vec4 A=texture2D(uA,vUv2), B=texture2D(uB,vUv2); vec3 n=normalize(vN), t=normalize(vT), b=normalize(vB);
  vec3 V=uEye-vP; float dist=length(V); V/=dist;
  vec2 nn=B.xy*2.-1.;
#ifdef ROCK
  nn*=1.35;
#endif
  vec2 up=mat2(.8,.6,-.6,.8)*(vUv2*SZ);
#ifdef WOOD
  up=vUv2*SZ*vec2(.10,1.);
#endif
  gpx=max(length(dFdx(up)),length(dFdy(up))); float near=smoothstep(4.,.6,dist), c0=grain(up), grit=c0*near;   // 近づいたときの石の粒
  if(near>0.) nn+=(c0-vec2(grain(up+mat2(.8,.6,-.6,.8)*vec2(.0022,0.)),grain(up+mat2(.8,.6,-.6,.8)*vec2(0.,.0022))))*.55*near;
  vec3 nrm=normalize(t*nn.x+b*nn.y+n*sqrt(max(.05,1.-dot(nn,nn))));
  // 迷路の場所ごとのむら。同じ石積みの繰り返しを目立たなくする
  vec2 wp=vKind>3.5?vP.xz:vec2(dot(vP,t)+dot(vP,n)*3.7,vP.y); 
#if defined(ROCK)||defined(FRAME)
  wp=vBase.xy+vBase.zz*vec2(.8,.6);
#endif
  float m1=wn(wp*.55+9.), m2=wn(wp*vec2(1.7,.5)+3.), m3=wn(wp*2.6);
  float low=vKind>3.5?0.:smoothstep(.75,.0,vH.x+m3*.35), damp=clamp(smoothstep(.55,.85,m2*.65+m1*.45)*.8+low*.6,0.,1.);
  float tone=A.g/.6*(.80+.42*m1)*(1.+grit*.28-.20*near*smoothstep(.66,.80,wn(up*88.+40.))); tone*=1.-.42*damp;
  float rough=clamp(.78+(B.a-.5)*.6-.36*damp+(1.-A.b)*.2,.30,1.);
  vec3 col=mix(vec3(.255,.238,.212),vec3(.215,.224,.228),A.a); col=mix(vec3(.21,.195,.17),col,A.b)*tone; col=mix(col,col*vec3(.80,.92,.74),damp*.45);

#ifdef BRICK
  col=mix(vec3(.172,.088,.060),vec3(.118,.068,.052),smoothstep(.2,.8,A.a)); col=mix(col,vec3(.074,.056,.050),step(.92,A.a)); col=mix(col,vec3(.196,.128,.088),step(A.a,.10));
  float soot=smoothstep(.45,.8,m2*.5+m3*.6); col=mix(col,vec3(dot(col,vec3(.4,.4,.2))),.18+.35*soot)*(1.-.30*soot); col=mix(col,vec3(.24,.225,.20),.40*smoothstep(.62,.85,wn(wp*1.9+60.)*.7+wn(wp*8.)*.35));   // 煤けと、吹き出した石灰
  col=mix(vec3(.150,.136,.115),col,A.b)*tone*1.15;
#endif

#ifdef WOOD
  col=mix(vec3(.135,.088,.052),vec3(.092,.066,.046),A.a); col=mix(col,vec3(dot(col,vec3(.4,.4,.2)))*1.1,.45*smoothstep(.35,.8,m1)); col*=pow(max(A.g/.6,.02),1.3)*(.72+.45*m1)*(1.+grit*.22)*(1.-.35*damp); rough=.72-.22*damp+(1.-A.b)*.2;
#endif
#ifdef MARBLE
  { vec2 dx=dFdx(vUv2), dy=dFdy(vUv2), mu=vUv2; float ink=0., joint=0.; vec2 sl=vec2(0.);
#ifndef PILLAR
    vec2 w=vKind>3.5?vP.xz-uRoom.xy:vec2(dot(vP-vec3(uRoom.x,0.,uRoom.y),t),vH.x), size=vKind>3.5?vec2(1.2):vec2(1.2,.9), c=floor(w/size), f=w-c*size, aw=vec2(length(vec2(dFdx(w.x),dFdy(w.x))),length(vec2(dFdx(w.y),dFdy(w.y))))+1e-4; vec2 ed=min(f,size-f); vec2 ln=(1.-smoothstep(vec2(.0015),vec2(.0015)+aw*1.2,ed))*min(vec2(1.),.004/aw); joint=max(ln.x,ln.y);
    float id=hash(c+floor(vMid.xz*3.+vKind*7.)*0.+vKind*13.7+dot(vG,vec3(3.1,5.3,7.7))); if(vKind>3.5&&vKind<4.5) ink=mod(c.x+c.y,2.); 
    if(vKind<3.5){ float a=length(vec2(dFdx(vH.x),dFdy(vH.x)))+1e-4, e=min(abs(vH.x-.36),min(abs(abs(vH.x-2.7)-.12),abs(vH.y-.24))); ink=vH.x<.36||abs(vH.x-2.7)<.12||vH.y<.24?1.:0.; joint=mix(joint,0.,ink)+(1.-smoothstep(.002,.002+a*1.2,e))*min(1.,.006/a); if(ink>.5) id=.3; }
    mu+=vec2(id*7.13,id*3.71); sl=(vec2(hash(c+3.+id),hash(c+9.+id))-.5)*.010;
#endif
    vec4 V=textureGrad(uA,mu,dx,dy); vec3 pale=mix(vec3(.34,.342,.335),vec3(.275,.278,.280),V.a); pale=mix(pale,vec3(.135,.130,.128),V.g*.80); vec3 deep=mix(vec3(.016,.021,.019),vec3(.034,.046,.040),V.a); deep=mix(deep,vec3(.34,.325,.29),V.g*V.g*.85);
    col=mix(pale,deep,ink)*(1.-.75*joint); rough=mix(.24,.17,ink)+.16*smoothstep(.45,.8,m1*.5+m3*.5)+joint*.4; nrm=normalize(n+t*(sl.x+(wn(wp*3.1)-.5)*.010)+b*(sl.y+(wn(wp*3.1+40.)-.5)*.010)); }
#endif
#ifdef ROCK
  col=mix(vec3(.205,.180,.150),vec3(.150,.150,.146),smoothstep(.3,.7,m1+(A.a-.5)*.3)); col=mix(col,vec3(.190,.130,.085),.45*smoothstep(.52,.80,m2*.7+wn(wp*vec2(5.,1.1)+20.)*.4)); col*=A.g/.6*(1.+grit*.30*near)*(1.-.45*damp)*mix(.7,1.,A.b); rough=mix(.88,.42,damp);
#endif
  if(vKind>4.5) col*=.62; else if(vKind>3.5) col*=.80;
  float M=mossAt(vBase), cover=0.;
#ifdef DOOR
  M=0.; { vec2 l=vBase.xy; float bd=9.; for(int i=0;i<3;i++) bd=min(bd,abs(l.y-(i==0?.42:i==1?1.33:2.24))); float dn=(wn(l*38.)-.5)*.006, band=1.-smoothstep(.046,.050,bd+dn);   // 帯鉄・鋲・引き輪
    vec2 sc=vec2(fract(l.x/.165)-.5,0.)*.165; sc.y=bd; float sd=length(sc), stud=1.-smoothstep(.015,.017,sd); vec2 rc=l-vec2(1.02,1.08); float rr=length(rc), ring=1.-smoothstep(.011,.014,abs(rr-.075)), boss=1.-smoothstep(.026,.029,length(rc-vec2(0.,.078)));
    float iron=max(max(band,stud),max(ring,boss)); vec3 im=mix(vec3(.050,.046,.044),vec3(.115,.058,.032),smoothstep(.45,.8,wn(l*9.)*.6+wn(l*41.)*.45)); col=mix(col,im*(.8+grit*.5),iron); rough=mix(rough,.42,iron);
    vec2 bump=sc*sign(vec2(1.,l.y-1.33))*stud*38.+rc/max(rr,.001)*ring*(rr-.075)*60.; nrm=normalize(mix(nrm,n,iron*.7)+(t*bump.y+b*bump.x)*.8*iron); col*=1.-.55*(1.-iron)*(1.-smoothstep(.0,.03,abs(bd-.05)))-.4*(1.-iron)*(1.-smoothstep(.0,.025,abs(rr-.085))); }
#endif
  vec3 fuzz=vec3(0.);
  if(M>.02){
    float s0=mossBody(vBase,M)+(1.-A.b)*.20*M-(vKind>3.5&&vKind<4.5?.30:0.), e=.012; col*=1.-.25*M; rough=mix(rough,rough*.72,M*.6);
    cover=smoothstep(-.02,.10,s0+(grain(up)*.18));
    if(cover>.001){ vec3 gm=vec3(mossBody(vBase+t*e,M),mossBody(vBase+b*e,M),0.)-mossBody(vBase,M); vec3 mn=normalize(n-(t*gm.x+b*gm.y)*(.026/e)*1.1*(1.-smoothstep(.25,.6,s0)*.6));
      vec3 T=TURN*vBase; float tuft=n3(T*55.)*.6+n3(T*118.+9.)*.4, tip=n3(T*250.+4.)*(1.-smoothstep(.2,.6,250.*gpx))+.5*smoothstep(.2,.6,250.*gpx); vec3 jig=vec3(n3(T*140.),n3(T*140.+17.),n3(T*140.+41.))-.5;
      mn=normalize(mn+jig*1.1*(1.-smoothstep(.25,.6,140.*gpx))); nrm=normalize(mix(nrm,mn,cover));
      float dry=n3(T*2.3+8.); vec3 mc=mix(vec3(.014,.021,.007),mix(vec3(.053,.072,.024),vec3(.090,.086,.037),dry*dry),clamp((tuft-.5)*1.5+(tip-.5)*.9+.45,0.,1.)); mc*=.65+.6*smoothstep(0.,.4,s0);
      col=mix(col*(1.-.35*smoothstep(-.15,.0,s0)),mc,cover); rough=mix(rough,1.,cover); fuzz=mc*cover*pow(1.-max(dot(n,V),0.),2.)*1.3; }
  }
  // 隅の暗さ
  float occ=mix(B.b,1.,cover*.8); vec2 g=vP.xz/${CELL}+.5, c=floor(g), f=(g-c)*${CELL};
  if(vKind>3.5){ occ*=1.-.42*(solid(c+vec2(-1,0))*exp(-f.x*3.2)+solid(c+vec2(1,0))*exp(-(${CELL}-f.x)*3.2)+solid(c+vec2(0,-1))*exp(-f.y*3.2)+solid(c+vec2(0,1))*exp(-(${CELL}-f.y)*3.2)); }
  else occ*=(1.-.45*exp(-max(0.,vH.x)*3.4))*(1.-.35*exp(-max(0.,vH.y)*3.4))*(1.-.40*exp(-max(0.,vEdge.x)*3.4))*(1.-.40*exp(-max(0.,vEdge.y)*3.4));
#ifdef WOOD
#ifndef FRAME
  { vec3 l=vP-vMid; if(vKind<3.5) occ*=1.-.55*exp(-max(0.,abs(dot(l,t))-.085)*13.); else if(vKind>4.5) occ*=(1.-.5*mod(vEdge.x,2.)*exp(-max(0.,abs(l.z)-.085)*11.))*(1.-.5*floor(vEdge.x/2.)*exp(-max(0.,abs(l.x)-.085)*11.)); }
#endif
#endif
#ifdef ROCK
  occ*=mix(.38,1.,smoothstep(-.16,.06,vDeep));
#endif
#ifdef MARBLE
  occ=max(occ,.35);
#ifndef PILLAR
  if(vKind>3.5) for(int i=0;i<4;i++) occ*=1.-.55*exp(-max(0.,length(vP.xz-pillar(i))-.55)*4.5);
#endif
#endif
  // 松明
  uvec2 iq=uvec2(gl_FragCoord.xy)*uvec2(1597334673u,3812015801u); uint ih=(iq.x^iq.y)*1597334673u; ih^=ih>>15; ih*=2246822519u; ih^=ih>>13; float ign=float(ih>>8)/16777216.;
  vec3 L=uTorch-vP; float d2=dot(L,L); L/=sqrt(d2); vec3 mq=vP-vMid; vec2 q=vMid.xz+vG.xz*.06+(vKind>3.5?clamp(mq.xz,vec2(-1.17),vec2(1.17)):t.xz*clamp(dot(mq,t),-1.17,1.17));
#ifdef PILLAR
  q=vP.xz+vG.xz*.07;
#elif defined(FRAME)
  q=vP.xz+vG.xz*.012;
#endif
  float vis=0.; vec2 side=normalize(vec2(-L.z,L.x)+1e-5);
  for(int i=0;i<${rays};i++) { vec2 o=uTorch.xz+side*((float(i)+ign)/${rays}.-.5)*.09; vis+=sees(o,q)*leaves(o,q); } vis*=columns(uTorch.xz,q)/${rays}.;
  float shade=1.; vec2 lt=vec2(dot(L,t),dot(L,b)); float lz=max(dot(L,n),.45);   // 石の出っぱりが目地に落とす影
  
#ifndef MARBLE
  if(vis>0.&&dist<9.){ float h0=max(A.r,texture2D(uA,vUv2,3.).r)*.06; vec2 st=lt/lz*.030/${steps}.; float up=.030/${steps}.; for(int i=0;i<${steps};i++){ float k=float(i)+.8; float h=texture2D(uA,vUv2+st*k/SZ,2.5).r*.06; shade=min(shade,1.-smoothstep(0.,.013,h-h0-up*k-.002)*.85); } shade=mix(shade,1.,max(cover,smoothstep(6.,9.,dist))); }
#endif
 
  float ndl=max(dot(nrm,L),0.); vec3 Hf=normalize(L+V); float a2=rough*rough; a2*=a2; float nh=max(dot(nrm,Hf),0.), D=min(a2/pow(nh*nh*(a2-1.)+1.,2.),160.), sp=.04*D*.25/max(.1,dot(L,Hf)*dot(L,Hf)*(rough+.5));
  float fall=uFlame/(d2*.8+2.3); vec3 fire=vec3(1.,.69,.43);
  vec3 o=fire*fall*vis*shade*ndl*(col+sp*.9*mix(.5,1.,A.b)*(1.-cover));
  o+=fire*fall*vis*fuzz*max(.2,dot(n,L)); o+=col*vec3(1.,.64,.37)*uFlame*occ*(AMB/(1.+d2*.22))*mix(.35,1.,vis);                      // 壁どうしの照り返し
#ifdef MARBLE
  { float nv=max(dot(nrm,V),0.), F=.065+.935*pow(1.-nv,5.); o+=mirror(vP+vG*.01,reflect(-V,nrm))*F*(1.-smoothstep(.2,.55,rough)*.75)*mix(1.,occ,.4); }
#endif
  // 入口の階段の上から差し込む外の光。天井の下をくぐれる分だけ届く
  if(uDayOn>.5){ vec3 D0=uDay-vP; if(dot(D0,D0)<1300.){ float jit=ign; for(int i=0;i<${day};i++){ vec3 S=uDay+vec3(((float(i)+jit)/${day}.-.5)*2.1,0.,0.); vec3 l=S-vP; float r2=dot(l,l); l/=sqrt(r2); float cs=max(l.z,0.), zE=${(N - .5) * CELL}; if(vP.z<zE) cs*=1.-smoothstep(2.0,2.9,mix(vP.y,S.y,(zE-vP.z)/max(S.z-vP.z,.01)));
   
    float w=max(dot(nrm,l)*.8+dot(n,l)*.2,0.)*cs*6.5/(3.1416*(r2+1.)); if(w>.0002) o+=vec3(.80,.92,1.05)*col*w*sees(S.xz-vec2(0.,.2),q)*24.*occ/${day}.; } } }
  gl_FragColor=vec4(o,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb+=(hash(gl_FragCoord.xy+fract(uTime)*61.)-.5)*(1.6/255.);
}`;
const VERT = /* glsl */`
attribute vec3 iPos; attribute vec4 iInfo; uniform sampler2D uA,uMap; uniform float uLod;
varying vec3 vP,vN,vT,vG,vB; varying vec2 vUv2,vEdge,vH; varying float vKind,vDeep; varying vec3 vMid,vBase;
${MOSS}
const float C=${CELL}, TOP=${H};
float lift(float z){ return (max(0.,z-${((N - .5) * CELL).toFixed(4)})+min(0.,z+${(CELL / 2).toFixed(4)}))*${RISE}; }
#ifdef DOOR
void main(){ vec4 w=modelMatrix*vec4(position,1.); mat3 R=mat3(modelMatrix); vP=w.xyz; vBase=position; vMid=w.xyz; vN=vG=normalize(R*normal); vT=vec3(0,1,0); vB=normalize(cross(vN,vT)+vec3(1e-5)); if(abs(normal.x)<.5) vB=R*vec3(1,0,0);
  vUv2=vec2((position.y+3.9)/9.6,(position.x+position.z+.302)/2.7); vEdge=vec2(9.); vH=vec2(position.y,9.); vKind=1.; vDeep=0.; gl_Position=projectionMatrix*viewMatrix*w; }
#elif defined(PILLAR)
attribute vec3 iNor; attribute vec2 iUv;
void main(){ vec3 p=iPos+position; vP=p; vBase=p; vMid=iPos; vN=vG=iNor; vT=normalize(vec3(-sin(iUv.x),0.,cos(iUv.x))); vB=normalize(cross(vT,iNor)); vUv2=vec2(iUv.x*.42+iPos.x*.7+iPos.z*1.3,p.y)/4.8; vEdge=vec2(9.); vH=vec2(p.y,TOP*2.-p.y); vKind=1.; vDeep=0.; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }
#elif defined(STEP)
// 階段。1段ごとに3枚の石で組み、真ん中が踏まれてすり減っている
attribute vec3 iNor; attribute vec2 iUv;
void main(){ vec3 p=iPos+position, n=iNor; float x=position.x; p.y-=.022*exp(-x*x*3.2)*(.6+.8*h3(vec3(iUv.y,iPos.xz))); float id=floor(iUv.y+.001); vUv2=vec2((p.x+floor(h3(vec3(id,iPos.z,2.))*6.)*.8+.31),mod(id,8.)*.6+.06+fract(iUv.y)*1.0)/4.8;
  float h=(textureLod(uA,vUv2,uLod).r*.06-.04)*.45; vBase=p; float Mv=mossAt(p); if(Mv>.02) h+=mossThick(mossBody(p,Mv)-.3)*.5; p+=n*h; vP=p; vMid=iPos; vN=vG=n; vT=vec3(1,0,0); vB=n.y>.5?vec3(0,0,1):vec3(0,1,0); vEdge=vec2(C*.5+x,C*.5-x); vH=vec2(n.y>.5?(1.-smoothstep(0.,.3,fract(iUv.y)-.18))*0.+.35:max(0.,fract(iUv.y))*1.6,9.); vKind=1.; vDeep=0.; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }
#elif defined(FRAME)
// 柱と梁。角を落とした角材に、手で削ったようなうねりを付ける
void main(){
  vec3 l=position; vec2 c=l.xz*2.; c/=pow(pow(abs(c.x),7.)+pow(abs(c.y),7.),1./7.)+1e-4; vec2 m=sign(c)*pow(abs(c),vec2(6.)); m/=length(m)+1e-5; vec3 ax,n,p; float len;
  if(iInfo.x<.5){ ax=vec3(0,1,0); n=vec3(m.x,0.,m.y); len=TOP; p=iPos+vec3(c.x*.085,TOP*.5,c.y*.085)+ax*l.y*len; }
  else { bool x=iInfo.x<1.5; ax=x?vec3(1,0,0):vec3(0,0,1); vec3 sd=x?vec3(0,0,1):vec3(1,0,0); len=C+.12; n=sd*m.x+vec3(0,m.y,0); p=iPos+sd*c.x*.085+vec3(0,c.y*.095,0)+ax*l.y*len; }
  p+=n*((n3(p*vec3(3.1)+iPos)-.5)*.022+(n3(p*9.)-.5)*.008); float g=abs(atan(c.y,c.x)/3.14159), id=floor(h3(iPos*3.7+iInfo.x)*4.);
  vUv2=vec2((l.y*len+1.4+iInfo.w*C)/9.6,(.3+id*.6+.018+g*.134)/2.7); vP=p; vBase=p; vMid=iPos; vN=n; vG=n; vT=ax; vB=cross(n,ax)*sign(c.y+1e-5); vEdge=vec2(9.); vH=vec2(p.y,TOP-p.y); vKind=1.; vDeep=0.; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}
#else
float groove(float y){
#ifndef STONE
  return -.002;
#endif
  float d=9.; float r[9]; r[0]=0.;r[1]=.36;r[2]=.70;r[3]=1.06;r[4]=1.38;r[5]=1.72;r[6]=2.04;r[7]=2.38;r[8]=2.7; for(int i=0;i<9;i++) d=min(d,abs(y-r[i])); return -.022*(1.-smoothstep(.006,.026,d)); }
float bitOf(float v, float b){ return mod(floor(v/b+.001),2.); }
// 岩の大きな凹凸。場所だけで決まるので、角や床との境でもつながる。x: 面の中での位置(m)。別の壁との境目では平らに戻す
float bulge(vec3 p){ vec3 q=TURN*p; float b=n3(q*1.9+5.); return (n3(q*.8)-.5)*.24+(.5-abs(b-.5)*2.)*.11+(n3(q*4.3+2.)-.5)*.105+(n3(q*10.)-.5)*.034; }
float rockWall(vec3 p, float x){ float a=C*.5+x, b=C*.5-x, S=1., h=bulge(p)-.015+.13*exp(-max(p.y,0.)*3.5)+.17*exp(-max(TOP-p.y,0.)*2.8);
  if(iInfo.y<-.9) h-=.15*pow(1.-min(a/.45,1.),2.); else if(iInfo.y<-.5||(iInfo.y>.2&&iInfo.y<.5)) S*=smoothstep(0.,.55,a);
  if(iInfo.z<-.9) h-=.15*pow(1.-min(b/.45,1.),2.); else if(iInfo.z<-.5||(iInfo.z>.2&&iInfo.z<.5)) S*=smoothstep(0.,.55,b); return h*S; }
float rockFlat(vec3 p, vec2 l, bool top){ float S=1., k=iInfo.y; vec2 a=C*.5+l, b=C*.5-l; if(bitOf(k,16.)>.5) S*=smoothstep(0.,.55,a.x); if(bitOf(k,32.)>.5) S*=smoothstep(0.,.55,b.x); if(bitOf(k,64.)>.5) S*=smoothstep(0.,.55,a.y); if(bitOf(k,128.)>.5) S*=smoothstep(0.,.55,b.y); return S*(top?bulge(p):bulge(p)*.22-.01); }
void main(){
  float k=iInfo.x; vec3 n=k<.5?vec3(0,0,1):k<1.5?vec3(-1,0,0):k<2.5?vec3(0,0,-1):k<3.5?vec3(1,0,0):k<4.5?vec3(0,1,0):vec3(0,-1,0);
  vec3 t=(k>.5&&k<1.5)||(k>2.5&&k<3.5)?vec3(0,0,1):vec3(1,0,0), b=k>3.5?vec3(0,0,1):vec3(0,1,0), g=n; vec2 u=position.xy; vec3 p,vb; float h, e=.05; vDeep=0.;
#ifdef ROCK
  const float EXT=.22, OVER=.40;
#else
  const float EXT=.045, OVER=.08;
#endif
  if(k<3.5){                                                                            // 壁の端。-1:出っぱる角 -.7:出っぱる角で隣は別の壁 .3:まっすぐ続くが別の壁 1:引っこむ角
    float ed=u.x<0.?iInfo.y:iInfo.z, far=1.-abs(u.x)*2.; float y=u.y*(TOP+OVER)+TOP*.5; p=iPos+t*u.x*C; bool tall=iInfo.w>7.5; vH=vec2(iPos.y+y,(tall?TOP*2.:TOP)-iPos.y-y); p.y=iPos.y+y+lift(p.z); vb=p;
#ifdef ROCK
    vUv2=vec2(dot(p,t)+iPos.x*.37*abs(n.x)+iPos.z*.37*abs(n.z),y)/4.8; h=textureLod(uA,vUv2,uLod).r*.06-.032; { float x=u.x*C, r0=rockWall(p,x); if(ed<-.5||(ed>.2&&ed<.5)) h*=smoothstep(0.,.3,far*C*.5); vDeep=r0; h+=r0; g=normalize(n-t*(rockWall(p+t*e,x+e)-rockWall(p-t*e,x-e))/(2.*e)-b*(rockWall(p+b*e,x)-rockWall(p-b*e,x))/(2.*e)); }
#else
    vUv2=vec2((dot(p,t)+mod(iInfo.w,8.)*C)/9.6,p.y/TOP); h=textureLod(uA,vUv2,uLod).r*.06-.04;
#endif
    float Mv=mossAt(p), gv=groove(y), mt=Mv>.02?mossThick(mossBody(p,Mv))*smoothstep(0.,.05,min(y,TOP-y)):0.; h+=mt;
#ifndef ROCK
    if(ed<-.9) h=mix(gv+mt,h,smoothstep(0.,.10,far*C*.5)); else if(ed<-.5||(ed>.2&&ed<.4)) h=mix(mt,h,smoothstep(0.,.07,far*C*.5)); h*=smoothstep(.01,.05,min(y,TOP-y));
#endif
    if(far<.001) p+=t*sign(u.x)*(ed<-.9?h:ed<-.5?mt:ed>.5?EXT:.012);
    vEdge=vec2(iInfo.y>.5?(u.x+.5)*C:9.,iInfo.z>.5?(.5-u.x)*C:9.);
  } else {
    float bx=bitOf(iInfo.y,u.x<0.?1.:2.), bz=bitOf(iInfo.y,u.y<0.?4.:8.); p=iPos+vec3(u.x,0.,u.y)*C; if(abs(u.x)>.499) p.x+=sign(u.x)*mix(.012,EXT,bx); if(abs(u.y)>.499) p.z+=sign(u.y)*mix(.012,EXT,bz); p.y+=lift(p.z); vb=p; vH=vec2(9.); if(k>4.5) g=normalize(vec3(0.,-1.,(lift(p.z+.05)-lift(p.z-.05))*10.)); vEdge=vec2(iInfo.z,0.);
#ifdef STONE
    vUv2=(k>4.5?p.xz+vec2(1.3,.7):p.xz)/4.8; h=textureLod(uA,vUv2,uLod).r*.06-.04; if(k>4.5) h*=1.6;
#elif defined(ROCK)
    vUv2=(k>4.5?p.xz+vec2(1.3,.7):p.xz)/4.8; vec2 l=p.xz-iPos.xz; bool top=k>4.5; h=(textureLod(uA,vUv2,uLod).r*.06-.032)*(top?1.:.5); float r0=rockFlat(p,l,top); vDeep=top?r0:.05; h+=r0;
    g=normalize(n-t*(rockFlat(p+t*e,l+vec2(e,0.),top)-rockFlat(p-t*e,l-vec2(e,0.),top))/(2.*e)-b*(rockFlat(p+b*e,l+vec2(0.,e),top)-rockFlat(p-b*e,l-vec2(0.,e),top))/(2.*e));
#else
    vUv2=vec2(p.x/9.6,clamp((p.z-iPos.z+1.2)/2.7,0.,.8889)); h=textureLod(uA,vUv2,uLod).r*.06-.04; if(k<4.5) h*=.5;
#endif
    float Mv=mossAt(p); if(Mv>.02) h+=mossThick(mossBody(p,Mv)-(k<4.5?.30:0.))*.8;
  }
  p+=n*h; vP=p; vBase=vb; vN=g; vG=n; vT=t; vB=b; vKind=k; vMid=iPos; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}
#endif`;

const LEAF = CELL / 2 - .055;
/** 1マス分(8段)の階段。蹴上げ18cm、踏み面30cm */
function steps(nx) {
  const P = [], Q = [], U = [], I = []; const strip = (rows, normal) => { const o = P.length / 3; for (const [y, z, s] of rows) for (let i = 0; i <= nx; i++) { P.push((i / nx - .5) * (CELL + .04), y, z); Q.push(...normal); U.push(0, s); } for (let a = 0; a < rows.length - 1; a++) for (let i = 0; i < nx; i++) { const k = o + a * (nx + 1) + i; I.push(k, k + 1, k + nx + 1, k + 1, k + nx + 2, k + nx + 1); } };
  for (let k = 0; k < 8; k++) { const z = -CELL / 2 + k * .3, y = k * .18; strip([0, .06, .12, .18].map(a => [y + a, z, k + a]), [0, 0, -1]); strip([0, .02, .06, .14, .22, .3].map(a => [y + .18, z + a, k + .18 + a]), [0, 1, 0]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Q, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); return g;
}

/** 大理石の柱。四角い台座、丸い礎盤、縦溝を彫った胴、開いた柱頭 */
function column(nu, nv) {
  const top = H * 2, mixf = (a, b, t) => a + (b - a) * Math.min(1, Math.max(0, t)), ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, bead = (y, c, h) => Math.sqrt(Math.max(0, 1 - ((y - c) / h) ** 2));
  const radius = (y, a) => {
    const box = .56 / Math.pow(Math.abs(Math.cos(a)) ** 14 + Math.abs(Math.sin(a)) ** 14, 1 / 14); if (y < .20 || y > top - .16) return box;
    const body = .425 - .035 * ss(.6, top - .6, y), cut = ss(.56, .70, y) * (1 - ss(top - .86, top - .74, y)), w = Math.abs(Math.sin(a * 10)), flute = .030 * Math.pow(w, .8) * cut;
    return body - flute + .115 * bead(y, .275, .075) + .035 * ss(.36, .34, y) + .075 * bead(y, .42, .05) + .03 * bead(y, .50, .025) + .035 * bead(y, top - .70, .03) + .14 * ss(top - .52, top - .18, y) ** 1.6;
  };
  const key = [0, .195, .2, .2001, .24, .275, .31, .35, .37, .39, .42, .45, .47, .5, .525, .56, .6, .65, .7, top - .86, top - .82, top - .78, top - .74, top - .73, top - .7, top - .67, top - .6, top - .52, top - .45, top - .38, top - .3, top - .24, top - .19, top - .1601, top - .16, top - .155, top], ys = [...key]; for (let k = 1; k < nv - key.length; k++) ys.push(.7 + (top - 1.56) * k / (nv - key.length)); ys.sort((a, b) => a - b);
  const P = [], Q = [], U = [], I = [], at = (y, a) => { const q = radius(y, a); return new THREE.Vector3(Math.cos(a) * q, y, Math.sin(a) * q); };
  for (const y of ys) for (let i = 0; i <= nu; i++) { const a = i / nu * Math.PI * 2, e = .004, lo = y > .2 && y < .2005 ? y : y - e, hi = y <= .2 && y > .19 ? y : y + e, p = at(y, a), n = at(y, a + .006).sub(at(y, a - .006)).cross(at(Math.min(top, hi), a).sub(at(Math.max(0, lo), a))).negate().normalize(); if (n.x * p.x + n.z * p.z < 0) n.negate(); P.push(p.x, p.y, p.z); Q.push(n.x, n.y, n.z); U.push(a, y); }
  for (let k = 0; k < ys.length - 1; k++) for (let i = 0; i < nu; i++) { const o = k * (nu + 1) + i; I.push(o, o + nu + 1, o + 1, o + 1, o + nu + 1, o + nu + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Q, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); return g;
}

/** 見えているマスの面だけを、近くは細かく遠くは粗く並べる */
export class Dungeon {
  constructor(renderer, light) {
    const big = light ? 2048 : 4096, wall = bake(renderer, true, big, light ? 576 : 1152), floor = bake(renderer, false, light ? 1024 : 2048, light ? 1024 : 2048), brick = bake(renderer, true, big, light ? 576 : 1152, 'BRICK'), wood = this.wood = bake(renderer, true, big, light ? 576 : 1152, 'WOOD'), rock = bake(renderer, false, light ? 1024 : 2048, light ? 1024 : 2048, 'ROCK'), marble = bake(renderer, false, light ? 1024 : 2048, light ? 1024 : 2048, 'MARBLE');
    this.u = { uMap: { value: null }, uTorch: { value: new THREE.Vector3() }, uDay: { value: new THREE.Vector3() }, uFlame: { value: 1 }, uDayOn: { value: 1 }, uTime: { value: 0 }, uEye: { value: new THREE.Vector3() }, uLeaf: { value: [new THREE.Vector4(), new THREE.Vector4()] }, uRoom: { value: new THREE.Vector4() }, uGate: { value: new THREE.Vector4() } };
    this.group = new THREE.Group(); this.sets = [];
    const add = (tex, isWall, nx, ny, cap, lod, kind = 'STONE') => {
      const g = kind === 'STEP' ? steps(nx) : kind === 'PILLAR' ? column(nx, ny) : kind === 'FRAME' ? new THREE.BoxGeometry(1, 1, 1, 6, 24, 6) : new THREE.PlaneGeometry(1, 1, nx, ny), ig = new THREE.InstancedBufferGeometry(); ig.index = g.index; ig.attributes.position = g.attributes.position; if (kind === 'STEP' || kind === 'PILLAR') { ig.attributes.iNor = g.attributes.normal; ig.attributes.iUv = g.attributes.uv; }
      ig.setAttribute('iPos', new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3).setUsage(THREE.DynamicDrawUsage)); ig.setAttribute('iInfo', new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage)); ig.instanceCount = 0;
      const mat = new THREE.ShaderMaterial({ defines: { [kind]: 1, ...(kind === 'FRAME' && { WOOD: 1 }), ...(kind === 'PILLAR' && { MARBLE: 1 }), AMB: kind === 'MARBLE' || kind === 'PILLAR' ? '.115' : '.052', SZ: isWall ? 'vec2(9.6,2.7)' : 'vec2(4.8,4.8)' }, uniforms: { ...this.u, uA: { value: tex.A }, uB: { value: tex.B }, uLod: { value: lod } }, vertexShader: VERT, fragmentShader: light ? LIT(5, 2, 2) : LIT(9, 4, 5), side: THREE.DoubleSide });
      const m = new THREE.Mesh(ig, mat); m.frustumCulled = false; this.group.add(m); return { g: ig, cap, n: 0 };
    };
    const q = light ? .6 : 1; this.near = [add(wall, true, 96 * q | 0, 108 * q | 0, 64, light ? 2 : 3), add(floor, false, 60 * q | 0, 60 * q | 0, 48, light ? 3 : 4), add(brick, true, 80 * q | 0, 90 * q | 0, 72, light ? 3 : 4, 'BRICK'), add(wood, true, 40 * q | 0, 108 * q | 0, 72, light ? 2 : 3, 'WOOD'), add(rock, false, 56 * q | 0, 62 * q | 0, 72, light ? 2 : 3, 'ROCK'), add(wood, true, 0, 0, 400, 0, 'FRAME'), add(floor, false, 48 * q | 0, 0, 12, light ? 2 : 3, 'STEP'), add(marble, false, 6, 6, 80, 0, 'MARBLE'), add(marble, false, light ? 120 : 200, light ? 70 : 110, 4, 0, 'PILLAR')]; this.far = [add(wall, true, 20, 22, 400, 5), add(floor, false, 12, 12, 300, 6), add(brick, true, 20, 22, 400, 6, 'BRICK'), add(wood, true, 12, 36, 400, 5, 'WOOD'), add(rock, false, 22, 24, 400, 4, 'ROCK'), this.near[5], this.near[6], this.near[7], this.near[8]];
    // 両開きの扉。1組につき板2枚
    const dm = new THREE.ShaderMaterial({ defines: { AMB: '.052', DOOR: 1, FRAME: 1, WOOD: 1, SZ: 'vec2(9.6,2.7)' }, uniforms: { ...this.u, uA: { value: wood.A }, uB: { value: wood.B }, uLod: { value: 0 } }, vertexShader: VERT, fragmentShader: light ? LIT(5, 2, 2) : LIT(9, 4, 5), side: THREE.DoubleSide });
    const dg = new THREE.BoxGeometry(LEAF, H - .05, .075); dg.translate(LEAF / 2, H / 2 - .005, 0); this.doors = [0, 1].map(() => [-1, 1].map(side => { const l = new THREE.Mesh(dg, dm); l.matrixAutoUpdate = false; l.frustumCulled = false; l.userData.side = side; this.group.add(l); return l; }));
    const day = new THREE.Mesh(new THREE.PlaneGeometry(CELL + .6, H + .6), new THREE.ShaderMaterial({ vertexShader: 'varying vec3 p; void main(){ p=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec3 p; void main(){ gl_FragColor=vec4(mix(vec3(2.6,2.75,2.8),vec3(3.4,3.7,4.2),smoothstep(-1.4,1.4,p.y)),1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}', side: THREE.DoubleSide }));
    this.day = day; this.group.add(day);
  }
  setMaze(m) {
    this.m = m; const d = new Uint8Array(N * N * 4); for (let i = 0; i < N * N; i++) { d[i * 4] = m.grid[i] ? 255 : 0; d[i * 4 + 1] = m.moss[i] * 255; const x = i % N, y = i / N | 0; if (m.kind[i] === KIND.wood) { d[i * 4 + 2] = 255; d[i * 4 + 3] = 17 * DIR.reduce((v, [a, b], k) => v + (open(m, x + a, y + b) ? 0 : 1 << k), 0); } }
    this.u.uMap.value?.dispose(); const t = new THREE.DataTexture(d, N, N); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; this.u.uMap.value = t;
const z = (N + UP - .5) * CELL; this.day.position.set(m.start[0] * CELL, lift(z) + H / 2, z - .02); this.u.uDay.value.set(m.start[0] * CELL, lift(z) + 1.5, z);
    const R = m.room, x0 = (R.x - .5) * CELL, z0 = (R.y - .5) * CELL, x1 = x0 + R.w * CELL, z1 = z0 + R.h * CELL, [e, f] = m.doors; this.u.uRoom.value.set(x0, z0, x1, z1); this.u.uGate.value.set(e.x * CELL + DIR[e.d][0] * CELL / 2, e.y * CELL + DIR[e.d][1] * CELL / 2, f.x * CELL, z0);
    this.pillars = [[x0 + 1.65, z0 + 1.65], [x0 + 1.65, z1 - 1.65], [x1 - 1.65, z0 + 1.65], [x1 - 1.65, z1 - 1.65]];
    this.swing(0, 0); this.swing(1, 0);
  }
  /** 扉を開く。a: 0=閉 1=開。向こう側へ、左右の壁ぎわまで回る */
  swing(k, a) {
    const { x, y, d } = this.m.doors[k], [fx, fz] = DIR[d], [rx, rz] = DIR[(d + 1) % 4], t = a * 1.54, c = Math.cos(t), s = Math.sin(t);
    for (const l of this.doors[k]) { const q = l.userData.side, X = new THREE.Vector3(-q * rx * c + fx * s, 0, -q * rz * c + fz * s), hx = x * CELL - fx * CELL / 2 + rx * q * (CELL / 2 - .045) + fx * .05, hz = y * CELL - fz * CELL / 2 + rz * q * (CELL / 2 - .045) + fz * .05;
      l.matrix.makeBasis(X, new THREE.Vector3(0, 1, 0), new THREE.Vector3().crossVectors(X, new THREE.Vector3(0, 1, 0))).setPosition(hx, 0, hz); l.matrixWorldNeedsUpdate = true; l.userData.seg = [hx, hz, hx + X.x * LEAF, hz + X.z * LEAF]; }
  }
  /** 影を落とす扉は、近いほうの1組だけ */
  shadow(k) { this.doors[k].forEach((l, i) => this.u.uLeaf.value[i].set(...l.userData.seg)); }
  update(x, z, yaw, half) {
    const m = this.m, seen = new Map(), gx = x / CELL + .5, gz = z / CELL + .5, mark = (i, j) => { const k = j * N + i; if (!seen.has(k)) seen.set(k, [i, j]); };
    for (let a = -half; a <= half; a += .012) {
      const dx = -Math.sin(yaw + a), dz = -Math.cos(yaw + a); let i = Math.floor(gx), j = Math.floor(gz); const sx = Math.sign(dx) || 1, sz = Math.sign(dz) || 1, ix = 1 / Math.max(1e-6, Math.abs(dx)), iz = 1 / Math.max(1e-6, Math.abs(dz)); let tx = (dx > 0 ? i + 1 - gx : gx - i) * ix, tz = (dz > 0 ? j + 1 - gz : gz - j) * iz;
      while (open(m, i, j)) { mark(i, j); if (tx < tz) { i += sx; tx += ix; } else { j += sz; tz += iz; } }
    }
    for (const [i, j] of [...seen.values()]) for (const [a, b] of DIR) if (open(m, i + a, j + b)) mark(i + a, j + b);   // 細い隙間から見えるマスの取りこぼしを防ぐ
    const sets = [...new Set([...this.near, ...this.far])], K = (a, b) => b < 0 || b >= N ? 0 : m.kind[b * N + a]; for (const s of sets) s.n = 0;
    const put = (type, r, px, py, pz, k, a = 0, b = 0, w = 0) => { let s = (r < 5.5 ? this.near : this.far)[type]; if (s.n >= s.cap) s = this.far[type]; if (s.n >= s.cap) return; s.g.attributes.iPos.array.set([px, py, pz], s.n * 3); s.g.attributes.iInfo.array.set([k, a, b, w], s.n * 4); s.n++; };
    for (const [i, j] of [...seen.values()].sort((p, q) => Math.hypot(p[0] - gx, p[1] - gz) - Math.hypot(q[0] - gx, q[1] - gz))) {
      const cx = i * CELL, cz = j * CELL, r = Math.hypot(cx - x, cz - z); const rim = !open(m, i - 1, j) + 2 * !open(m, i + 1, j) + 4 * !open(m, i, j - 1) + 8 * !open(m, i, j + 1); const kind = K(i, j), wall = [0, 2, 3, 4, 7][kind], hit = DIR.map(([a, b]) => !open(m, i + a, j + b)), rock = kind === KIND.rock;
      const seam = rock ? [3, 1, 0, 2].reduce((v, k, q) => v + (!hit[k] && !(j + DIR[k][1] >= 0 && K(i + DIR[k][0], j + DIR[k][1]) === kind) ? 16 << q : 0), 0) : 0, bx = hit[1] && hit[3], bz = hit[0] && hit[2], wood = kind === KIND.wood;
      const tall = inRoom(m, i, j), stair = j < 0 || j >= N; if (stair) put(6, r, cx, lift(cz - CELL / 2), cz, 0); else put(rock || wood || tall ? wall : 1, r, cx, 0, cz, 4, rim + seam); put(wall || 1, r, cx, tall ? H * 2 : H, cz, 5, rim + seam, bx + 2 * bz);
      if (tall) DIR.forEach(([a, b], k) => { if (inRoom(m, i + a, j + b)) return; const [tx, tz] = b ? [1, 0] : [0, 1], e = s => inRoom(m, i + tx * s, j + tz * s) ? 0 : 1; put(7, r, cx + a * CELL / 2, H, cz + b * CELL / 2, k, e(-1), e(1), 8 + (i + j + k) % 4); });
      if (wood) { DIR.forEach(([a, b], k) => { if (hit[k]) put(5, r, cx + a * (CELL / 2 - .06), 0, cz + b * (CELL / 2 - .06), 0, 0, 0, (i + j + k) % 3); }); if (bx) put(5, r, cx, H - .085, cz, 1, 0, 0, i % 3); if (bz) put(5, r, cx, H - .07, cz, 2, 0, 0, j % 3); }
      for (let k = 0; k < 4; k++) {
        const [a, b] = DIR[k]; if (open(m, i + a, j + b)) continue;
        const [tx, tz] = b ? [1, 0] : [0, 1], end = s => !open(m, i + tx * s, j + tz * s) ? 1 : open(m, i + a + tx * s, j + b + tz * s) ? (K(i + a + tx * s, j + b + tz * s) === kind ? -1 : -.7) : K(i + tx * s, j + tz * s) !== kind ? .3 : 0;
        const line = (b ? j * 2 + b : i * 2 + a + 97), shift = (line * 7 + (line >> 2)) % 4;
        put(wall, r, cx + a * CELL / 2, 0, cz + b * CELL / 2, k, end(-1), end(1), shift + (tall ? 8 : 0));
      }
    }
    if ([...seen.values()].some(([i, j]) => inRoom(m, i, j))) for (const [a, b] of this.pillars) put(8, 1, a, 0, b, 0);
    for (const s of sets) { s.g.instanceCount = s.n; for (const a of ['iPos', 'iInfo']) s.g.attributes[a].needsUpdate = true; }
    this.day.visible = this.u.uDayOn.value > .5 && [...seen.values()].some(c => c[1] >= N); this.cells = seen.size;
  }
}
