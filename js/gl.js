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
out vec3 v_n; out vec4 v_c; out float v_fl; out float v_d; out vec3 v_w;
void main(){
  vec3 p=a_pos, n=a_nrm;
  if(a_limb.x!=0.0){                       // 手足を付け根(a_limb.y)で振る
    float a=sin(i_fx.y)*a_limb.x, c=cos(a), s=sin(a); float y=p.y-a_limb.y;
    p.yz=vec2(y*c-p.z*s+a_limb.y, y*s+p.z*c); n.yz=vec2(n.y*c-n.z*s,n.y*s+n.z*c);
  }
  p*=i_scl; n/=i_scl;
  float c=cos(i_pos.w), s=sin(i_pos.w);
  p.xz=vec2(p.x*c+p.z*s,-p.x*s+p.z*c); n.xz=vec2(n.x*c+n.z*s,-n.x*s+n.z*c);
  p+=i_pos.xyz;
  if(u_shadow>0.5){ p.xz+=max(p.y,0.0)*vec2(0.5,0.28); p.y=0.015; }
  v_n=normalize(n); v_w=p; v_fl=i_fx.x; v_d=distance(p,u_eye);
  v_c=vec4(mix(a_col.rgb, i_col.rgb*(0.55+0.45*a_col.r), a_col.a), i_col.a);
  gl_Position=u_vp*vec4(p,1.0);
}`;
const FS = `#version 300 es
precision highp float;
in vec3 v_n; in vec4 v_c; in float v_fl; in float v_d; in vec3 v_w;
uniform float u_mode; uniform vec3 u_fog; uniform vec2 u_fogR; uniform vec3 u_sun; uniform vec3 u_amb; uniform vec3 u_eye;
out vec4 o;
void main(){
  if(u_mode<0.5){
    vec3 n=normalize(v_n); vec3 L=normalize(vec3(-0.5,0.95,0.42));
    float d=max(dot(n,L),0.0); vec3 V=normalize(u_eye-v_w);
    float rim=pow(1.0-max(dot(n,V),0.0),3.0)*0.28;
    float sp=pow(max(dot(n,normalize(L+V)),0.0),30.0)*0.22;
    vec3 c=v_c.rgb*(u_amb*(0.75+0.25*n.y)+u_sun*d)+rim*u_sun*0.6+sp;
    c=mix(c,vec3(1.0),clamp(v_fl,0.0,1.0)*0.62);
    float f=smoothstep(u_fogR.x,u_fogR.y,v_d);
    o=vec4(mix(c,u_fog,f),1.0);
  } else if(u_mode<1.5){ o=v_c; }          // 影・半透明・発光
  else { o=vec4(v_c.rgb*v_c.a,v_c.a*0.0); }
}`;
const GVS = `#version 300 es
precision highp float; layout(location=0) in vec3 a_pos; uniform mat4 u_vp; uniform vec3 u_eye; out vec3 v_w; out float v_d;
void main(){ v_w=a_pos; v_d=distance(a_pos,u_eye); gl_Position=u_vp*vec4(a_pos,1.0); }`;
// 地面: 道路・縁石・地形をすべて計算で描く
const GFS = `#version 300 es
precision highp float; in vec3 v_w; in float v_d;
uniform vec3 u_fog; uniform vec2 u_fogR; uniform float u_dist; uniform float u_time; uniform float u_half; uniform float u_kind;
uniform vec3 u_g1; uniform vec3 u_g2; uniform vec3 u_road; uniform vec3 u_curb; out vec4 o;
float h(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
float ns(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
void main(){
  vec2 q=vec2(v_w.x, v_w.z-u_dist); float ax=abs(v_w.x); vec3 c;
  float soft=smoothstep(60.0,20.0,v_d);
  if(ax<u_half){
    c=u_road*(0.93+0.1*ns(q*3.0)*soft+0.05*ns(q*.5));
    float e=0.02+v_d*0.0012;
    float dash=step(0.45,fract(q.y/5.0));
    float l=max(smoothstep(e,0.0,abs(ax-u_half/3.0)-0.05)*dash, smoothstep(e,0.0,abs(ax-u_half+0.28)-0.06));
    c=mix(c,vec3(0.95),l*0.62);
    float seam=smoothstep(0.06,0.0,abs(fract(q.y/10.0)-0.5)*10.0-0.02)*soft; c*=1.0-0.16*seam;
  } else if(ax<u_half+0.55){
    float st=step(0.5,fract(q.y/2.4)); c=mix(u_curb,vec3(0.96),st);
    c*=0.82+0.25*smoothstep(u_half,u_half+0.3,ax);
  } else {
    float n=ns(q*.22)*.6+ns(q*.9)*.4;
    if(u_kind>1.5){ float cr=abs(ns(q*.45)-.5)*2.0; c=mix(u_g2,u_g1,smoothstep(0.05,0.22,cr)); c+=u_g2*0.12*sin(u_time*1.5+n*8.0); }
    else if(u_kind>0.5){ vec2 w=q+vec2(u_time*.5,u_time*.9); n=ns(w*.5)*.55+ns(w*1.7-u_time*.4)*.45; c=mix(u_g1,u_g2,n); c+=smoothstep(.68,.8,n)*.35*soft;
      c+=smoothstep(1.2,0.0,ax-u_half-.55)*.18; }
    else c=mix(u_g1,u_g2,n);
    c*=0.86+0.14*smoothstep(0.55,2.2,ax-u_half);
  }
  o=vec4(mix(c,u_fog,smoothstep(u_fogR.x,u_fogR.y,v_d)),1.0);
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
  constructor(canvas, meshes) {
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
    this.batches = {};
    for (const name in this.src) {
      const verts = this.src[name];
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
      let off = 0;
      [3, 3, 4, 2].forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 48, off); off += n * 4; });
      const ib = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, ib);
      off = 0;
      [4, 3, 4, 2].forEach((n, i) => {
        gl.enableVertexAttribArray(4 + i); gl.vertexAttribPointer(4 + i, n, gl.FLOAT, false, STRIDE * 4, off);
        gl.vertexAttribDivisor(4 + i, 1); off += n * 4;
      });
      this.batches[name] = { vao, ib, count: verts.length / 12, n: 0, cap: 0, data: new Float32Array(STRIDE * 16) };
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

  draw(names) {
    const gl = this.gl;
    for (const k of names) {
      const B = this.batches[k];
      if (!B.n) continue;
      gl.bindVertexArray(B.vao);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, B.count, B.n);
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
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(...th.fog, 1);
    gl.stencilMask(0xff);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);

    const G = this.ground;
    gl.useProgram(G.p);
    gl.uniformMatrix4fv(G.u.u_vp, false, cam.vp);
    gl.uniform3fv(G.u.u_eye, cam.eye); gl.uniform3fv(G.u.u_fog, th.fog); gl.uniform2f(G.u.u_fogR, 34, 78);
    gl.uniform1f(G.u.u_dist, dist % 3000); gl.uniform1f(G.u.u_time, time); gl.uniform1f(G.u.u_half, half); gl.uniform1f(G.u.u_kind, th.kind);
    gl.uniform3fv(G.u.u_g1, th.g1); gl.uniform3fv(G.u.u_g2, th.g2); gl.uniform3fv(G.u.u_road, th.road); gl.uniform3fv(G.u.u_curb, th.curb);
    gl.bindVertexArray(this.gvao);
    gl.drawArrays(gl.TRIANGLES, 0, this.gcount);

    const M = this.main;
    gl.useProgram(M.p);
    this.common(cam, th);
    // 影(ステンシルで重なりを1回分に)
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.STENCIL_TEST); gl.stencilFunc(gl.EQUAL, 0, 0xff); gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR);
    gl.depthMask(false);
    gl.uniform1f(M.u.u_shadow, 1); gl.uniform1f(M.u.u_mode, 1);
    this.shadowPass(sets.solid);
    gl.disable(gl.STENCIL_TEST);
    gl.depthMask(true); gl.disable(gl.BLEND);
    // 本体
    gl.uniform1f(M.u.u_shadow, 0); gl.uniform1f(M.u.u_mode, 0);
    this.draw(sets.solid);
    // 半透明 → 発光
    gl.enable(gl.BLEND); gl.depthMask(false);
    gl.uniform1f(M.u.u_mode, 1);
    this.draw(sets.glass);
    gl.blendFunc(gl.ONE, gl.ONE); gl.uniform1f(M.u.u_mode, 2);
    this.draw(sets.glow);
    gl.depthMask(true); gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
  }
  common(cam, th) {
    const gl = this.gl, u = this.main.u;
    gl.uniformMatrix4fv(u.u_vp, false, cam.vp);
    gl.uniform3fv(u.u_eye, cam.eye); gl.uniform3fv(u.u_fog, th.fog); gl.uniform2f(u.u_fogR, 34, 78);
    gl.uniform3fv(u.u_sun, th.sun); gl.uniform3fv(u.u_amb, th.amb);
  }
  shadowPass(names) {
    // 影は黒一色。色属性を定数に差し替えて描く
    const gl = this.gl;
    for (const k of names) {
      const B = this.batches[k];
      if (!B.n) continue;
      gl.bindVertexArray(B.vao);
      gl.disableVertexAttribArray(2); gl.vertexAttrib4f(2, 0, 0, 0, 0);
      gl.disableVertexAttribArray(6); gl.vertexAttrib4f(6, 0, 0, 0, 0.3);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, B.count, B.n);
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
    this.add(name, 0, 0, 0, opt.yaw ?? 2.5, 1, 1, 1, ...color, 1, 0, opt.phase ?? 0);
    for (const e of opt.extra || []) this.add(...e);
    this.upload();
    const d = opt.dist ?? 4, cy = opt.cy ?? 0.5, eye = [0, cy + d * 0.5, d];
    const vp = mat.mul(mat.persp(0.2, 1, 0.1, 50), mat.look(eye, [0, cy, 0]));
    gl.viewport(0, 0, S, S); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.depthMask(true);
    gl.useProgram(this.main.p);
    this.common({ vp, eye }, { fog: [1, 1, 1], sun: [0.75, 0.72, 0.66], amb: [0.52, 0.55, 0.62] });
    gl.uniform1f(this.main.u.u_shadow, 0); gl.uniform1f(this.main.u.u_mode, 0);
    this.draw(Object.keys(this.batches));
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
