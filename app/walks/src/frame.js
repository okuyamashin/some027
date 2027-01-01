// 迷宮探索の枠。画面全体を1冊の本に見立て、革表紙に窓を切り、窓の底には羊皮紙を敷く(迷宮の絵の窓では、地図を開いたときに見える)。
// 窓の位置から凹凸を計算して光を当てる。動かないので、開いたときと大きさが変わったときだけ描く
const FS = `#version 300 es
precision highp float; out vec4 o; uniform vec4 W[4]; uniform vec2 R; uniform float D,G;   // W: 窓 [x,y,幅,高さ] R: 全体 D: 画素の細かさ G: 枠の太さ
const float PAPER=.86;   // 紙の明るさ
float h1(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x*1.7+p.y*p.x); }
float ns(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }
float fb(vec2 p){ float a=.5,s=0.; for(int i=0;i<6;i++){ s+=a*ns(p); p=mat2(1.6,1.2,-1.2,1.6)*p+7.1; a*=.5; } return s; }
float box(vec2 p,vec2 c,vec2 b){ vec2 q=abs(p-c)-b; return length(max(q,0.))+min(max(q.x,q.y),0.); }
float holes(vec2 p,out int id){ float d=1e5; for(int i=0;i<4;i++){ vec2 b=W[i].zw*.5; float e=box(p,W[i].xy+b,b); if(e<d){ d=e; id=i; } } return d; }
float cell(vec2 p){ vec2 i=floor(p),f=fract(p); float a=9.,b=9.; for(int y=-1;y<2;y++) for(int x=-1;x<2;x++){ vec2 g=vec2(x,y),r=g+vec2(h1(i+g),h1(i+g+41.))-f; float d=dot(r,r); if(d<a){ b=a; a=d; } else if(d<b) b=d; } return sqrt(b)-sqrt(a); }
/** 高さ。革のしぼ、箔押しの線(gilt)と四隅の丸、紙のうねり */
float H(vec2 p,out float gilt){ int id; gilt=0.; float dh=holes(p,id),de=-box(p,R*.5,R*.5); if(dh<=0.) return -3.+fb(p*.06)*1.6+fb(p*.5)*.35;
  float h=4.*sqrt(clamp(dh/(G*.22),0.,1.))+4.*sqrt(clamp(de/(G*.3),0.,1.))+min(cell(p*.36),.30)*3.2+fb(p*.03)*3., a=min(min(abs(dh-G*.27)-.9,abs(dh-G*.40)-.35),abs(de-G*.62)-.8), s=length(min(p,R-p)-G*.62);
  a=min(a,min(abs(s-G*.26)-.6,s-G*.09)); gilt=smoothstep(.6,-.3,a)*smoothstep(.22,.42,fb(p*.17)); return h-smoothstep(.9,-.4,a)*1.6; }
vec3 env(vec3 r){ float y=-r.y; return mix(vec3(.05,.035,.025),vec3(1.25,.86,.50),smoothstep(.15,.85,y))+vec3(1.9,1.45,.95)*exp(-pow((y-.72)/.11,2.))*(.6+.4*sin(r.x*5.+1.)); }
void main(){ vec2 p=vec2(gl_FragCoord.x,R.y*D-gl_FragCoord.y)/D; float gt,q; int id; const float e=.6; vec3 n=normalize(vec3((H(p-vec2(e,0),q)-H(p+vec2(e,0),q))/(2.*e),(H(p-vec2(0,e),q)-H(p+vec2(0,e),q))/(2.*e),1.35)); H(p,gt);
  float dh=holes(p,id),de=-box(p,R*.5,R*.5); vec3 l=normalize(vec3(-.40,-.78,.62)),r=reflect(vec3(0,0,-1),n),c; float df=max(dot(n,l),0.),torch=mix(.55,1.18,exp(-pow(length((p-vec2(R.x*.36,R.y*.30))/R.y)*1.15,2.)));
  if(dh>0.){ vec3 al=mix(vec3(.17,.052,.030),vec3(.085,.030,.020),fb(p*.03+4.)); al=mix(al,vec3(.26,.11,.06),smoothstep(G*.16,0.,min(dh,de))*.5); c=al*(vec3(1.5,1.2,.9)*df*1.25+.22)*mix(.45,1.,smoothstep(0.,G*.22,min(dh,de)))+vec3(1.,.8,.55)*pow(max(dot(r,l),0.),18.)*.07; c=mix(c,vec3(.80,.53,.20)*(df*.95+.22)+env(r)*.10,gt*.9)*torch; }
  else { float t=fb(p*.012+float(id)*9.),s=fb(p*.055+20.); c=mix(vec3(.68,.52,.31),vec3(.57,.41,.22),t)*PAPER*(.90+.18*s)*(.70+.42*df); c*=mix(vec3(.42,.28,.16),vec3(1.),smoothstep(0.,16.,-dh+(fb(p*.07)-.5)*13.))*(.96+.06*h1(floor(p*2.)))*mix(.45,1.,smoothstep(0.,5.,-dh))*mix(1.,torch,.35); }
  c=c/(1.+c*.25)+(h1(gl_FragCoord.xy)-.5)/255.; o=vec4(pow(max(c,0.),vec3(1./1.9)),1.); }`;
const VS = '#version 300 es\nvoid main(){ gl_Position=vec4(vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.,0,1); }';
const game = document.querySelector('#game'), out = game.querySelector('#frame'), wins = ['top', 'view', 'msg', 'party'].map(i => document.getElementById(i)), gl = document.createElement('canvas').getContext('webgl2', { preserveDrawingBuffer: true, antialias: false });
function build() { const P = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); gl.attachShader(P, x); } gl.linkProgram(P); if (!gl.getProgramParameter(P, gl.LINK_STATUS)) { if (!gl.isContextLost()) console.error(gl.getProgramInfoLog(P)); return null; } gl.useProgram(P); return n => gl.getUniformLocation(P, n); }
let U = gl && build(), was = '';
function paint() {
  if (!U || gl.isContextLost()) return; const g = game.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1), W = wins.flatMap(w => { const r = w.getBoundingClientRect(); return [r.x - g.x, r.y - g.y, r.width, r.height]; }), key = [g.width, g.height, d, ...W].join(); if (key === was || !g.width) return; was = key;
  const c = gl.canvas; c.width = out.width = Math.round(g.width * d); c.height = out.height = Math.round(g.height * d); gl.viewport(0, 0, c.width, c.height); gl.uniform2f(U('R'), g.width, g.height); gl.uniform1f(U('D'), d); gl.uniform1f(U('G'), parseFloat(getComputedStyle(game).rowGap)); gl.uniform4fv(U('W'), W); gl.drawArrays(gl.TRIANGLES, 0, 3); out.getContext('2d').drawImage(c, 0, 0); c.width = c.height = 1;
}
if (gl) { gl.canvas.addEventListener('webglcontextlost', e => e.preventDefault()); gl.canvas.addEventListener('webglcontextrestored', () => { U = build(); was = ''; paint(); }); const ro = new ResizeObserver(paint); [game, ...wins].forEach(w => ro.observe(w)); paint(); }
