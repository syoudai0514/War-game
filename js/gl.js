// ============================================================
//  gl.js — 依存ゼロの小さな WebGL2 レンダラ(インスタンス描画専用)
//  同じモデルを何百体でも1回の描画命令で出す。影は地面へ潰した同モデルを描く。
// ============================================================

const VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 a_pos; layout(location=1) in vec3 a_nrm;
layout(location=2) in vec4 a_col;  layout(location=3) in vec2 a_limb;
layout(location=4) in vec4 i_pos;  layout(location=5) in vec3 i_scl;
layout(location=6) in vec4 i_col;  layout(location=7) in vec2 i_fx;
uniform mat4 u_vp; uniform float u_shadow; uniform vec3 u_eye;
out vec3 v_n; out vec4 v_c; out float v_fl; out float v_d; out vec3 v_w; out vec2 v_x;
void main(){
  vec3 p=a_pos, n=a_nrm;
  if(abs(a_limb.x)>9.0){                   // 翼: 付け根を軸に羽ばたく
    float a=sin(i_fx.y)*(a_limb.x-10.0*sign(a_limb.x)), c=cos(a), s=sin(a); float y=p.y-a_limb.y;
    p.xy=vec2(p.x*c-y*s, p.x*s+y*c+a_limb.y); n.xy=vec2(n.x*c-n.y*s,n.x*s+n.y*c);
  } else if(a_limb.x!=0.0){                       // 手足を付け根(a_limb.y)で振る
    float a=sin(i_fx.y)*a_limb.x, c=cos(a), s=sin(a); float y=p.y-a_limb.y;
    p.yz=vec2(y*c-p.z*s+a_limb.y, y*s+p.z*c); n.yz=vec2(n.y*c-n.z*s,n.y*s+n.z*c);
  }
  p*=i_scl; n/=i_scl; v_x=vec2(p.y, a_col.a);
  float c=cos(i_pos.w), s=sin(i_pos.w);
  p.xz=vec2(p.x*c+p.z*s,-p.x*s+p.z*c); n.xz=vec2(n.x*c+n.z*s,-n.x*s+n.z*c);
  p+=i_pos.xyz;
  if(u_shadow>0.5){ p.xz+=max(p.y,0.0)*vec2(0.5,0.28); p.y=0.015; }
  v_n=normalize(n); v_w=p; v_fl=i_fx.x; v_d=distance(p,u_eye);
  v_c=vec4(mix(a_col.rgb, i_col.rgb*(0.55+0.45*a_col.r), max(a_col.a,0.0)), i_col.a);
  gl_Position=u_vp*vec4(p,1.0);
}`;
const FS = `#version 300 es
precision highp float;
in vec3 v_n; in vec4 v_c; in float v_fl; in float v_d; in vec3 v_w; in vec2 v_x;
uniform float u_icon; uniform vec3 u_sky; uniform float u_mode; uniform vec3 u_fog; uniform vec2 u_fogR; uniform vec3 u_sun; uniform vec3 u_amb; uniform vec3 u_eye;
out vec4 o;
void main(){
  if(u_mode<0.5){
    vec3 n=normalize(v_n); vec3 L=normalize(vec3(-0.5,0.95,0.42));
    float d=max(dot(n,L),0.0); vec3 V=normalize(u_eye-v_w);
    float glow=step(v_x.y,-.9);                                 // 自分で光る面(目・炉心)
    float metal=v_x.y<-.2?.55*(1.-glow):clamp(v_c.a-1.0,0.0,1.0)*max(v_x.y,0.);                 // alpha=2 で塗装面が金属になる
    vec3 b=v_c.rgb; float lum=dot(b,vec3(.3,.6,.1));
    float gloss=mix(mix(.26,.5,smoothstep(.35,.1,lum)),1.0,metal); // 暗い部品(銃・履帯)は鉄らしく光らせる
    float nv=max(dot(n,V),0.0), fr=pow(1.0-nv,3.5);
    vec3 R=reflect(-V,n);
    vec3 env=mix(b*.35+vec3(.10,.09,.09),mix(u_fog,u_sky,clamp(R.y,0.,1.)),smoothstep(-.12,.22,R.y));  // 空と地面の映り込み
    float sp=pow(max(dot(n,normalize(L+V)),0.0),mix(38.0,70.0,metal))*gloss;
    float ao=mix(.62,1.0,smoothstep(0.0,.55,v_x.x));             // 足元ほど暗く
    vec3 bounce=mix(vec3(.96,.9,.84),vec3(1.0),n.y*.5+.5);
    vec3 c=b*(u_amb*(0.68+0.36*n.y)*bounce*ao+u_sun*d*1.08*mix(ao,1.,.5));
    c=mix(c,env*mix(vec3(1.),b*1.5,.85)+b*d*.3,metal*.62);
    c+=env*fr*(.22+.35*metal)+u_sun*sp*1.25;
    c=mix(c,b*1.15+vec3(.10)*nv,glow);
    c=mix(c,vec3(1.0),clamp(v_fl,0.0,1.0)*0.55);
    float f=smoothstep(u_fogR.x,u_fogR.y,v_d);
    float em=smoothstep(.5,.9,sp)*.55*(1.+metal)+clamp(v_fl,0.,1.)*.12+glow*.7;
    o=vec4(mix(c,u_fog,f),u_icon>.5?1.0:em*(1.-f));
  } else if(u_mode<1.5){ o=v_c; }          // 影・半透明・発光
  else { vec3 n=normalize(v_n); float e=pow(abs(dot(n,normalize(u_eye-v_w))),1.6); o=vec4(v_c.rgb*v_c.a*e,v_c.a*e*.7); }  // 中心が明るい光の玉
}`;
const GVS = `#version 300 es
precision highp float; layout(location=0) in vec3 a_pos; uniform mat4 u_vp; uniform vec3 u_eye; out vec3 v_w; out float v_d;
void main(){ v_w=a_pos; v_d=distance(a_pos,u_eye); gl_Position=u_vp*vec4(a_pos,1.0); }`;
// 地面: 道路・縁石・地形をすべて計算で描く
const GFS = `#version 300 es
precision highp float; in vec3 v_w; in float v_d;
uniform vec3 u_fog; uniform vec2 u_fogR; uniform float u_dist; uniform float u_time; uniform float u_half; uniform float u_kind;
uniform vec3 u_eye; uniform vec3 u_sun; uniform vec3 u_g1; uniform vec3 u_g2; uniform vec3 u_road; uniform vec3 u_curb; out vec4 o;
float h(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
float ns(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
void main(){
  vec2 q=vec2(v_w.x, v_w.z-u_dist); float ax=abs(v_w.x); vec3 c; float em=0.0;
  float soft=smoothstep(60.0,20.0,v_d);
  if(ax<u_half){
    float gr=ns(q*26.0), big=ns(q*.55), mid=ns(q*4.0);
    c=u_road*(0.86+0.13*gr*soft+0.10*mid*soft+0.16*big);
    float tr=min(abs(ax-1.0),abs(ax-2.25)); c*=1.0-.13*smoothstep(.34,.0,tr)*(.6+.4*ns(q*vec2(6.,.6)));   // タイヤ跡
    float ck=abs(ns(q*vec2(1.3,.9)+3.7)-.5); c*=1.0-.34*smoothstep(.014,.0,ck)*soft*step(.54,ns(q*.23+9.));    // ひび
    float pt=smoothstep(.70,.72,ns(q*.33+21.)); c*=1.0-.12*pt;                                              // 補修跡
    c*=mix(.80,1.0,smoothstep(u_half,u_half-.9,ax));
    float e=0.02+v_d*0.0012;
    float dash=step(0.45,fract(q.y/5.0));
    float l=max(smoothstep(e,0.0,abs(ax-u_half/3.0)-0.05)*dash, smoothstep(e,0.0,abs(ax-u_half+0.28)-0.06));
    c=mix(c,vec3(0.96,.95,.9),l*(.42+.4*smoothstep(.25,.6,ns(q*5.0))));
    vec3 V=normalize(u_eye-v_w); vec3 H=normalize(normalize(vec3(-.5,.95,.42))+V); c+=u_sun*pow(max(H.y,0.),60.)*.10*(.5+gr);
    float seam=smoothstep(0.06,0.0,abs(fract(q.y/10.0)-0.5)*10.0-0.02)*soft; c*=1.0-0.16*seam;
  } else if(ax<u_half+0.55){
    float st=step(0.5,fract(q.y/2.4)); c=mix(u_curb,vec3(0.96),st);
    c*=0.82+0.25*smoothstep(u_half,u_half+0.3,ax);
  } else {
    float n=ns(q*.22)*.6+ns(q*.9)*.4;
    if(u_kind>2.5){                                    // 夜の海にかかる石橋
      float z=-v_w.z, off=1.3*smoothstep(15.,27.,z), lc=abs(ax-2.9-off), deck=z<6.6?step(ax,6.0):step(lc,2.55);
      if(z<6.6&&z>5.9) deck=step(ax,5.7);
      if(deck>.5){ vec2 b=vec2(v_w.x*.55,v_w.z*.8); b.x+=.5*step(.5,fract(floor(b.y)*.5)); vec2 e=abs(fract(b)-.5);
        c=u_road*(.86+.16*h(floor(b))+.12*ns(v_w.xz*9.)*soft+.1*ns(v_w.xz*.6)); c*=1.-.2*smoothstep(.465,.49,max(e.x,e.y))*soft;
        c*=mix(.72,1.,smoothstep(2.55,1.7,z<6.6?ax-3.4:lc)); }
      else { vec2 w=v_w.xz+vec2(u_time*.3,u_time*.5); n=ns(w*.6)*.6+ns(w*2.1)*.4; c=mix(u_g1,u_g2,n); c+=smoothstep(.7,.85,ns(w*3.+u_time*.5))*.05*soft; }
    }
    else if(u_kind>1.5){ float cr=abs(ns(q*.45)-.5)*2.0; c=mix(u_g2,u_g1,smoothstep(0.05,0.22,cr)); float hot=1.-smoothstep(0.03,0.16,cr); c+=vec3(1.,.55,.12)*hot*(.45+.2*sin(u_time*1.5+n*8.0)); em=hot*.75; c*=mix(.75+.5*ns(q*3.),1.,hot); }
    else if(u_kind>0.5){ vec2 w=q+vec2(u_time*.5,u_time*.9); n=ns(w*.5)*.55+ns(w*1.7-u_time*.4)*.45; c=mix(u_g1,u_g2,n); c+=smoothstep(.68,.8,n)*.35*soft; float sg=ns(w*3.1+u_time*.8)*ns(w*5.3-u_time); float gl=smoothstep(.52,.62,sg)*soft; c+=gl*.8; em=gl*.5; c*=.88+.2*ns(q*.12);
      c+=smoothstep(1.2,0.0,ax-u_half-.55)*.18; }
    else { float rp=sin(q.y*2.6+q.x*1.1+ns(q*.7)*7.0)*.5+.5;
      c=mix(u_g1,u_g2,n); c*=.90+.12*ns(q*7.0)*soft+.07*rp*soft; c=mix(c,c*vec3(.80,.86,.84),smoothstep(.6,.72,ns(q*.38+5.))*.55); }
    c*=0.86+0.14*smoothstep(0.55,2.2,ax-u_half);
  }
  float f=smoothstep(u_fogR.x,u_fogR.y,v_d); o=vec4(mix(c,u_fog,f),em*(1.-f));
}`;

const QVS = `#version 300 es
precision highp float; out vec2 v; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); v=p; gl_Position=vec4(p*2.-1.,.9999,1.); }`;
// 空: 太陽・雲・二重の山並み
const SFS = `#version 300 es
precision highp float; in vec2 v; uniform vec3 u_fog; uniform vec3 u_sky; uniform vec3 u_hill; uniform vec3 u_sun; uniform float u_hor; uniform float u_time; uniform float u_asp; uniform float u_x; uniform float u_dist; uniform float u_kind; out vec4 o;
float h(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
float ns(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
float fb(vec2 p){ return ns(p)*.5+ns(p*2.1)*.28+ns(p*4.3)*.14+ns(p*9.)*.08; }
void main(){
  float y=v.y-u_hor, x=(v.x-.5)*u_asp+u_x*.012;
  vec3 c=mix(u_fog,u_sky,smoothstep(0.0,.30,y));
  vec2 s=vec2(x-.13,y-.15); float r=length(s); c+=u_sun*(smoothstep(.035,.028,r)*.8+exp(-r*16.)*.5); float em=smoothstep(.04,.026,r);
  float cl=smoothstep(.50,.78,fb(vec2(x*5.+u_time*.012,y*13.+3.))); c=mix(c,vec3(1.)*(.72+.28*u_sun.r),cl*.62*smoothstep(.02,.12,y));
  float m1=.030+.060*fb(vec2(x*7.+11.,1.)), m2=.012+.045*fb(vec2(x*12.+40.,5.));
  float sharp=u_kind>1.5?.03*abs(fract(x*6.)-.5):0.; m1+=sharp;
  if(y<m1) c=mix(u_fog,u_hill,.52*smoothstep(0.,m1,y));
  if(y<m2) c=mix(u_fog,u_hill,.85*smoothstep(0.,m2,y));
  o=vec4(c,em*.6);
}`;
const PFS = `#version 300 es
precision mediump float; in vec2 v; uniform sampler2D u_t; uniform sampler2D u_b; uniform vec2 u_d; uniform float u_m; out vec4 o;
void main(){
  if(u_m<.5){ vec4 s=vec4(0.); for(int i=0;i<4;i++){ vec4 t=texture(u_t,v+u_d*vec2(float(i&1)-.5,float(i>>1)-.5)*2.); s+=vec4(t.rgb*t.a,1.); } o=s*.25; }
  else if(u_m<1.5){ vec3 s=texture(u_t,v).rgb*.227; s+=(texture(u_t,v+u_d*1.385).rgb+texture(u_t,v-u_d*1.385).rgb)*.316+(texture(u_t,v+u_d*3.231).rgb+texture(u_t,v-u_d*3.231).rgb)*.0703; o=vec4(s,1.); }
  else { vec3 c=texture(u_t,v).rgb; vec3 b=texture(u_b,v).rgb; c=min(c+b*1.25,vec3(1.));
    float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,1.14); c=c*c*(3.-2.*c)*.32+c*.68;
    vec2 q=v-.5; c*=1.-dot(q,q)*.42; o=vec4(c,1.); }
}`;
const STRIDE = 13;       // 1体ぶんの数値: pos3 yaw scl3 rgba flash phase

function program(gl, vs, fs) {
  const p = gl.createProgram();
  for (const [t, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(t);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  const u = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0;
  for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); }
  return { p, u };
}

export const mat = {
  mul(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++)
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    return o;
  },
  persp(tanY, asp, n, f) {
    const o = new Float32Array(16);
    o[0] = 1 / (tanY * asp); o[5] = 1 / tanY; o[10] = (f + n) / (n - f); o[11] = -1; o[14] = 2 * f * n / (n - f);
    return o;
  },
  look(e, t) {
    let zx = e[0] - t[0], zy = e[1] - t[1], zz = e[2] - t[2];
    let l = Math.hypot(zx, zy, zz); zx /= l; zy /= l; zz /= l;
    let xx = zz, xz = -zx; l = Math.hypot(xx, xz) || 1; xx /= l; xz /= l;
    const yx = zy * xz, yy = zz * xx - zx * xz, yz = -zy * xx;
    return new Float32Array([xx, yx, zx, 0, 0, yy, zy, 0, xz, yz, zz, 0,
      -(xx * e[0] + xz * e[2]), -(yx * e[0] + yy * e[1] + yz * e[2]), -(zx * e[0] + zy * e[1] + zz * e[2]), 1]);
  },
};

export class Renderer {
  constructor(canvas, meshes, lite = {}) {
    this.lite = lite; this.high = true;
    this.canvas = canvas;
    this.src = meshes;
    const gl = this.gl = canvas.getContext('webgl2', { antialias: true, stencil: true, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('webgl2');
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
    canvas.addEventListener('webglcontextrestored', () => { this.lost = false; this.init(); });
    this.init();
  }
  init() {
    const gl = this.gl;
    this.main = program(gl, VS, FS);
    this.ground = program(gl, GVS, GFS);
    this.sky = program(gl, QVS, SFS);
    this.post = program(gl, QVS, PFS);
    this.qvao = gl.createVertexArray();
    this.fbo = null;
    this.batches = {};
    const attach = (verts, ib) => {
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
      let off = 0;
      [3, 3, 4, 2].forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 48, off); off += n * 4; });
      gl.bindBuffer(gl.ARRAY_BUFFER, ib);
      off = 0;
      [4, 3, 4, 2].forEach((n, i) => {
        gl.enableVertexAttribArray(4 + i); gl.vertexAttribPointer(4 + i, n, gl.FLOAT, false, STRIDE * 4, off);
        gl.vertexAttribDivisor(4 + i, 1); off += n * 4;
      });
      return { vao, count: verts.length / 12 };
    };
    for (const name in this.src) {
      const ib = gl.createBuffer(), hi = attach(this.src[name], ib);
      this.batches[name] = { ...hi, lo: this.lite[name] ? attach(this.lite[name], ib) : hi, ib, n: 0, cap: 0, data: new Float32Array(STRIDE * 16) };
    }
    this.gvao = gl.createVertexArray();
    gl.bindVertexArray(this.gvao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    const g = [], X = [-90, -12, 0, 12, 90], Z = [30, 10, -10, -40, -160];
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      const a = [X[i], 0, Z[j]], b = [X[i + 1], 0, Z[j]], c = [X[i + 1], 0, Z[j + 1]], d = [X[i], 0, Z[j + 1]];
      g.push(...a, ...b, ...c, ...a, ...c, ...d);
    }
    this.gcount = g.length / 3;
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(g), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
  }

  begin() { for (const k in this.batches) this.batches[k].n = 0; }
  add(name, x, y, z, yaw, sx, sy, sz, r, g, b, a = 1, flash = 0, phase = 0) {
    const B = this.batches[name];
    let o = B.n * STRIDE;
    if (o + STRIDE > B.data.length) { const d = new Float32Array(B.data.length * 2); d.set(B.data); B.data = d; }
    const d = B.data;
    d[o++] = x; d[o++] = y; d[o++] = z; d[o++] = yaw; d[o++] = sx; d[o++] = sy; d[o++] = sz;
    d[o++] = r; d[o++] = g; d[o++] = b; d[o++] = a; d[o++] = flash; d[o] = phase;
    B.n++;
  }

  draw(names, low = !this.high) {
    const gl = this.gl;
    for (const k of names) {
      const B = this.batches[k];
      if (!B.n) continue;
      const m = low || B.n > 130 ? B.lo : B;      // 大群は簡易モデルで軽くする
      gl.bindVertexArray(m.vao);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, m.count, B.n);
    }
  }
  upload() {
    const gl = this.gl;
    for (const k in this.batches) {
      const B = this.batches[k];
      if (!B.n) continue;
      gl.bindBuffer(gl.ARRAY_BUFFER, B.ib);
      if (B.cap < B.data.length) { gl.bufferData(gl.ARRAY_BUFFER, B.data.byteLength, gl.DYNAMIC_DRAW); B.cap = B.data.length; }
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, B.data, 0, B.n * STRIDE);
    }
  }

  /** cam: {vp, eye}, th: 見た目テーマ, sets: {solid, glass, glow} */
  render(cam, th, sets, dist, time, half) {
    const gl = this.gl;
    if (this.lost) return;
    this.upload();
    const post = this.high && this.targets();
    gl.bindFramebuffer(gl.FRAMEBUFFER, post ? this.fbo.ms : null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(...th.fog, 0);
    gl.stencilMask(0xff);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);

    const K = this.sky, m = cam.vp;
    gl.useProgram(K.p); gl.depthMask(false); gl.bindVertexArray(this.qvao);
    gl.uniform3fv(K.u.u_fog, th.fog); gl.uniform3fv(K.u.u_sky, th.sky); gl.uniform3fv(K.u.u_hill, th.hill); gl.uniform3fv(K.u.u_sun, th.sun);
    const hz = cam.eye[2] - 72;      // 霧で地面が消える距離に稜線を置く
    gl.uniform1f(K.u.u_hor, ((m[9] * hz + m[13]) / (m[11] * hz + m[15])) * .5 + .5); gl.uniform1f(K.u.u_time, time);
    gl.uniform1f(K.u.u_asp, this.canvas.width / this.canvas.height); gl.uniform1f(K.u.u_x, cam.eye[0]); gl.uniform1f(K.u.u_kind, th.kind);
    gl.drawArrays(gl.TRIANGLES, 0, 3); gl.depthMask(true);

    const G = this.ground;
    gl.useProgram(G.p);
    gl.uniformMatrix4fv(G.u.u_vp, false, cam.vp);
    gl.uniform3fv(G.u.u_eye, cam.eye); gl.uniform3fv(G.u.u_fog, th.fog); gl.uniform2f(G.u.u_fogR, ...(th.fogR || [34, 78]));
    gl.uniform1f(G.u.u_dist, dist % 3000); gl.uniform1f(G.u.u_time, time); gl.uniform1f(G.u.u_half, half); gl.uniform1f(G.u.u_kind, th.kind);
    gl.uniform3fv(G.u.u_sun, th.sun); gl.uniform3fv(G.u.u_g1, th.g1); gl.uniform3fv(G.u.u_g2, th.g2); gl.uniform3fv(G.u.u_road, th.road); gl.uniform3fv(G.u.u_curb, th.curb);
    gl.bindVertexArray(this.gvao);
    gl.drawArrays(gl.TRIANGLES, 0, this.gcount);

    const M = this.main;
    gl.useProgram(M.p);
    this.common(cam, th);
    // 影(ステンシルで重なりを1回分に)
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.STENCIL_TEST); gl.stencilFunc(gl.EQUAL, 0, 0xff); gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR);
    gl.depthMask(false); gl.colorMask(true, true, true, false);
    gl.uniform1f(M.u.u_shadow, 1); gl.uniform1f(M.u.u_mode, 1);
    this.shadowPass(sets.solid);
    gl.disable(gl.STENCIL_TEST);
    gl.depthMask(true); gl.disable(gl.BLEND); gl.colorMask(true, true, true, true);
    // 本体
    gl.uniform1f(M.u.u_shadow, 0); gl.uniform1f(M.u.u_mode, 0);
    this.draw(sets.solid);
    // 半透明 → 発光
    gl.enable(gl.BLEND); gl.depthMask(false);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform1f(M.u.u_mode, 1);
    this.draw(sets.glass);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.draw(sets.lit);
    gl.blendFunc(gl.ONE, gl.ONE); gl.uniform1f(M.u.u_mode, 2);
    this.draw(sets.glow);
    gl.depthMask(true); gl.disable(gl.BLEND);
    if (post) this.finish();
    gl.bindVertexArray(null);
  }

  /** 発光合成用の描画先。作れない端末では false(直接描画) */
  targets() {
    const gl = this.gl, w = this.canvas.width, h = this.canvas.height;
    if (this.fbo && this.fbo.w === w && this.fbo.h === h) return this.fbo.ok;
    const old = this.fbo;
    if (old) { old.tex.forEach((t) => gl.deleteTexture(t)); old.fb.forEach((f) => gl.deleteFramebuffer(f)); old.rb.forEach((r) => gl.deleteRenderbuffer(r)); }
    const F = this.fbo = { w, h, tex: [], fb: [], rb: [], bw: Math.max(1, w >> 2), bh: Math.max(1, h >> 2) };
    const n = Math.min(w * h > 1.9e6 ? 2 : 4, gl.getParameter(gl.MAX_SAMPLES));     // 高精細な時は2回で十分
    const rb = (fmt, at) => { const r = gl.createRenderbuffer(); F.rb.push(r); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, fmt, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, r); };
    F.ms = gl.createFramebuffer(); F.fb.push(F.ms); gl.bindFramebuffer(gl.FRAMEBUFFER, F.ms);
    rb(gl.RGBA8, gl.COLOR_ATTACHMENT0); rb(gl.DEPTH24_STENCIL8, gl.DEPTH_STENCIL_ATTACHMENT);
    F.ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    const tex = (a, b) => {
      const t = gl.createTexture(), f = gl.createFramebuffer(); F.tex.push(t); F.fb.push(f);
      gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, a, b, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      return { t, f };
    };
    F.full = tex(w, h); F.a = tex(F.bw, F.bh); F.b = tex(F.bw, F.bh);
    return F.ok;
  }
  finish() {
    const gl = this.gl, F = this.fbo, P = this.post;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, F.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, F.full.f);
    gl.blitFramebuffer(0, 0, F.w, F.h, 0, 0, F.w, F.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.disable(gl.DEPTH_TEST);
    gl.useProgram(P.p); gl.bindVertexArray(this.qvao);
    gl.uniform1i(P.u.u_t, 0); gl.uniform1i(P.u.u_b, 1);
    const pass = (dst, src, m, dx, dy) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, dst); gl.viewport(0, 0, dst ? F.bw : F.w, dst ? F.bh : F.h);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src);
      gl.uniform1f(P.u.u_m, m); gl.uniform2f(P.u.u_d, dx, dy); gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null);
    pass(F.a.f, F.full.t, 0, 1 / F.w, 1 / F.h);
    for (const k of [1, 2.2]) { pass(F.b.f, F.a.t, 1, k / F.bw, 0); pass(F.a.f, F.b.t, 1, 0, k / F.bh); }
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, F.a.t);
    pass(null, F.full.t, 2, 0, 0);
    gl.enable(gl.DEPTH_TEST);
  }
  common(cam, th) {
    const gl = this.gl, u = this.main.u;
    gl.uniformMatrix4fv(u.u_vp, false, cam.vp);
    gl.uniform3fv(u.u_eye, cam.eye); gl.uniform3fv(u.u_fog, th.fog); gl.uniform2f(u.u_fogR, ...(th.fogR || [34, 78]));
    gl.uniform3fv(u.u_sun, th.sun); gl.uniform3fv(u.u_amb, th.amb); gl.uniform3fv(u.u_sky, th.sky); gl.uniform1f(u.u_icon, 0);
  }
  shadowPass(names) {
    // 影は黒一色。色属性を定数に差し替えて描く
    const gl = this.gl;
    for (const k of names) {
      const B = this.batches[k];
      if (!B.n) continue;
      gl.bindVertexArray(B.lo.vao);
      gl.disableVertexAttribArray(2); gl.vertexAttrib4f(2, 0, 0, 0, 0);
      gl.disableVertexAttribArray(6); gl.vertexAttrib4f(6, 0, 0, 0, 0.3);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, B.lo.count, B.n);
      gl.enableVertexAttribArray(2); gl.enableVertexAttribArray(6);
    }
  }

  /** モデル1体を透過PNGの画像にする(基地のアイコン用) */
  icon(name, color, size, opt = {}) {
    const gl = this.gl;
    const fb = gl.createFramebuffer(), S = size * 2;
    const tex = gl.createTexture(), rb = gl.createRenderbuffer();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, S, S, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, S, S);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
    this.begin();
    this.add(name, 0, 0, 0, opt.yaw ?? 2.5, 1, 1, 1, ...color, opt.metal ? 2 : 1, 0, opt.phase ?? 0);
    for (const e of opt.extra || []) this.add(...e);
    this.upload();
    const d = opt.dist ?? 4, cy = opt.cy ?? 0.5, eye = [0, cy + d * 0.5, d];
    const vp = mat.mul(mat.persp(0.2, 1, 0.1, 50), mat.look(eye, [0, cy, 0]));
    gl.viewport(0, 0, S, S); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.depthMask(true);
    gl.useProgram(this.main.p);
    this.common({ vp, eye }, { fog: [1, 1, 1], sky: [.45, .66, .95], sun: [0.82, 0.78, 0.7], amb: [0.5, 0.53, 0.6] });
    gl.uniform1f(this.main.u.u_icon, 1);
    gl.uniform1f(this.main.u.u_shadow, 0); gl.uniform1f(this.main.u.u_mode, 0);
    this.draw(Object.keys(this.batches), false);
    const px = new Uint8Array(S * S * 4);
    gl.readPixels(0, 0, S, S, gl.RGBA, gl.UNSIGNED_BYTE, px);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(fb); gl.deleteTexture(tex); gl.deleteRenderbuffer(rb);
    gl.bindVertexArray(null);
    const big = document.createElement('canvas'); big.width = big.height = S;
    const img = new ImageData(S, S);
    for (let y = 0; y < S; y++) img.data.set(px.subarray((S - 1 - y) * S * 4, (S - y) * S * 4), y * S * 4);
    big.getContext('2d').putImageData(img, 0, 0);
    const out = document.createElement('canvas'); out.width = out.height = size;
    const c = out.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(big, 0, 0, size, size);
    return out.toDataURL();
  }
}
