// 敵の絵。立体を計算で彫り、骨・鋼・布などの質感をつけ、暗がりで松明に照らされた絵にする。
// 敵ごとの攻撃は、姿勢を変えた絵を先に何枚か描いておき、続けて見せる。
import * as THREE from 'three';
export const SIZE = 768;

const LIB = `
float sm(float a,float b,float k){ float h=clamp(.5+.5*(b-a)/k,0.,1.); return mix(b,a,h)-k*h*(1.-h); }
float sub(float a,float b,float k){ float h=clamp(.5-.5*(a+b)/k,0.,1.); return mix(a,-b,h)+k*h*(1.-h); }
float ell(vec3 p,vec3 c,vec3 r){ p-=c; float k=length(p/r); return k*(k-1.)/max(length(p/(r*r)),1e-4); }
float cap(vec3 p,vec3 a,vec3 b,float r,float s){ vec3 q=b-a; float h=clamp(dot(p-a,q)/dot(q,q),0.,1.); return length(p-a-q*h)-mix(r,s,h); }
float box(vec3 p,vec3 b,float r){ vec3 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r; }
mat2 rot(float a){ float c=cos(a),s=sin(a); return mat2(c,-s,s,c); }
float hs(vec3 p){ p=fract(p*.3183+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float ns(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(hs(i),hs(i+vec3(1,0,0)),f.x),mix(hs(i+vec3(0,1,0)),hs(i+vec3(1,1,0)),f.x),f.y),mix(mix(hs(i+vec3(0,0,1)),hs(i+vec3(1,0,1)),f.x),mix(hs(i+vec3(0,1,1)),hs(i+vec3(1,1,1)),f.x),f.y),f.z); }
void add(inout vec2 r,float d,float m){ if(d<r.x) r=vec2(d,m); }
/** 剣。a=柄頭 v=向き l=刃の長さ */
void sword(inout vec2 r,vec3 p,vec3 a,vec3 v,vec3 side,float l,float w){ vec3 u=normalize(v),s=normalize(side-u*dot(side,u)),n=cross(u,s); vec3 q=vec3(dot(p-a,s),dot(p-a,u),dot(p-a,n));
  float t=clamp((q.y-.2)/l,0.,1.), hw=w*(1.-.25*t)*smoothstep(1.02,.86,t); add(r,max(box(q-vec3(0,.2+l*.5,0),vec3(w,l*.5,.02),.004),(abs(q.x)+abs(q.z)*2.2-hw)*.55),2.); add(r,cap(q,vec3(0,0,0),vec3(0,.19,0),.022,.022),3.); add(r,box(q-vec3(0,.2,0),vec3(w*2.6,.02,.026),.012),6.); add(r,length(q+vec3(0,.015,0))-.036,6.); }`;

// 材: 1 骨 2 鋼 3 革・木 4 光る目 5 黒布 6 真鍮 7 甲殻
const MODELS = {
  bones: { zoom: .80, eye: [0, 1.36], turn: -.32, map: `
    vec3 q=p; q.x=abs(p.x);
    vec3 h=p-vec3(.10*PK,1.72-.34*PK,.02+.22*PK); h.yz*=rot(-.12+.7*PK); h.xy*=rot(.10+.6*PK); vec3 a=vec3(abs(h.x),h.yz);
    if(length(h)>.42) { add(r,length(h)-.30,1.); } else { float s=ell(h,vec3(0,.065,-.045),vec3(.142,.155,.195)); s=sm(s,ell(h,vec3(0,.05,.07),vec3(.118,.105,.095)),.05); s=sm(s,cap(a,vec3(.045,.045,.150),vec3(.105,.030,.105),.021,.018),.025); s=sm(s,cap(a,vec3(.080,-.048,.125),vec3(.122,-.030,.02),.019,.013),.03); s=sm(s,box(h-vec3(0,-.085,.095),vec3(.055,.045,.052),.03),.045);
    s=sub(s,ell(a,vec3(.150,.030,.045),vec3(.030,.070,.075)),.03); s=sub(s,ell(a,vec3(.054,-.003,.165),vec3(.036,.032,.075)),.014); s=sub(s,sm(ell(a,vec3(.011,-.052,.17),vec3(.012,.026,.05)),ell(h,vec3(0,-.036,.18),vec3(.008,.022,.05)),.006),.006);
    vec3 j=h-vec3(0,-.135,.03); j.yz*=rot(.20); vec3 ja=vec3(abs(j.x),j.yz); float jw=sm(cap(ja,vec3(.093,.085,-.035),vec3(.080,-.022,-.010),.015,.018),cap(ja,vec3(.080,-.022,-.010),vec3(.022,-.055,.105),.018,.022),.02); jw=sm(jw,ell(j,vec3(0,-.052,.112),vec3(.040,.026,.022)),.02); s=min(s,jw);
    float te=9.; for(int i=0;i<5;i++){ float x=(float(i)+.5)*.0125, z=.147-x*x*5.5; te=min(te,min(ell(a,vec3(x,-.128,z),vec3(.0068,.017,.0075)),ell(a,vec3(x,-.158-.002*float(i),z-.012),vec3(.0062,.015,.0070)))); } s=min(s,te); add(r,s,1.); }
    add(r,cap(p,vec3(0,1.55,-.03),vec3(0,.95,-.05),.034,.042)-.010*sin(p.y*75.),1.);
    if(length(p-vec3(0,1.2,0))>.50) { add(r,length(p-vec3(0,1.2,0))-.38,1.); } else { for(int i=0;i<6;i++){ float f=float(i), y=1.385-f*.072-.35*(.02-p.z)*.5, R=.165+.062*sin((f+.7)*.62), k=length(vec2(p.x/R,(p.z-.01)/.145)); add(r,length(vec2((k-1.)*min(R,.145),(p.y-y)*.95))-.0165+(p.z>.12&&q.x<.05?.012:0.),1.); } }
    add(r,cap(p,vec3(0,1.40,.145),vec3(0,1.09,.165),.03,.018),1.); add(r,cap(q,vec3(.02,1.43,.12),vec3(.27,1.445,-.01),.02,.026),1.);
    float pv=sm(ell(q,vec3(.105,.93,-.01),vec3(.105,.095,.07)),ell(p,vec3(0,.88,0),vec3(.07,.06,.06)),.05); add(r,sub(pv,length(q-vec3(.085,.90,.07))-.045,.02),1.);
    vec3 k1=vec3(.17,.49,.09),f1=vec3(.19,.09,-.02); add(r,sm(cap(q,vec3(.13,.88,0),k1,.034,.028),length(q-k1)-.05,.03),1.); add(r,sm(cap(q,k1,f1,.034,.022),cap(q+vec3(-.03,0,.01),k1,f1,.012,.012),.01),1.); add(r,cap(q,f1-vec3(0,.04,.03),vec3(.22,.03,.17),.034,.02),1.);
    vec3 e1=vec3(-.50,1.25,.10)+PB,w1=vec3(-.56,1.55,.26)+PA,gu=normalize(PV); add(r,length(q-vec3(.28,1.43,0))-.048,1.); add(r,cap(p,vec3(-.28,1.42,0),e1,.03,.026),1.); add(r,length(p-e1)-.042,1.); add(r,cap(p,e1,w1,.027,.02),1.); if(length(p-w1)>.30) { add(r,length(p-w1)-.19,1.); } else { add(r,cap(p,w1,w1+vec3(.02,.0,.01)+gu*.035,.024,.030),1.); for(int i=0;i<4;i++){ vec3 k=p-w1-vec3(.03,-.0,.02)-gu*(.028+.024*float(i)); float al=dot(k,gu); add(r,length(vec2(length(k-gu*al)-.036,al))-.0125,1.); } }
    sword(r,p,w1+vec3(.03,-.02,.02),PV,vec3(1,.1,.5),.82,.052);
    vec3 e2=vec3(.46,1.13,.06)+PC*.5,w2=vec3(.34,1.06,.30)+PC; add(r,cap(p,vec3(.28,1.42,0),e2,.03,.026),1.); add(r,cap(p,e2,w2,.027,.022),1.);
    vec3 d=p-vec3(.36,1.02,.37)-PC; d.xz*=rot(.25); d.yz*=rot(-.1); float R=length(d.xy); if(length(d)>.44) { add(r,length(d)-.33,3.); } else { float ed=.012*ns(vec3(atan(d.y,d.x)*4.,1.,2.)); float pl=.006*smoothstep(.006,.0,abs(fract(d.x*11.)-.5)/11.); float sh=max(abs(d.z+R*R*.35)-.022+pl,R-.285); sh=max(sh,-box(vec3((d.xy-vec2(.19,.17))*rot(.75),d.z),vec3(.055,.016,.2),.004)); add(r,sh*.8,3.); add(r,max(abs(R-.272)-.020+ed,abs(d.z+.026)-.030)*.8,2.); add(r,sm(ell(d,vec3(0,0,.012),vec3(.066,.066,.052)),max(R-.098,abs(d.z+.0)-.027),.01),2.); for(int i=0;i<8;i++){ float t=float(i)*.785+.3; add(r,length(d-vec3(cos(t)*.272,sin(t)*.272,.006))-.010,6.); } }
    float c=box(p-vec3(0,.74,.05+.03*sin(p.x*26.)),vec3(.15-.12*(.9-p.y),.19,.014),.006); c=max(c,-(p.y-.60-.10*ns(vec3(p.x*17.,2.,0.)))); add(r,c*.7,5.); add(r,box(p-vec3(0,.94,0),vec3(.17,.025,.10),.02),3.);` },
  spider: { zoom: .88, eye: [0, .62], turn: -.38, map: `
    vec3 q=vec3(abs(p.x),p.yz); float fur=.010*ns(p*vec3(38.,22.,38.));
    float ab=ell(p,vec3(0,.86,-.50),vec3(.46,.42,.56)); add(r,ab-fur*1.6,7.); 
    float th=sm(ell(p,vec3(0,.60,.16),vec3(.25,.17,.30)),ell(p,vec3(0,.60,.42),vec3(.17,.14,.15)),.08); add(r,th-fur,7.);
    for(int i=0;i<4;i++){ float f=float(i), z=.36-f*.13, an=.75-f*.52; vec3 dr=vec3(cos(an),0,sin(an)), a=vec3(.17,.58,z), k=a+dr*.52+vec3(0,.62-.10*abs(f-1.5),0), m=a+dr*.88+vec3(0,.20,0), e=vec3(a.x,0.,a.z)+dr*1.14; float up=PW*(i==0?1.:i==1?.5:0.); k+=vec3(-.10,.30,.10)*up; m+=vec3(-.22,.85,.25)*up; e+=vec3(-.42,1.05,.62)*up; float cr=i==0?PK:0.; k+=vec3(-.16,.02,.16)*cr; m+=vec3(-.62,.16,.42)*cr; e+=vec3(-.98,.62,.40)*cr; float tw=.9; float l=min(cap(q,a,k,.052,.042),min(cap(q,k,m,.044,.030),cap(q,m,e,.030,.010))); l=min(l,length(q-k)-.054); add(r,(l-fur*.8)*tw,7.); }
    vec3 pa=vec3(.12,.56,.50); add(r,min(cap(q,pa,vec3(.22,.52,.74),.035,.03),cap(q,vec3(.22,.52,.74),vec3(.17,.28,.80),.03,.018))-fur*.5,7.);
    if(length(p-vec3(0,.5,.6))>.52) { add(r,length(p-vec3(0,.5,.6))-.40,9.); } else { add(r,sm(ell(q,vec3(.065,.52,.56),vec3(.062,.10,.07)),cap(q,vec3(.07+.03*PA.x,.45,.60),vec3(.045+.10*PA.x,.27+.07*PA.x,.62+.17*PA.x),.034,.006),.03),9.);
    add(r,length(q-vec3(.052,.665,.545))-.034,9.); add(r,length(q-vec3(.125,.675,.50))-.026,9.); add(r,length(q-vec3(.05,.735,.485))-.021,9.); add(r,length(q-vec3(.14,.735,.42))-.019,9.); }
    ` },
  monk: { zoom: .70, eye: [0, 1.30], turn: .28, map: `
    float an=atan(p.x,p.z), y=p.y, t=clamp(y/1.45,0.,1.), R=mix(.47,.19,pow(t,.75))+.032*sin(an*11.+3.*ns(vec3(an*2.,y*2.,1.)))*pow(1.-t,.6)+.02*ns(p*5.); float body=max((length(p.xz)-R)*.72,max(y-1.46,-y+.03*sin(an*7.))); body=sm(body,ell(p,vec3(0,1.36,-.01),vec3(.30,.16,.19)),.12);
    vec3 h=p-vec3(0,1.62,.05); h.yz*=rot(-.22); float hood=sm(ell(h,vec3(0,0,-.02),vec3(.215,.26,.235)),cap(h,vec3(0,.14,-.10),vec3(0,.27,-.27),.12,.03),.10); hood=sm(hood,ell(p,vec3(0,1.42,.02),vec3(.24,.13,.20)),.07); hood+=.012*sin(h.x*34.+h.y*9.)*step(0.,-h.z+.12); hood=sub(hood,ell(h,vec3(0,-.03,.22),vec3(.125,.175,.22)),.025); add(r,sm(body,hood,.05),5.);
    add(r,ell(vec3(abs(h.x)-.043,h.y+.012-(abs(h.x)-.043)*.35,h.z-.075),vec3(0),vec3(.0125,.0055,.008)),4.);
    vec3 q=vec3(abs(p.x),p.yz); float sl=cap(q,vec3(.25,1.33,.02),vec3(.31,1.03,.20)+PA*.45,.10,.105); sl=sm(sl,cap(q,vec3(.31,1.03,.20)+PA*.45,vec3(.115,1.07,.42)+PA,.095,.115),.06)+.010*sin(q.y*60.+q.x*25.); sl=max(sl,-(length(q-PA-vec3(.02,1.09,.50))-.115)); sl=min(sl,max(cap(q-PA,vec3(.16,1.04,.36),vec3(.145,.74,.38),.085,.02),-1.)); add(r,sl*.8,5.);
    if(length(p-PA-vec3(0,1.1,.5))>.28) { add(r,length(p-PA-vec3(0,1.1,.5))-.16,1.); } else { add(r,ell(q-PA,vec3(.035,1.10,.475),vec3(.05,.055,.05)),1.); for(int i=0;i<4;i++) add(r,cap(q-PA,vec3(.055,1.135-float(i)*.026,.49),vec3(.008,1.13-float(i)*.026,.535),.013,.011),1.); }
    sword(r,p,vec3(0,1.03,.50)+PA,PV,vec3(1,0,.25),.34,.036);
    add(r,length(vec2(length(p.xz)-.012-mix(.47,.19,pow(clamp(.86/1.45,0.,1.),.75)),y-.86-.02*sin(an*3.)))-.022,6.); add(r,cap(p,vec3(-.12,.86,.31),vec3(-.15,.42,.40),.02,.026),6.);` },
  guard: { zoom: .84, eye: [0, 1.36], turn: -.20, map: `
    vec3 q=vec3(abs(p.x),p.yz), h=p-vec3(0,1.80,.03), a=vec3(abs(h.x),h.yz);
    if(length(h)>.44) { add(r,length(h)-.32,2.); } else { float hr=length(vec2(h.x*1.10,h.z)), wl=mix(.158,.146,smoothstep(-.18,.16,h.y))-.055*smoothstep(.13,.25,h.y); float he=max((hr-wl-.012*smoothstep(.05,0.,abs(h.x))*step(0.,h.z))*.85,max(h.y-.225,-h.y-.215)); he=sm(he,ell(h,vec3(0,.17,0),vec3(.125,.075,.135)),.02);
    he=min(he,max(abs(hr-wl)-.007,min(abs(h.y-.155)-.012,abs(h.y+.195)-.016))); he=sub(he,box(vec3(a.x-.066,h.y-.045,h.z-.15),vec3(.052,.0085,.12),.003),.003); for(int i=0;i<12;i++){ float f=float(i), x=.040+.024*mod(f,3.), y=-.045-.034*floor(f/3.); he=sub(he,cap(vec3(a.x,h.y,h.z),vec3(x,y,.05),vec3(x*1.1,y,.24),.0058,.0058),.002); } add(r,he,2.);
    add(r,max(abs(hr-wl-.012)-.007,max(h.y-.215,max(-h.y-.19,min(a.x-.013,max(abs(h.y-.045)-.022,.012-abs(h.y-.045))))))*.8+(h.z<0.?1.:0.),6.); }
    vec3 pl=h-vec3(0,.21,-.06); add(r,ell(pl,vec3(0,.02,-.14),vec3(.05+.02*ns(p*20.),.10,.24))-.012*ns(p*40.),8.);
    float ch=sm(ell(p,vec3(0,1.33,.02),vec3(.285,.25,.205)),ell(p,vec3(0,1.10,.01),vec3(.20,.17,.155)),.09); ch-=.012*smoothstep(.03,0.,abs(p.x))*step(0.,p.z); add(r,ch,2.); add(r,length(vec2(length((p-vec3(0,1.56,0)).xz)-.135,(p.y-1.56)))-.032,6.);
    vec3 s=q-vec3(.345,1.47,.0); s.xy*=rot(.45); for(int i=0;i<3;i++){ float f=float(i); add(r,max(abs(ell(s,vec3(.02+f*.015,-.055*f,0),vec3(.175-.012*f,.135,.18)))-.010,-s.y-.03-.055*f),i==0?6.:2.); } add(r,ell(s,vec3(.02,-.03,0),vec3(.155,.115,.16)),2.);
    vec3 el=vec3(.44,1.10,.10)+PB, ha=vec3(.075,1.00,.44)+PA; add(r,cap(q,vec3(.38,1.40,.0),el,.080,.072),2.); add(r,ell(q,el,vec3(.095,.09,.10)),6.); add(r,cap(q,el,ha+vec3(.09,0,-.06),.075,.060)-.008*step(.5,fract(length(q-el)*11.)),2.); add(r,box(q-ha+vec3(.02,.0,0),vec3(.062,.055,.055),.03),2.);
    for(int i=0;i<4;i++){ float f=float(i), y=.94-f*.075, R=.205+f*.030; add(r,max(abs(length(p.xz*vec2(1.,1.25))-R-.12*(y-p.y))-.014,abs(p.y-y)-.045)*.8,i==3?6.:2.); } add(r,box(p-vec3(0,.98,0),vec3(.21,.03,.17),.03),3.);
    if(p.y>1.10) { add(r,p.y-.95,2.); } else { vec3 kn=vec3(.165,.50,.08); add(r,cap(q,vec3(.13,.82,0),kn,.105,.080),2.); add(r,ell(q,kn+vec3(0,0,.02),vec3(.085,.085,.09)),6.); add(r,cap(q,kn,vec3(.18,.13,.02),.082,.066),2.); add(r,sm(box(q-vec3(.19,.06,.07),vec3(.07,.055,.13),.04),cap(q,vec3(.19,.05,.12),vec3(.20,.03,.27),.05,.02),.04),2.); }
    sword(r,p,vec3(0,1.0,.467)+PA-normalize(PV)*.17,PV,vec3(1,0,0),.92,.075);
    float w=.40+.10*(1.5-p.y); add(r,max(abs(p.z+.21+.03*(1.5-p.y)+.035*sin(p.x*16.+p.y*2.))-.016,max(abs(p.x)-w,max(p.y-1.50,.10+.10*ns(vec3(p.x*9.,0.,3.))-p.y)))*.7,8.);` },
};

const SHADE = `
uniform vec2 uSize;
float fbm(vec3 p){ return ns(p)*.5+ns(p*2.03+7.1)*.25+ns(p*4.1+3.7)*.125+ns(p*8.3)*.0625; }
/** 材ごとの細かな凹凸 */
float bump(vec3 p,float m){
  if(m<1.5) return fbm(p*vec3(26.,20.,26.))*.010+smoothstep(.10,0.,abs(ns(p*13.)-.5))*-.0022+ns(p*140.)*.0010;
  if(m<2.5) return fbm(p*9.)*.007+ns(p*vec3(190.,24.,190.))*.0006-smoothstep(.62,.85,ns(p*31.))*.0016;
  if(m<3.5) return ns(p*vec3(70.,5.,70.))*.004+ns(p*vec3(210.,16.,210.))*.0014;
  if(m<5.5) return fbm(p*vec3(15.,5.,15.))*.020+ns(p*90.)*.0012;
  if(m<6.5) return fbm(p*34.)*.004;
  if(m<7.5) return ns(p*vec3(230.,40.,230.))*.0050+ns(p*vec3(110.,26.,110.))*.0035;
  return fbm(p*vec3(22.,6.,22.))*.014+ns(p*vec3(170.,20.,170.))*.0016; }
vec3 env(vec3 r,vec3 L){ float a=max(dot(r,L),0.); vec3 c=vec3(1.,.62,.30)*(pow(a,5.)*.55+pow(a,40.)*1.6); c+=vec3(.10,.12,.17)*pow(max(dot(r,normalize(vec3(.9,.25,-.35))),0.),3.)*1.5; float st=.5+.5*sin(r.y*9.+ns(r*3.)*3.); c+=vec3(.42,.28,.17)*clamp(ADV,0.,1.)*pow(max(r.z,0.),2.); return c+vec3(.030,.021,.014)*(.4+st)*(1.-.6*abs(r.y)); }
float HT; vec3 ballAt(){ return mix(vec3(.34,EYE-.40,3.7),vec3(0.,EYE-.18,ADV+.5),PF.y); }
vec3 orbAt(){ vec2 z=PC.xz*rot(-(TURN)); return vec3(z.x,PC.y,z.y+ADV); }
vec3 scene(vec2 u){
  vec3 o=vec3(0.,EYE+.12,6.), d=normalize(vec3(u*ZOOM/6.,-1.)+vec3(0.,-.02,0.)); float t=3.6-ADV; vec2 h=vec2(1.,0.); for(int i=0;i<180;i++){ h=map(o+d*t); if(h.x<.0002*t||t>7.6) break; t+=h.x*.7; }
  HT=t>7.6||h.x>.02?9.:t; float hz=fbm(vec3(u*1.7+3.,1.)); vec3 bg=vec3(.050,.030,.016)*exp(-dot(u-vec2(-.15,.15),u-vec2(-.15,.15))*3.2)*(.35+1.1*hz)*smoothstep(1.,.55,length(u));
  if(t>7.6||h.x>.02) return bg;
  vec3 p=o+d*t, q=pose(p); float m=floor(h.y+.5); vec2 e=vec2(1.,-1.)*.0011; vec3 n=normalize(e.xyy*map(p+e.xyy).x+e.yyx*map(p+e.yyx).x+e.yxy*map(p+e.yxy).x+e.xxx*map(p+e.xxx).x);
  if(m==4.) return vec3(1.9,.52,.09)*(1.+2.5*GLOW)*(.5+1.2*pow(max(dot(n,-d),0.),2.));
  vec2 b=vec2(.0016,0.); float b0=bump(q,m); vec3 g=vec3(bump(q+b.xyy,m)-b0,bump(q+b.yxy,m)-b0,bump(q+b.yyx,m)-b0)/b.x; g.xz*=rot(-(TURN)); n=normalize(n-(g-n*dot(g,n))*.85);
  vec3 lp=vec3(-2.35,EYE+1.35,1.75+ADV*.8), L=lp-p; float ld=length(L); L/=ld; float s=1., k=.02; for(int i=0;i<22;i++){ float c=map(p+n*.004+L*k).x; s=min(s,11.*c/k); k+=clamp(c,.016,.14); if(s<.01||k>1.5) break; } s=clamp(s,0.,1.); s=s*s*(3.-2.*s);
  float ao=1.; for(int i=1;i<5;i++){ float c=.040*float(i); ao-=(c-map(p+n*c).x)*.85/float(i); } ao=clamp(ao,0.,1.); float dirt=fbm(q*7.), fine=ns(q*48.);
  vec3 a=vec3(.5); float mt=0., ro=.6, sh=0.;
  if(m==1.){ a=mix(vec3(.40,.27,.15),vec3(.74,.63,.46),smoothstep(.25,.62,dirt)); a*=mix(vec3(.30,.19,.11),vec3(1.),smoothstep(.35,.95,ao)); a*=.82+.3*fine; ro=.52; }
  else if(m==2.){ float ru=smoothstep(.50,.68,dirt+(1.-ao)*.35); a=mix(vec3(.50,.50,.52),vec3(.17,.075,.03),ru*.85); mt=1.-ru*.8; ro=mix(.27,.8,ru)+.12*fine; }
  else if(m==3.){ a=mix(vec3(.050,.026,.013),vec3(.17,.098,.050),ns(q*vec3(52.,4.,52.))); a*=.35+1.1*smoothstep(.25,.65,dirt); a=mix(a,vec3(.24,.17,.11),smoothstep(.80,.88,ns(vec3((q.x+q.y)*60.,(q.x-q.y)*5.,1.)))*.6); ro=.72; }
  else if(m==5.){ a=mix(vec3(.030,.022,.034),vec3(.085,.062,.080),dirt); ro=.95; sh=.10; }
  else if(m==6.){ float ta=smoothstep(.42,.66,dirt+(1.-ao)*.4); a=mix(vec3(.72,.47,.17),vec3(.13,.09,.04),ta*.8); mt=1.-ta*.6; ro=.30+.35*ta+.1*fine; }
  else if(m==7.){ a=mix(vec3(.022,.014,.010),vec3(.11,.060,.036),smoothstep(.25,.7,dirt)); a*=.6+.8*ns(q*vec3(150.,34.,150.)); ro=.62; sh=.30; vec2 w=vec2(abs(q.x)-.12-.05*sin(q.z*9.),q.y-1.12); a=mix(a,vec3(.32,.075,.02)*(.5+dirt),smoothstep(.09,.05,length(w))*step(q.z,-.12)*.8); }
  else if(m==9.){ a=vec3(.012,.008,.007); ro=.13+.10*fine; }
  else { a=mix(vec3(.10,.008,.008),vec3(.30,.028,.020),dirt); ro=.9; sh=.12; }
  vec3 v=-d, H=normalize(L+v); float nl=max(dot(n,L),0.), nv=max(dot(n,v),.02), nh=max(dot(n,H),0.), al=ro*ro, D=al*al/(3.1416*pow(nh*nh*(al*al-1.)+1.,2.)), G=nl*nv/((nl*(1.-al*.5)+al*.5)*(nv*(1.-al*.5)+al*.5)); vec3 F0=mix(vec3(.04),a,mt), F=F0+(1.-F0)*pow(1.-max(dot(H,v),0.),5.);
  vec3 lc=vec3(1.,.60,.29)*34./(ld*ld); vec3 c=(a*(1.-mt)/3.1416*nl+F*D*G/(4.*nl*nv+.001)*nl)*lc*s;
  c+=a*(1.-mt)*(vec3(.040,.027,.019)*(.5+.5*n.y)+vec3(.012,.014,.020))*ao*1.5; vec3 r=reflect(d,n); c+=(F0+(max(vec3(1.-ro),F0)-F0)*pow(1.-nv,5.))*env(r,L)*ao*mix(.35,1.6,mt)*mix(.35,1.,s);
  if(PF.x+PF.y>0.){ vec3 fp=PF.y<1.&&PF.y>0.?ballAt():vec3(.10*sin(PF.w*31.),EYE-.42,ADV+.85); float pw=PF.y<1.&&PF.y>0.?.55:PF.x*(.85+.35*sin(PF.w*47.)*sin(PF.w*29.)); vec3 l=fp-p; float d2=dot(l,l); l/=sqrt(d2); c+=(a*(1.-mt)*max(dot(n,l)*.85+.15,0.)*1.1+F0*pow(max(dot(r,l),0.),8.)*(mt*2.5+.4))*vec3(1.,.40,.10)*pw*2.6/(d2+.22)*ao; }
  if(ORB>0.){ vec3 l=orbAt()-p; float d2=dot(l,l); l/=sqrt(d2); c+=(a*(1.-mt)*.9*max(dot(n,l)*.8+.2,0.)+F0*pow(max(dot(r,l),0.),12.)*mt*3.)*vec3(.16,.62,1.)*ORB*.85/(d2+.10)*ao; }
  float rim=pow(1.-nv,3.)*max(dot(n,normalize(vec3(.9,.35,-.30))),0.); c+=vec3(.42,.55,.80)*rim*(.35+a*1.2+sh)*ao*.75; c+=lc*a*sh*pow(1.-nv,2.5)*s*.35;
  if(m==2.) c+=vec3(1.,.46,.13)*GLOW*(.16+.55*pow(1.-nv,2.)+.12*fine); c+=a*(1.-mt)*FILL*(.4+.6*max(dot(n,normalize(vec3(-.5,.1,1.))),0.))*ao; float fall=smoothstep(LOW,HIGH,p.y+.08*(hz-.5)); c*=mix(.05,1.,fall)*smoothstep(1.02,.62,abs(u.x))*smoothstep(1.0,.80,u.y); return c+bg*.25; }
/** 燃える玉。芯・ゆれる炎・まわりの光 */
vec3 orb(vec2 u){ if(ORB<=0.) return vec3(0.); vec3 o=vec3(0.,EYE+.12,6.), d=normalize(vec3(u*ZOOM/6.,-1.)+vec3(0.,-.02,0.)), b=orbAt()-o; float t=dot(b,d); vec3 q=d*t-b; float R=.05+.10*sqrt(ORB), l=length(q); if(t<.05) return vec3(0.); float hide=HT<t-.02?.0:1.;
  float up=max(q.y,0.); vec2 w=vec2(q.x*(1.+up*2.2/R*.35),q.y*(q.y>0.?.52:1.1)); float n=fbm(vec3(q.xy/R*1.15-vec2(0.,PC.z*5.+ORB*6.),ORB*3.)); float e=length(w)/R-(n-.45)*1.35; float fl=smoothstep(1.15,.15,e), co=smoothstep(.62,.0,e);
  return (vec3(.05,.34,1.)*fl*1.5+vec3(.55,.95,1.)*co*3.2)*hide+vec3(.05,.22,.50)*ORB*.0085/(l*l+R*R*.6)*mix(.35,1.,hide)*smoothstep(1.05,.35,length(u)); }
/** 魔術師の炎。飛んでくる火の玉と、敵の前後に重ねた燃えあがる炎 */
vec3 fire(vec2 u){ if(PF.x+PF.y<=0.) return vec3(0.); vec3 o=vec3(0.,EYE+.12,6.), d=normalize(vec3(u*ZOOM/6.,-1.)+vec3(0.,-.02,0.)), c=vec3(0.); float T=PF.w;
  if(PF.y>0.&&PF.y<1.){ vec3 b=ballAt()-o; float t=dot(b,d); vec3 q=d*t-b; float R=.115, l=length(q); vec2 w=q.xy-vec2(.10,-.22)*clamp(dot(q.xy,vec2(.42,-.9))/R,0.,2.5)*R*1.2; float n=fbm(vec3(q.xy/R*1.3+vec2(-T*9.,T*20.),T*6.)), e=length(w)/R-(n-.45)*1.5, f=smoothstep(1.2,.1,e); c+=(vec3(1.,.27,.04)*f*1.6+vec3(1.,.75,.35)*pow(f,3.)*3.2)*step(t,HT+.1)+vec3(1.,.34,.08)*.010/(l*l+.02)*smoothstep(1.1,.4,length(u)); }
  if(PF.x>0.) for(int k=0;k<4;k++){ float fk=float(k), t=(6.-ADV-mix(.62,-.40,fk/3.))/-d.z; if(t>HT) continue; vec2 q=(o+d*t).xy-vec2(.07*sin(fk*2.4),EYE-ZOOM*.98); float x=q.x+(ns(vec3(q*vec2(3.2,2.6)-vec2(0.,T*5.),fk*5.))-.5)*.34*(.25+q.y), n=fbm(vec3(x*3.1+fk*7.1,q.y*1.9-T*4.2,T*1.6+fk*3.)), h=q.y/(ZOOM*2.05*PF.x+.05), w=x/(ZOOM*.62*(1.-.5*clamp(h,0.,1.)));
    float f=smoothstep(.05,1.15,PF.x*.55+.40-h*.80-w*w*.55+(n-.46)*3.1); c+=(vec3(1.,.17,.018)*f*.62+vec3(1.,.42,.07)*f*f*.55+vec3(1.,.80,.42)*pow(f,6.)*.55)*(k==0?.42:.60)*smoothstep(-.12,.35,h+.06); }
  return c*smoothstep(1.02,.72,abs(u.x))*smoothstep(1.02,.70,u.y); }
vec3 aces(vec3 x){ return clamp(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14),0.,1.); }
void main(){ vec3 c=vec3(0.); for(int i=0;i<uCount;i++){ int k=i%4; vec2 j=k==0?vec2(.125,.375):k==1?vec2(-.375,.125):k==2?vec2(.375,-.125):vec2(-.125,-.375); PA=uPose[i*5].xyz; ADV=uPose[i*5].w; PB=uPose[i*5+1].xyz; LEAN=uPose[i*5+1].w; PV=uPose[i*5+2].xyz; PW=uPose[i*5+2].w; PC=uPose[i*5+3].xyz; PK=uPose[i*5+3].w; PF=uPose[i*5+4]; vec2 u=(gl_FragCoord.xy+j)/uSize*2.-1.; vec3 s=scene(u); c+=aces((s+orb(u)+fire(u))*1.15); } c=pow(c/float(uCount),vec3(1./2.2)); gl_FragColor=vec4(c,1.); }`;

const LIGHT = { bones: [.50, 1.30], spider: [-.22, .50], monk: [.52, 1.12], guard: [.45, 1.25] }, TILE = 48;   // 足もとは闇に沈める

// ---- 姿勢。A: 武器を持つ手のずれ B: ひじのずれ V: 刃の向き W: 脚の上がり・目の光 adv: 前へ出る lean: 前へ傾く C・K: 盾のずれ、炎の場所と強さ、体の回り F: 浴びた火の強さ、飛んでくる火の玉の進み(0〜1)、沈みこみ ----
const REST = { bones: [-.16, 1, .02], spider: [0, 1, 0], monk: [.05, 1, .10], guard: [0, -1, .02] };
const P = (t, adv, lean, A = [0, 0, 0], B = [0, 0, 0], V = null, W = 0, C = [0, 0, 0], K = 0, F = [0, 0, 0]) => ({ t, adv, lean, A, B, V, W, C, K, F });
/** keys: 姿勢の並び。fast から hit までは一気に動く。at: 絵を描く時刻(ms)
 *  a: いつもの攻撃 b: 2つ目の攻撃 c: 武器や盾で受ける d: 魔術師の炎にひるむ e: 倒れる */
export const ATTACK = {
  // a: 肩の後ろまで振りかぶり、斜めに切りおろす b: 盾ごと体当たり
  bones: { a: { hit: 600, end: 1120, shake: 5, at: [0, 90, 180, 270, 370, 500, 545, 575, 600, 640, 700, 790, 890, 1000], keys: [P(0, 0, 0), P(370, -.25, -.16, [.16, .25, -.26], [.0, .27, -.12], [.35, .80, -.55]), P(500, -.30, -.20, [.18, .27, -.30], [.0, .28, -.14], [.42, .76, -.62]), P(600, 1.25, .30, [.56, -.28, .46], [.18, .00, .28], [.62, -.10, .70]), P(690, 1.35, .36, [.78, -.52, .36], [.24, -.08, .28], [.75, -.62, .30]), P(1120, 0, 0)] }, b: { hit: 520, end: 1040, shake: 8, at: [0, 90, 190, 300, 420, 460, 490, 520, 570, 660, 780, 910], keys: [P(0, 0, 0), P(300, -.40, -.16, [.05, .06, -.18], [.04, .06, -.14], [-.30, .92, -.30], 0, [.05, -.04, -.17]), P(420, -.46, -.18, [.06, .06, -.20], [.04, .06, -.16], [-.32, .90, -.34], 0, [.06, -.04, -.19]), P(520, 2.15, .26, [.02, -.04, -.16], [.02, -.02, -.10], [-.42, .86, -.25], 0, [.02, .27, .62]), P(620, 2.25, .28, [.02, -.05, -.16], [.02, -.02, -.10], [-.42, .86, -.25], 0, [.02, .28, .64]), P(1040, 0, 0)] },
    c: { hit: 190, end: 640, blur: [-110, 0], at: [0, 70, 130, 190, 250, 340, 450, 550], keys: [P(0, 0, 0), P(150, .10, .06, [.44, .02, .20], [.14, .06, .14], [.80, .55, .22], 0, [-.24, .28, .20]), P(190, .06, .04, [.44, .02, .20], [.14, .06, .14], [.80, .55, .22], 0, [-.24, .28, .18]), P(260, -.42, -.12, [.40, .0, .06], [.12, .04, .06], [.74, .62, .20], 0, [-.22, .22, .02]), P(400, -.34, -.06, [.42, .02, .14], [.13, .05, .10], [.80, .55, .22], 0, [-.24, .26, .12]), P(640, 0, 0)] },
    d: { hit: 250, end: 1250, blend: true, blur: [0, 0], at: [0, 85, 170, 250, 310, 380, 460, 550, 640, 740, 850, 970, 1100], keys: [P(0, 0, 0, undefined, undefined, null, 0, undefined, 0, [0, .04, 0]), P(250, 0, 0, undefined, undefined, null, 0, undefined, 0, [0, .999, 0]), P(251, 0, 0, undefined, undefined, null, 0, undefined, 0, [.35, 1, 0]), P(340, -.70, -.34, [-.10, .10, -.16], [-.04, .10, -.10], [-.62, .74, -.30], 0, [.14, .10, -.16], 0, [1, 1, 0]), P(520, -.82, -.40, [-.12, .14, -.20], [-.04, .12, -.12], [-.72, .62, -.36], 0, [.18, .16, -.20], 0, [.92, 1, 0]), P(700, -.74, -.30, [-.06, .06, -.12], [-.02, .08, -.08], [-.50, .82, -.24], 0, [.12, .08, -.12], 0, [.72, 1, 0]), P(1080, -.10, -.02, undefined, undefined, null, 0, undefined, 0, [.0, 1, 0]), P(1250, 0, 0, undefined, undefined, null, 0, undefined, 0, [0, 1, 0])] },
    e: { hit: 760, end: 760, blur: [-471, -5], at: [0, 91, 175, 251, 319, 380, 441, 494, 547, 600, 646, 692, 730, 760], keys: [P(0, 0, 0), P(266, -.45, -.30, [-.06, .10, -.12], [-.04, .06, -.06], [-.70, .62, -.30], 0, [.10, .0, -.06], .10, [0, 0, .10]), P(760, -.20, .42, [-.06, -.62, .10], [-.02, -.30, .04], [-.95, -.25, .20], 0, [.16, -.46, .06], 1, [0, 0, .82])] } },
  // 前脚をふり上げて体を起こし、牙をひらいて飛びかかる b: 身をしずめ、糸をはく
  spider: { a: { hit: 640, end: 1150, shake: 6, at: [0, 80, 170, 270, 390, 530, 575, 610, 640, 690, 760, 850, 950, 1050], keys: [P(0, 0, 0), P(390, -.55, .42, [1, 0, 0], undefined, null, 1), P(530, -.62, .48, [1.25, 0, 0], undefined, null, 1.12), P(640, 1.9, -.05, [1.1, 0, 0], undefined, null, .55), P(740, 2.05, -.12, [-.25, 0, 0], undefined, null, .12), P(1150, 0, 0)] }, b: { hit: 620, end: 1700, shake: 3, at: [0, 100, 210, 330, 460, 550, 590, 620, 680, 800, 1300, 1500], keys: [P(0, 0, 0), P(460, -.35, -.10, [.3, 0, 0], undefined, null, .10), P(550, -.38, -.11, [.2, 0, 0], undefined, null, .10), P(620, .75, .16, [1.35, 0, 0], undefined, null, .55), P(720, .70, .14, [1.2, 0, 0], undefined, null, .50), P(1300, .45, .08, [.6, 0, 0], undefined, null, .30), P(1700, 0, 0)] },
    c: { hit: 190, end: 660, blur: [-110, 0], at: [0, 70, 130, 190, 250, 340, 450, 560], keys: [P(0, 0, 0), P(160, -.10, .10, undefined, undefined, null, .10, undefined, .9), P(190, -.12, .10, undefined, undefined, null, .10, undefined, 1), P(260, -.62, .20, undefined, undefined, null, .16, undefined, 1), P(400, -.50, .14, undefined, undefined, null, .10, undefined, .9), P(660, 0, 0)] },
    d: { hit: 250, end: 1250, blend: true, blur: [0, 0], at: [0, 85, 170, 250, 310, 380, 460, 550, 640, 740, 850, 970, 1100], keys: [P(0, 0, 0, undefined, undefined, null, 0, undefined, 0, [0, .04, 0]), P(250, 0, 0, undefined, undefined, null, 0, undefined, 0, [0, .999, 0]), P(251, 0, 0, undefined, undefined, null, 0, undefined, 0, [.35, 1, 0]), P(340, -.90, .34, undefined, undefined, null, .55, undefined, .2, [1, 1, 0]), P(520, -1.05, .42, [.6, 0, 0], undefined, null, .70, undefined, .1, [.92, 1, 0]), P(700, -.90, .26, [.3, 0, 0], undefined, null, .40, undefined, .4, [.72, 1, 0]), P(1080, -.10, -.02, undefined, undefined, null, 0, undefined, 0, [.0, 1, 0]), P(1250, 0, 0, undefined, undefined, null, 0, undefined, 0, [0, 1, 0])] },
    e: { hit: 820, end: 820, blur: [-508, -5], at: [0, 98, 189, 271, 344, 410, 476, 533, 590, 648, 697, 746, 787, 820], keys: [P(0, 0, 0), P(287, -.60, .34, [.4, 0, 0], undefined, null, .55, undefined, 0, [0, 0, 0]), P(820, -.75, -.10, [-.2, 0, 0], undefined, null, -.10, undefined, 1.1, [0, 0, .66])] } },
  // 目が光り、刃を引いて、音もなく突く b: 刃の先に青い炎をともし、放つ
  monk: { a: { hit: 700, end: 1200, shake: 4, at: [0, 110, 220, 330, 450, 610, 645, 672, 700, 750, 830, 920, 1010, 1100], keys: [P(0, 0, 0), P(450, -.20, -.10, [0, .16, -.10], undefined, [-.35, .90, .42], .8), P(610, -.24, -.12, [0, .18, -.12], undefined, [-.42, .72, .62], 1), P(700, 1.35, .20, [0, .16, .34], undefined, [-.62, .50, .60], 1), P(790, 1.42, .22, [0, .14, .36], undefined, [-.64, .44, .62], .7), P(1200, 0, 0)] }, b: { hit: 1050, end: 1500, shake: 5, at: [0, 110, 230, 350, 470, 590, 700, 800, 880, 940, 980, 1015, 1050, 1090, 1160, 1280, 1400], keys: [P(0, 0, 0, undefined, undefined, null, 0, [-.02, 1.66, .70], 0), P(350, -.25, -.06, [0, .04, .02], undefined, [0, 1, .22], 1.1, [-.02, 1.68, .72], .25), P(880, -.32, -.10, [0, .07, .0], undefined, [0, 1, .16], 1.9, [-.03, 1.73, .70], 1.5), P(1050, .35, .12, [0, .03, .18], undefined, [-.10, .80, .55], 1.6, [-.98, 1.36, 3.7], 2.6), P(1110, .36, .12, [0, .03, .18], undefined, [-.10, .80, .55], 1.0, [-1.3, 1.34, 5.0], .5), P(1200, .3, .1, [0, .02, .14], undefined, [-.05, .85, .4], .6, [-1.3, 1.34, 5.6], 0), P(1500, 0, 0, undefined, undefined, null, 0, [-1.3, 1.34, 5.6], 0)] },
    c: { hit: 190, end: 640, blur: [-110, 0], at: [0, 70, 130, 190, 250, 340, 450, 550], keys: [P(0, 0, 0), P(150, -.05, -.02, [0, .15, .06], undefined, [-.86, .46, .22], .5), P(190, -.08, -.03, [0, .15, .06], undefined, [-.86, .46, .22], .7), P(260, -.46, -.14, [0, .12, -.04], undefined, [-.80, .56, .18], .7), P(400, -.38, -.09, [0, .13, .0], undefined, [-.84, .50, .20], .4), P(640, 0, 0)] },
    d: { hit: 250, end: 1250, blend: true, blur: [0, 0], at: [0, 85, 170, 250, 310, 380, 460, 550, 640, 740, 850, 970, 1100], keys: [P(0, 0, 0, undefined, undefined, null, 0, undefined, 0, [0, .04, 0]), P(250, 0, 0, undefined, undefined, null, 0, undefined, 0, [0, .999, 0]), P(251, 0, 0, undefined, undefined, null, 0, undefined, 0, [.35, 1, 0]), P(340, -.66, -.34, [0, .20, -.10], undefined, [-.55, .82, .0], -.1, undefined, 0, [1, 1, 0]), P(520, -.80, -.42, [0, .26, -.12], undefined, [-.75, .62, -.1], -.3, undefined, 0, [.92, 1, 0]), P(700, -.68, -.28, [0, .18, -.08], undefined, [-.45, .88, .05], .2, undefined, 0, [.72, 1, 0]), P(1080, -.10, -.02, undefined, undefined, null, 0, undefined, 0, [.0, 1, 0]), P(1250, 0, 0, undefined, undefined, null, 0, undefined, 0, [0, 1, 0])] },
    e: { hit: 860, end: 860, blur: [-533, -5], at: [0, 103, 198, 284, 361, 430, 499, 559, 619, 679, 731, 783, 826, 860], keys: [P(0, 0, 0), P(301, -.45, -.30, [0, .16, -.08], undefined, [-.70, .70, .0], .2, undefined, 0, [0, 0, .06]), P(860, -.60, .22, [0, -.20, -.06], undefined, [-.60, -.50, .55], -.4, undefined, 0, [0, 0, 1.05])] } },
  // 大剣を頭の上まで持ち上げ、重く振りおろす b: 低くかまえ(stance)、体ごと回ってなぎはらう
  guard: { a: { hit: 900, end: 1500, shake: 11, at: [0, 100, 200, 300, 410, 530, 790, 835, 870, 900, 960, 1070, 1200, 1350], keys: [P(0, 0, 0), P(240, -.30, -.04, [0, .34, .10], [.04, .16, .06], [.85, -.10, .50]), P(530, -.95, -.12, [0, .93, -.14], [.02, .58, .02], [.82, .52, -.12]), P(790, -1.02, -.15, [0, .97, -.20], [.02, .60, .0], [.76, .62, -.22]), P(900, 1.15, .30, [0, .16, .34], [-.06, .06, .22], [.10, -.22, .95]), P(1010, 1.20, .34, [0, -.08, .32], [-.06, -.02, .22], [.08, -.72, .66]), P(1500, 0, 0)] }, b: { hit: 960, end: 1650, shake: 14, stance: 560, blur: [-150, 130], at: [0, 130, 270, 410, 560, 780, 850, 895, 930, 960, 995, 1035, 1090, 1180, 1320, 1480], keys: [P(0, 0, 0), P(560, -.30, .10, [0, .05, -.06], [.07, .03, -.05], [.90, -.04, .36], 0, undefined, .72), P(800, -.40, .12, [0, .06, -.08], [.08, .03, -.06], [.92, -.02, .28], 0, undefined, .86), P(960, 1.05, .20, [0, .10, .10], [.0, .06, .06], [.06, -.03, 1], 0, undefined, 0), P(1075, 1.10, .18, [0, .10, .04], [.03, .05, .0], [-.90, -.05, .42], 0, undefined, -.72), P(1180, .95, .14, [0, .08, .0], [.03, .04, .0], [-.94, -.10, .30], 0, undefined, -.80), P(1650, 0, 0)] },
    c: { hit: 220, end: 760, blur: [-150, 0], at: [0, 70, 130, 180, 220, 290, 400, 530, 640], keys: [P(0, 0, 0), P(90, 0, .02, [0, .12, .08], [.04, .06, .05], [.92, -.10, .38]), P(200, .04, .04, [0, .18, .10], [.05, .10, .06], [.50, .85, .14]), P(220, .04, .04, [0, .18, .10], [.05, .10, .06], [.50, .85, .14]), P(290, -.20, -.05, [0, .15, .02], [.05, .08, .02], [.46, .88, .08]), P(470, -.14, -.02, [0, .16, .04], [.05, .08, .03], [.50, .85, .12]), P(620, -.05, 0, [0, .10, .06], [.04, .05, .04], [.92, -.20, .32]), P(760, 0, 0)] },
    d: { hit: 250, end: 1250, blend: true, blur: [0, 0], at: [0, 85, 170, 250, 310, 380, 460, 550, 640, 740, 850, 970, 1100], keys: [P(0, 0, 0, undefined, undefined, null, 0, undefined, 0, [0, .04, 0]), P(250, 0, 0, undefined, undefined, null, 0, undefined, 0, [0, .999, 0]), P(251, 0, 0, undefined, undefined, null, 0, undefined, 0, [.35, 1, 0]), P(340, -.40, -.20, [0, .10, -.04], [.08, .05, -.05], [.22, -.96, .14], 0, undefined, .14, [1, 1, 0]), P(520, -.50, -.24, [0, .14, -.06], [.10, .08, -.06], [.32, -.92, .16], 0, undefined, .24, [.92, 1, 0]), P(700, -.42, -.16, [0, .08, -.02], [.06, .04, -.04], [.18, -.97, .10], 0, undefined, .10, [.72, 1, 0]), P(1080, -.10, -.02, undefined, undefined, null, 0, undefined, 0, [.0, 1, 0]), P(1250, 0, 0, undefined, undefined, null, 0, undefined, 0, [0, 1, 0])] },
    e: { hit: 1050, end: 1050, blur: [-651, -5], at: [0, 126, 242, 346, 441, 525, 609, 682, 756, 830, 892, 956, 1008, 1050], keys: [P(0, 0, 0), P(368, -.30, -.16, [0, .06, -.04], [.08, .04, -.04], [.20, -.97, .10], 0, undefined, .12, [0, 0, .05]), P(1050, -.10, .40, [0, -.10, .06], [.02, -.06, .04], [.05, -.99, .10], 0, undefined, -.10, [0, 0, .86])] } },
};
const mix = (a, b, k) => a + (b - a) * k, mix3 = (a, b, k) => a.map((v, i) => mix(v, b[i], k));
function poseAt(name, move, t) { const { keys, hit } = ATTACK[name][move]; let i = 0; while (i < keys.length - 2 && t >= keys[i + 1].t) i++; const a = keys[i], b = keys[i + 1]; let k = Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t))); k = b.t === hit ? k * k : k * k * (3 - 2 * k); return P(t, mix(a.adv, b.adv, k), mix(a.lean, b.lean, k), mix3(a.A, b.A, k), mix3(a.B, b.B, k), mix3(a.V || REST[name], b.V || REST[name], k), mix(a.W, b.W, k), mix3(a.C, b.C, k), mix(a.K, b.K, k), mix3(a.F, b.F, k)); }

// ---- 描く。歩きを止めないよう、小さな升に分けて少しずつ進める ----
const STILL = 768, MOVE = 432, names = Object.keys(MODELS), wait = () => new Promise(r => { let ok = false; const f = () => { if (!ok) { ok = true; r(); } }; requestAnimationFrame(f); setTimeout(f, 50); });
const book = Object.fromEntries(names.map(n => [n, { still: null, a: [], b: [], c: [], d: [], e: [], packed: { a: [], b: [], c: [], d: [], e: [] } }])); let want = null, running = null, waiters = [];
/** 描き終わった絵。still: 1枚目 a, b: 攻撃 */
export const pictures = name => book[name];
export const ready = (name, move = 'a') => { const n = ATTACK[name][move].at.length, L = book[name][move]; for (let i = 0; i < n; i++) if (!L[i]) return false; return true; };
/** この敵を先に描く。1枚目ができたら返る */
export function summon(name) { want = name; unpack(name); return book[name].still ? Promise.resolve() : new Promise(r => waiters.push([name, r])); }
export const release = () => { const b = book[want]; want = null; if (b) for (const k of ORDER) { b[k].forEach(c => { if (c?.close) c.close(); else if (c) c.width = 0; }); b[k] = []; } };
function unpack(name) { const b = book[name]; for (const k of ORDER) b.packed[k].forEach((blob, i) => { if (blob && !b[k][i]) createImageBitmap(blob).then(m => { if (want === name && !b[k][i]) b[k][i] = m; else m.close(); }); }); }
/** 次に出る敵を、列の先頭にする */
export const prefer = name => { names.splice(names.indexOf(name), 1); names.unshift(name); };
const ORDER = ['c', 'a', 'd', 'b', 'e'];
function nextJob() {   // 次に出る敵はひととおり。ほかは1枚目のあと、ORDER の順
  for (const n of [want, names[0]]) { const j = n && jobOf(n); if (j) return j; } for (const kind of ['still', ...ORDER]) for (const n of names) { const j = jobOf(n); if (j && j.kind === kind) return j; } return null;
}
function jobOf(n) {
  const b = book[n]; if (!b.still) return { n, kind: 'still', size: STILL, poses: Array(4).fill(P(0, 0, 0)) };
  for (const kind of ORDER) { const A = ATTACK[n][kind], i = b.packed[kind].length; if (i === A.at.length) continue; const t = A.at[i], gap = Math.min(45, (A.at[i + 1] ?? A.end) - t), [lo, hi] = A.blur || [-130, 60], blur = t > A.hit + lo && t < A.hit + hi ? gap * .7 : 0, c = blur ? 8 : 2; return { n, kind, size: MOVE, poses: Array.from({ length: c }, (_, k) => poseAt(n, kind, t + ((k * 3 % c + .5) / c - .5) * blur)) }; }
  return null;
}
/** busy(): 歩いている途中なら真。1コマに描く量は、機種の速さに合わせて加減する */
export function start(renderer, busy = () => false) { return running ||= (async () => {
  const cam = new THREE.Camera(), scene = new THREE.Scene(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), mats = {}, rts = {}; quad.frustumCulled = false; scene.add(quad); let n = 0, load = 2, last = performance.now();
  const breathe = async () => { const goal = want ? 45 : busy() ? 21 : 34; await wait(); const now = performance.now(), dt = now - last; last = now; load = Math.min(40, Math.max(.5, load * (dt < goal ? 1.12 : .72))); };
  for (let j; j = nextJob();) {
    if (!mats[j.n]) { mats[j.n] = material(j.n); quad.material = mats[j.n]; await renderer.compileAsync(scene, cam); }
    const m = quad.material = mats[j.n], rt = rts[j.size] ||= new THREE.WebGLRenderTarget(j.size, j.size, { type: THREE.UnsignedByteType, depthBuffer: false }), k = j.size / TILE; rt.scissorTest = true; m.uniforms.uSize.value.set(j.size, j.size); m.uniforms.uCount.value = j.poses.length; j.poses.forEach((p, i) => { const v = p.V || REST[j.n], q = m.uniforms.uPose.value; q[i * 5].set(...p.A, p.adv); q[i * 5 + 1].set(...p.B, p.lean); q[i * 5 + 2].set(...v, p.W); q[i * 5 + 3].set(...p.C, p.K); q[i * 5 + 4].set(...p.F, p.t / 1000); });
    for (let i = 0; i < k * k; i++) { rt.scissor.set(i % k * TILE, Math.floor(i / k) * TILE, TILE, TILE); const old = renderer.getRenderTarget(); renderer.setRenderTarget(rt); renderer.render(scene, cam); renderer.setRenderTarget(old); if ((n += j.poses.length / 4) >= load) { n = 0; await breathe(); } }
    const S = j.size, px = new Uint8Array(S * S * 4); await renderer.readRenderTargetPixelsAsync(rt, 0, 0, S, S, px); const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), im = g.createImageData(S, S), row = S * 4; for (let y = 0; y < S; y++) im.data.set(px.subarray((S - 1 - y) * row, (S - y) * row), y * row); g.putImageData(im, 0, 0);
    const b = book[j.n]; if (j.kind === 'still') { b.still = c; } else { const L = b.packed[j.kind], i = L.length; L.push(null); if (want === j.n) b[j.kind][i] = c; c.toBlob(blob => { L[i] = blob; if (want === j.n) b[j.kind][i] ||= c; if (b[j.kind][i] !== c) c.width = 0; }, 'image/jpeg', .93); } waiters = waiters.filter(([q, r]) => !(q === j.n && (r(), true)));
  }
  Object.values(mats).forEach(m => m.dispose()); Object.values(rts).forEach(t => t.dispose()); quad.geometry.dispose();
})(); }
function material(name) {
  const M = MODELS[name], f = x => x.toFixed(3), [lo, hi] = LIGHT[name];
  return new THREE.ShaderMaterial({ uniforms: { uSize: { value: new THREE.Vector2() }, uPose: { value: Array.from({ length: 40 }, () => new THREE.Vector4()) }, uCount: { value: 4 } }, vertexShader: 'void main(){ gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: `precision highp float;\n#define EYE ${f(M.eye[1])}\n#define ZOOM ${f(M.zoom)}\n#define TURN (${f(M.turn)}${name === 'guard' ? '+PK' : ''})\n#define LOW (${f(lo)})\n#define HIGH ${f(hi)}\n#define FILL ${name === 'spider' ? 'vec3(1.5,.92,.52)*clamp(abs(ADV)*1.4,0.,1.)' : 'vec3(0.)'}\n#define GLOW ${name === 'monk' ? 'PW' : '0.'}
#define ORB ${name === 'monk' ? 'PK' : '0.'}
uniform vec4 uPose[40]; uniform int uCount; vec3 PA,PB,PV,PC; vec4 PF; float ADV,LEAN,PW,PK;\n${LIB}
vec3 pose(vec3 p){ p.z-=ADV; p.y+=PF.z; p.xz*=rot(TURN); ${name === 'spider' ? 'p.x-=max(ADV,0.)*.09; p.y-=max(ADV,0.)*.13+LEAN*max(p.z+.45,0.);' : 'float w=max(p.y-.75,0.); p.z-=LEAN*w; p.y+=abs(LEAN)*w*.12;'} return p; }
vec2 map(vec3 p){ vec2 r=vec2(9.,0.); p=pose(p); ${M.map} return r; }\n${SHADE}`, depthTest: false, depthWrite: false });
}
