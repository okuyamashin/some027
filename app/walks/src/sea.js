// 浜辺の波。沖から寄せ、崩れ、砂を駆け上がって引くまでを1つの式で決め、映像と音の両方で使う。
// s = 道から海側への距離(m)。波打ち際はおよそ s=6.5、崩れるのは s=20 あたり。
import * as THREE from 'three';
import { P, v3 } from './place.js';
import { sample, shared, terrainGLSL, airGLSL } from './world.js';

export const PERIOD = 9;
const A = 7, B = 5.4, L = 45;
const tau = s => { s = Math.max(s, 0); return s / A + L / A * Math.log((A - B * Math.exp(-s / L)) / (A - B)); };
const phz = z => .35 * sample(1, z / 260, .13);
const amp = (n, z) => .78 + .32 * sample(1, n * .137, .31) + .22 * sample(0, z / 85, n * .071);
/** 距離 s の地点で、波頭が通り過ぎてからの割合(0-1)と波の番号・大きさ */
export function waveAt(s, z, t) { const ph = (t + tau(s)) / PERIOD + phz(z), n = Math.floor(ph); return { f: ph - n, n, a: amp(n, z) }; }
/** 砂を駆け上がった水の先端の位置 */
export function edgeAt(z, t) {
  const { f: q, n, a } = waveAt(6.5, z, t), r = q < .35 ? Math.sin(q / .35 * Math.PI / 2) : Math.pow(Math.max(0, Math.cos((q - .35) / .65 * Math.PI / 2)), 1.2);
  return 6.5 - (a * 6.3 + .9 * sample(2, z / 7, n * .21)) * r;
}
const waveGLSL = /* glsl */`
float tau(float s){ s=max(s,0.); return s/7.+6.428571*log((7.-5.4*exp(-s/45.))/1.6); }
float phz(float z){ return .35*textureLod(uNoise,vec2(z/260.,.13),0.).g; }
float amp(float n,float z){ return .78+.32*textureLod(uNoise,vec2(n*.137,.31),0.).g+.22*textureLod(uNoise,vec2(z/85.,n*.071),0.).r; }
float swellH(float s){ return mix(.98*pow(clamp(s/20.,0.,1.),.9),.38+.60*exp(-max(s-20.,0.)/32.),smoothstep(16.,24.,s)); }
vec3 wave(float s,float z){   // x: 高さ, y: 波頭通過後の割合, z: 波の番号
  float ph=(uTime+tau(s))/9.+phz(z), n=floor(ph), f=ph-n, k=smoothstep(15.,90.,s);
  float wf=mix(.050,.16,k), wb=mix(.17,.27,k), H=swellH(s);
  return vec3(H*(amp(n,z)*exp(-f*f/(wb*wb))+amp(n+1.,z)*exp(-(1.-f)*(1.-f)/(wf*wf))-.24),f,n);
}
float edge(float z){
  float ph=(uTime+tau(6.5))/9.+phz(z), n=floor(ph), q=ph-n;
  float r=q<.35?sin(q/.35*1.570796):pow(max(0.,cos((q-.35)/.65*1.570796)),1.2);
  return 6.5-(amp(n,z)*6.3+.9*textureLod(uNoise,vec2(z/7.,n*.21),0.).b)*r;
}`;

export function makeSea() {
  const S = 190, Z = 240, pos = [], idx = [];
  for (let i = 0; i <= S; i++) { const t = i / S, s = -3.2 + 44 * t + 1100 * Math.pow(t, 6); for (let j = 0; j <= Z; j++) { const w = j / Z * 2 - 1; pos.push(s, 0, 30 * w + 1000 * Math.sign(w) * Math.pow(Math.abs(w), 5)); } }
  for (let i = 0; i < S; i++) for (let j = 0; j < Z; j++) { const a = i * (Z + 1) + j, b = a + Z + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const m = new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, uniforms: shared, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8,
    vertexShader: `${terrainGLSL} uniform float uTime; uniform vec3 uCam; ${waveGLSL}
    varying vec3 vP; varying float vS;
    void main(){ float s=position.x, z=uCam.z+position.z; vec2 p=vec2(pathX(z)-s,z); vec3 w=wave(s,z);
      float bed=terrainH(p), film=.012+.05*smoothstep(0.,2.5,s-edge(z)); float rl=exp(-w.y*8.)*smoothstep(24.,17.,s)*smoothstep(4.,9.,s);   // 崩れた波頭は上下にも乱れる
      w.x+=rl*(textureLod(uNoise,vec2(s*.6+uTime*.6,z)/4.3,0.).b*.16+textureLod(uNoise,vec2(z,s+uTime)/1.9,0.).a*.07);
      float y=max(w.x*smoothstep(4.,11.,s),bed+film);
      vP=vec3(p.x,y,z); vS=s; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`,
    fragmentShader: `${terrainGLSL} uniform float uTime; uniform vec3 uCam; ${airGLSL} ${waveGLSL}
    varying vec3 vP; varying float vS;
    void main(){
      float s=vS, z=vP.z, ed=edge(z), in_=s-ed; if(in_<0.) discard;
      vec3 V=vP-uCam; float dist=length(V); V/=dist; vec3 w=wave(s,z);
      float e=.10+dist*.006, near=smoothstep(4.,11.,s);
      float gx=(wave(s+e,z).x-w.x)/e*near, gz=(wave(s,z+e*2.).x-w.x)/(e*2.)*near;   // s は -x 方向
      vec2 q=vP.xz; float t=uTime, calm=1./(1.+dist*.018);
      #define R(p) (texture2D(uNoise,(p)/vec2(9.,14.)+vec2(t*.012,t*.006)).g+.55*texture2D(uNoise,(p)/3.7+vec2(t*.020,-t*.013)).b)
      float a=.10, r0=R(q); vec2 dn=vec2(r0-R(q+vec2(a,0.)),r0-R(q+vec2(0.,a)))/a*.10*calm*smoothstep(3.,16.,s);
      vec3 n=normalize(vec3(gx+dn.x,1.,-gz+dn.y)); float nv=max(dot(-V,n),0.02);
      vec3 r=reflect(V,n); r.y=abs(r.y)+.004; vec3 sky=skyCol(normalize(r));
      float sp=max(dot(normalize(r),uSun),0.); sky+=uGlow*(pow(sp,60.)*.7+pow(sp,500.)*4.);
      float dep=max(vP.y-terrainH(q),0.), body=1.-exp(-dep*1.5), fr=.03+.97*pow(1.-nv,5.);
      vec3 deep=mix(vec3(.115,.150,.120),vec3(.022,.070,.085),1.-exp(-dep*.9))*(uHor*.75+.35);
      float face=smoothstep(.10,.75,w.x)*max(0.,dot(normalize(V*vec3(1.,0.,1.)),normalize(uSun*vec3(1.,0.,1.))));   // 逆光で波の薄いところが透ける
      deep+=vec3(.16,.22,.10)*face*.9*smoothstep(70.,18.,s);
      // 泡: 崩れた波頭の白さと、後に残る網目
      float f=w.y, brk=smoothstep(25.,17.,s)*smoothstep(3.,7.,s), am=amp(w.z,z);
      vec2 fp=vec2(s+ (1.-f)*1.5,z); float c1=texture2D(uNoise,fp/2.6).b, c2=texture2D(uNoise,fp.yx/1.05+c1*.10).a, c3=texture2D(uNoise,fp/.37).b;
      float lace=1.-smoothstep(.0,.20,abs(c1*.75+c2*.45))-.25+c3*.35;
      float crest=(exp(-f*7.5)+smoothstep(.955,.992,f))*brk*(.75+.35*am);
      float trail=exp(-f*2.6)*brk;
      float foam=clamp(smoothstep(.25,.75,crest+c2*.35+c3*.18)+smoothstep(.35,1.0,lace*trail*1.6),0.,1.);
      float fw=(uTime+tau(6.5))/9.+phz(z); float qf=fract(fw); float swash=smoothstep(9.,6.,s);
      float lip=smoothstep(.30,.02,in_-c2*.10)*(1.-smoothstep(.35,.95,qf)*.75);
      foam=max(foam,swash*clamp(lip+smoothstep(.45,1.05,lace*(1.35-qf*.95))*.85,0.,1.));
      foam=max(foam,smoothstep(.62,.86,w.x*am+c2*.12)*smoothstep(48.,26.,s)*.35);
      float alpha=clamp(fr+body*(1.-fr),0.,1.); vec3 col=(sky*fr+deep*body*(1.-fr))/max(alpha,1e-3);
      float ch=texture2D(uNoise,vec2(s*.55+t*.5,z)/3.1).b+.7*texture2D(uNoise,vec2(z,s*.6+t*.7)/1.15).a+.4*c3;   // 崩れた水のもくもく
      foam*=mix(1.,smoothstep(-1.15,-.25,ch+crest*.55),smoothstep(5.,9.,s)*.75);
      vec3 white=mix(vec3(.62,.68,.78),vec3(1.06),clamp(.55+ch*.42,0.,1.))*(uHor*.80+vec3(.30,.36,.44))*(.72+.30*c3+.35*clamp(dot(n,uSun)+.3,0.,1.))+uGlow*.10*max(dot(n,uSun),0.);
      col=mix(col,white,foam); alpha=max(alpha,foam*.94)*smoothstep(0.,.05,in_);
      gl_FragColor=vec4(air(col,(viewMatrix*vec4(vP,1.)).xyz,viewMatrix),alpha);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 2; return mesh;
}
