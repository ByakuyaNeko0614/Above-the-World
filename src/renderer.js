// WebGL 2 渲染器：支援多解析度與三通道原創材質圖集（Albedo/Emissive/Material）、CTM 連紋、自然旋轉、水面波光與深層洞穴霧效。
import { SIZE, HEIGHT } from './constants.js';
import { ATLAS_COLS, ATLAS_ROWS } from './mesh.js';
import { buildAtlases } from './textures.js';

export const SKY = [.72, .83, .86];

export function highlight(h) {
  const a = -.003, b = 1.003,
    p = [a, a, a, b, a, a, b, b, a, a, b, a, a, a, b, b, a, b, b, b, b, a, b, b],
    edges = [0, 1, 1, 2, 2, 3, 3, 0, 4, 5, 5, 6, 6, 7, 7, 4, 0, 4, 1, 5, 2, 6, 3, 7];
  return new Float32Array(edges.flatMap(i => [p[3 * i] + h.x, p[3 * i + 1] + h.y, p[3 * i + 2] + h.z]));
}

export function skyState(time) {
  const t = ((time % 1) + 1) % 1;
  const stops = [
    [0.00, [0.88, 0.56, 0.42], 0.55],
    [0.12, [0.72, 0.83, 0.86], 0.92],
    [0.25, [0.72, 0.83, 0.86], 1.00],
    [0.40, [0.72, 0.83, 0.86], 0.92],
    [0.50, [0.84, 0.46, 0.38], 0.55],
    [0.62, [0.08, 0.12, 0.22], 0.28],
    [0.75, [0.06, 0.10, 0.18], 0.25],
    [0.88, [0.08, 0.12, 0.22], 0.28],
    [1.00, [0.88, 0.56, 0.42], 0.55],
  ];
  for (let i = 0; i < stops.length - 1; i++) {
    const [t0, c0, l0] = stops[i], [t1, c1, l1] = stops[i + 1];
    if (t >= t0 && t <= t1) {
      const k = (t - t0) / (t1 - t0);
      return {
        sky: [c0[0] + (c1[0] - c0[0]) * k, c0[1] + (c1[1] - c0[1]) * k, c0[2] + (c1[2] - c0[2]) * k],
        daylight: l0 + (l1 - l0) * k,
      };
    }
  }
  return { sky: SKY, daylight: 1 };
}

function matrix(eye, d, aspect, far, fov = 70) {
  const z = [-d.x, -d.y, -d.z], l = Math.hypot(z[0], z[2]) || 1,
    x = [z[2] / l, 0, -z[0] / l],
    y = [z[1] * x[2], z[2] * x[0] - z[0] * x[2], -z[1] * x[0]],
    dot = (a) => a[0] * eye.x + a[1] * eye.y + a[2] * eye.z;
  const v = [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x), -dot(y), -dot(z), 1],
    f = 1 / Math.tan(fov * Math.PI / 360), near = .07,
    p = [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0],
    o = new Float32Array(16);
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++)
      for (let k = 0; k < 4; k++)
        o[c * 4 + r] += p[k * 4 + r] * v[c * 4 + k];
  return o;
}

function billboardQuad(eye, dir, dist, size) {
  const cx = eye.x + dir.x * dist, cy = eye.y + dir.y * dist, cz = eye.z + dir.z * dist;
  const rl = Math.hypot(dir.z, dir.x) || 1;
  const rx = -dir.z / rl, rz = dir.x / rl;
  const ux = -dir.y * rz, uy = dir.z * rx - dir.x * rz, uz = dir.y * rx;
  const ul = Math.hypot(ux, uy, uz) || 1;
  const sx = rx * size, sz = rz * size;
  const vx = (ux / ul) * size, vy = (uy / ul) * size, vz = (uz / ul) * size;
  return new Float32Array([
    cx - sx - vx, cy - vy, cz - sz - vz,
    cx + sx - vx, cy - vy, cz + sz - vz,
    cx + sx + vx, cy + vy, cz + sz + vz,
    cx - sx - vx, cy - vy, cz - sz - vz,
    cx + sx + vx, cy + vy, cz + sz + vz,
    cx - sx + vx, cy + vy, cz - sz + vz,
  ]);
}

function cloudTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const ctx = c.getContext('2d');
  const val = (gx, gy) => {
    let h = Math.imul(gx & 7, 374761393) ^ Math.imul(gy & 7, 668265263) ^ 4242;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const sm = (u) => u * u * (3 - 2 * u);
  for (let y = 0; y < 32; y++) {
    for (let x = 0; x < 32; x++) {
      const gx = x / 4, gy = y / 4;
      const ix = Math.floor(gx), iy = Math.floor(gy);
      const u = sm(gx - ix), v = sm(gy - iy);
      const n = (val(ix, iy) * (1 - u) + val(ix + 1, iy) * u) * (1 - v)
              + (val(ix, iy + 1) * (1 - u) + val(ix + 1, iy + 1) * u) * v;
      if (n > 0.56) {
        const a = Math.min(0.82, (n - 0.56) * 2.4);
        ctx.fillStyle = `rgba(255,255,255,${a.toFixed(2)})`;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  return c;
}

function cloudQuad(cx, cz, y, half, uOff, vOff) {
  return new Float32Array([
    cx - half, y, cz - half, uOff,     vOff,
    cx + half, y, cz - half, uOff + 2, vOff,
    cx + half, y, cz + half, uOff + 2, vOff + 2,
    cx - half, y, cz - half, uOff,     vOff,
    cx + half, y, cz + half, uOff + 2, vOff + 2,
    cx - half, y, cz + half, uOff,     vOff + 2,
  ]);
}

function starGeometry(count = 64) {
  const data = [];
  let s = 0x517cc1b7;
  const rnd = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = 0; i < count; i++) {
    const phi = rnd() * Math.PI * 2;
    const dy = 0.06 + rnd() * 0.92;
    const h = Math.sqrt(Math.max(0, 1 - dy * dy));
    const dx = Math.cos(phi) * h, dz = Math.sin(phi) * h;
    const rx = -Math.sin(phi), rz = Math.cos(phi);
    const ux = -dy * rz, uy = h, uz = dy * rx;
    const sz = 0.0026 + rnd() * 0.0022;
    const b = 0.68 + rnd() * 0.32;
    const tint = rnd();
    const cr = tint < 0.2 ? b * 0.85 : b;
    const cg = tint < 0.2 ? b * 0.92 : tint > 0.8 ? b * 0.93 : b;
    const cb = tint > 0.8 ? b * 0.80 : b;
    const pushV = (sx, su) => {
      data.push(
        dx + rx * sx + ux * su, dy + uy * su, dz + rz * sx + uz * su,
        cr, cg, cb,
      );
    };
    pushV(-sz, -sz); pushV(sz, -sz); pushV(sz, sz);
    pushV(-sz, -sz); pushV(sz, sz);  pushV(-sz, sz);
  }
  return new Float32Array(data);
}

function computeFog(r, fogMode, underwater) {
  if (underwater === true) return [2, 24];
  if (fogMode === 'off') return [9999, 10000];
  if (fogMode === 'normal') return [Math.max(16, r * 16 * 0.65), r * 16 + 8];
  return [Math.max(24, r * 16 * 0.88), r * 16 + 22];
}

function uploadBucket(g, m, ox, oz) {
  if (!m || !m.indices.length) return { vao: null, buffers: [], count: 0, bounds: null, bytes: 0, indexType: g.UNSIGNED_SHORT };
  const vao = g.createVertexArray(), buffers = [];
  g.bindVertexArray(vao);
  const spec = [
    [0, m.positions, 3, g.SHORT, false],
    [1, m.uv, 2, g.UNSIGNED_BYTE, false],
    [2, m.colors, 3, g.UNSIGNED_BYTE, true],
  ];
  for (const [loc, arr, n, type, norm] of spec) {
    const b = g.createBuffer();
    buffers.push(b);
    g.bindBuffer(g.ARRAY_BUFFER, b);
    g.bufferData(g.ARRAY_BUFFER, arr, g.STATIC_DRAW);
    g.enableVertexAttribArray(loc);
    g.vertexAttribPointer(loc, n, type, norm, 0, 0);
  }
  const b = g.createBuffer();
  buffers.push(b);
  g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, b);
  g.bufferData(g.ELEMENT_ARRAY_BUFFER, m.indices, g.STATIC_DRAW);
  g.bindVertexArray(null);

  const bounds = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (let i = 0; i < m.positions.length; i += 3) {
    const vx = m.positions[i] * 0.1 + ox, vy = m.positions[i + 1] * 0.1, vz = m.positions[i + 2] * 0.1 + oz;
    if (vx < bounds[0]) bounds[0] = vx;
    if (vy < bounds[1]) bounds[1] = vy;
    if (vz < bounds[2]) bounds[2] = vz;
    if (vx > bounds[3]) bounds[3] = vx;
    if (vy > bounds[4]) bounds[4] = vy;
    if (vz > bounds[5]) bounds[5] = vz;
  }
  return {
    vao,
    buffers,
    count: m.indices.length,
    indexType: m.indices instanceof Uint16Array ? g.UNSIGNED_SHORT : g.UNSIGNED_INT,
    bounds,
    bytes: m.positions.byteLength + m.uv.byteLength + m.colors.byteLength + m.indices.byteLength,
  };
}

function freeBucket(g, b) {
  if (!b) return;
  for (const buf of b.buffers) g.deleteBuffer(buf);
  if (b.vao) g.deleteVertexArray(b.vao);
}

export class Renderer {
  canvas;
  name = 'WebGL 2 · 離線';
  g;
  program;
  tex;
  emissiveTex;
  materialTex;
  cloudTex;
  tileSize = 32;
  chunks = new Map();
  line;
  lineBuffer;
  cloudVao;
  cloudBuffer;
  starVao;
  starBuffer;
  starVertCount = 0;
  extraVao;
  extraPosBuf;
  extraColBuf;
  loc;

  constructor(canvas) {
    this.canvas = canvas;
    const g = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'low-power' });
    if (!g) throw Error('此裝置無法建立 WebGL 2。請開啟瀏覽器硬體加速。');
    this.g = g;
    this.init();
  }

  init() {
    const g = this.g;
    const compile = (type, s) => {
      const sh = g.createShader(type);
      g.shaderSource(sh, s);
      g.compileShader(sh);
      if (!g.getShaderParameter(sh, g.COMPILE_STATUS)) throw Error(g.getShaderInfoLog(sh) || 'shader');
      return sh;
    };
    const vs = compile(g.VERTEX_SHADER, `#version 300 es
 layout(location=0) in vec3 p; layout(location=1) in vec2 uv; layout(location=2) in vec3 color;
 uniform mat4 vp; uniform vec3 eye; uniform vec3 uOrigin; uniform float uPosScale; uniform int uPackUV; uniform float uTileSize;
 out vec2 vUV; out vec2 vLocalUV; out vec3 vColor; out float dist; out vec3 vWorldPos; flat out float vTile; flat out float vCtm;
 void main(){
   vec3 wp=p*uPosScale+uOrigin;
   vWorldPos=wp;
   gl_Position=vp*vec4(wp,1.);
   if(uPackUV==1){
     float col=mod(uv.x,${ATLAS_COLS}.0);
     float row=floor(uv.x/${ATLAS_COLS}.0);
     float u=mod(uv.y,2.0);
     float vv=mod(floor(uv.y/2.0),2.0);
     float rot=mod(floor(uv.y/4.0),4.0);
     float hi4=floor(uv.y/16.0);
     float ru=rot<0.5?u:(rot<1.5?1.0-vv:(rot<2.5?1.0-u:vv));
     float rvv=rot<0.5?vv:(rot<1.5?u:(rot<2.5?1.0-vv:1.0-u));
     float aw=uTileSize*${ATLAS_COLS}.0;
     float ah=uTileSize*${ATLAS_ROWS}.0;
     vUV=vec2((col*uTileSize+0.5+ru*(uTileSize-1.0))/aw,(row*uTileSize+0.5+(1.0-rvv)*(uTileSize-1.0))/ah);
     vLocalUV=vec2(u,1.0-vv);
     vTile=uv.x;
     vCtm=hi4;
   }else{
     vUV=uv;
     vLocalUV=vec2(0.5);
     vTile=-1.0;
     vCtm=0.0;
   }
   vColor=color;
   dist=length(wp-eye);
 }`),
      fs = compile(g.FRAGMENT_SHADER, `#version 300 es
 precision mediump float;
 in vec2 vUV; in vec2 vLocalUV; in vec3 vColor; in float dist; in highp vec3 vWorldPos; flat in float vTile; flat in float vCtm;
 uniform sampler2D tex; uniform sampler2D uEmissiveTex; uniform vec2 fog; uniform int mode; uniform float daylight; uniform vec3 sky; uniform vec3 flatColor; uniform highp float uTime; uniform float uTileSize;
 out vec4 outColor;
 void main(){
   if(mode==2){ outColor=vec4(flatColor,1.); return; }
   if(mode==6){
     float starAlpha=clamp((0.45-daylight)*3.0,0.0,1.0);
     outColor=vec4(mix(sky,vColor,starAlpha),1.0);
     return;
   }
   if(mode==1){ outColor=vec4(mix(vec3(.12,.19,.19),sky,smoothstep(fog.x,fog.y,dist)),1.); return; }
   if(mode==5){
     vec3 c=vColor*daylight;
     outColor=vec4(mix(c,sky,smoothstep(fog.x,fog.y,dist)),1.0);
     return;
   }
   vec4 t=texture(tex,vUV);
   if(mode==4){
     vec3 c=t.rgb*(daylight*0.85+0.15);
     outColor=vec4(mix(c,sky,smoothstep(fog.x*1.5,fog.y*2.8,dist)),t.a*0.68);
     return;
   }
   if(mode==0 && t.a<.5) discard;
   if(mode==0 && abs(vTile-12.0)<0.5 && vCtm>0.5){
     float bw=1.02/uTileSize;
     float mTop=mod(vCtm,2.0);
     float mRight=mod(floor(vCtm/2.0),2.0);
     float mBot=mod(floor(vCtm/4.0),2.0);
     float mLeft=floor(vCtm/8.0);
     if((mTop>0.5 && vLocalUV.y<bw)||(mRight>0.5 && vLocalUV.x>1.0-bw)||(mBot>0.5 && vLocalUV.y>1.0-bw)||(mLeft>0.5 && vLocalUV.x<bw)) discard;
   }
   vec3 lit=vColor*daylight;
   if(mode==3){
     float shimmer=sin(vWorldPos.x*1.4+uTime*2.1)*cos(vWorldPos.z*1.3-uTime*1.7)*0.06;
     lit=clamp(lit+shimmer,0.0,1.2);
   }
   vec3 em=mode==0?texture(uEmissiveTex,vUV).rgb:vec3(0.0);
   vec3 c=min(vec3(1.0),t.rgb*lit+em*0.95);
   outColor=vec4(mix(c,sky,smoothstep(fog.x,fog.y,dist)),t.a);
 }`);
    const p = g.createProgram();
    g.attachShader(p, vs);
    g.attachShader(p, fs);
    g.linkProgram(p);
    if (!g.getProgramParameter(p, g.LINK_STATUS)) throw Error(g.getProgramInfoLog(p) || 'link');
    g.deleteShader(vs);
    g.deleteShader(fs);
    this.program = p;
    g.useProgram(p);
    this.loc = {
      matrix: g.getUniformLocation(p, 'vp'),
      eye: g.getUniformLocation(p, 'eye'),
      origin: g.getUniformLocation(p, 'uOrigin'),
      posScale: g.getUniformLocation(p, 'uPosScale'),
      packUV: g.getUniformLocation(p, 'uPackUV'),
      tileSize: g.getUniformLocation(p, 'uTileSize'),
      fog: g.getUniformLocation(p, 'fog'),
      mode: g.getUniformLocation(p, 'mode'),
      daylight: g.getUniformLocation(p, 'daylight'),
      sky: g.getUniformLocation(p, 'sky'),
      flatColor: g.getUniformLocation(p, 'flatColor'),
      time: g.getUniformLocation(p, 'uTime'),
    };
    const mkAtlasTex = () => {
      const tx = g.createTexture();
      g.bindTexture(g.TEXTURE_2D, tx);
      for (const param of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER]) g.texParameteri(g.TEXTURE_2D, param, g.NEAREST);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
      return tx;
    };
    this.tex = mkAtlasTex();
    this.emissiveTex = mkAtlasTex();
    this.materialTex = mkAtlasTex();
    this.setAtlases(buildAtlases());

    this.cloudTex = g.createTexture();
    g.bindTexture(g.TEXTURE_2D, this.cloudTex);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, cloudTexture());
    for (const param of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER]) g.texParameteri(g.TEXTURE_2D, param, g.NEAREST);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.REPEAT);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.REPEAT);

    g.activeTexture(g.TEXTURE0);
    g.bindTexture(g.TEXTURE_2D, this.tex);
    g.uniform1i(g.getUniformLocation(p, 'tex'), 0);
    g.uniform1i(g.getUniformLocation(p, 'uEmissiveTex'), 1);
    g.enable(g.DEPTH_TEST);
    g.enable(g.CULL_FACE);
    g.clearColor(...SKY, 1);
    this.line = g.createVertexArray();
    this.lineBuffer = g.createBuffer();
    g.bindVertexArray(this.line);
    g.bindBuffer(g.ARRAY_BUFFER, this.lineBuffer);
    g.enableVertexAttribArray(0);
    g.vertexAttribPointer(0, 3, g.FLOAT, false, 0, 0);

    this.cloudVao = g.createVertexArray();
    this.cloudBuffer = g.createBuffer();
    g.bindVertexArray(this.cloudVao);
    g.bindBuffer(g.ARRAY_BUFFER, this.cloudBuffer);
    g.enableVertexAttribArray(0);
    g.vertexAttribPointer(0, 3, g.FLOAT, false, 20, 0);
    g.enableVertexAttribArray(1);
    g.vertexAttribPointer(1, 2, g.FLOAT, false, 20, 12);

    const stars = starGeometry(64);
    this.starVertCount = stars.length / 6;
    this.starVao = g.createVertexArray();
    this.starBuffer = g.createBuffer();
    g.bindVertexArray(this.starVao);
    g.bindBuffer(g.ARRAY_BUFFER, this.starBuffer);
    g.bufferData(g.ARRAY_BUFFER, stars, g.STATIC_DRAW);
    g.enableVertexAttribArray(0);
    g.vertexAttribPointer(0, 3, g.FLOAT, false, 24, 0);
    g.enableVertexAttribArray(2);
    g.vertexAttribPointer(2, 3, g.FLOAT, false, 24, 12);

    this.extraVao = g.createVertexArray();
    this.extraPosBuf = g.createBuffer();
    this.extraColBuf = g.createBuffer();
    g.bindVertexArray(this.extraVao);
    g.bindBuffer(g.ARRAY_BUFFER, this.extraPosBuf);
    g.enableVertexAttribArray(0);
    g.vertexAttribPointer(0, 3, g.FLOAT, false, 0, 0);
    g.bindBuffer(g.ARRAY_BUFFER, this.extraColBuf);
    g.enableVertexAttribArray(2);
    g.vertexAttribPointer(2, 3, g.FLOAT, false, 0, 0);
    g.bindVertexArray(null);
  }

  setAtlases(atlases) {
    if (!atlases) return;
    const g = this.g;
    this.tileSize = Number(atlases.tileSize) || 32;
    if (atlases.albedo) {
      g.activeTexture(g.TEXTURE0);
      g.bindTexture(g.TEXTURE_2D, this.tex);
      g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, atlases.albedo);
    }
    if (atlases.emissive) {
      g.activeTexture(g.TEXTURE1);
      g.bindTexture(g.TEXTURE_2D, this.emissiveTex);
      g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, atlases.emissive);
    }
    if (atlases.material) {
      g.activeTexture(g.TEXTURE2);
      g.bindTexture(g.TEXTURE_2D, this.materialTex);
      g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, atlases.material);
    }
    g.activeTexture(g.TEXTURE0);
  }

  restore() {
    this.chunks.clear();
    this.init();
  }

  resize(w, h, r) {
    this.canvas.width = Math.max(1, Math.round(w * r));
    this.canvas.height = Math.max(1, Math.round(h * r));
    this.g.viewport(0, 0, this.canvas.width, this.canvas.height);
  }

  put(k, m) {
    this.remove(k);
    const [cx, cz] = k.split(',').map(Number);
    const ox = (m.cx ?? cx) * SIZE, oz = (m.cz ?? cz) * SIZE;
    const opaque = uploadBucket(this.g, m.opaque, ox, oz);
    const water = uploadBucket(this.g, m.water, ox, oz);
    this.chunks.set(k, { ox, oz, opaque, water, bytes: opaque.bytes + water.bytes });
  }

  remove(k) {
    const c = this.chunks.get(k);
    if (!c) return;
    freeBucket(this.g, c.opaque);
    freeBucket(this.g, c.water);
    this.chunks.delete(k);
  }

  draw(eye, d, h, r, fov = 70, time = 0.25, cloudSec = 0, fogMode = 'far', underwater = false, extraGeom = null) {
    const g = this.g;
    const { sky: baseSky, daylight: baseDaylight } = skyState(time);
    let sky = underwater === true ? [0.09, 0.32, 0.42] : baseSky;
    let daylight = baseDaylight;
    let fogRange = computeFog(r, fogMode, underwater);
    if (underwater !== true && eye.y < 34) {
      const caveBlend = Math.max(0, Math.min(1, (34 - eye.y) / 14));
      const caveSky = [0.04, 0.05, 0.08];
      sky = [
        sky[0] + (caveSky[0] - sky[0]) * caveBlend,
        sky[1] + (caveSky[1] - sky[1]) * caveBlend,
        sky[2] + (caveSky[2] - sky[2]) * caveBlend,
      ];
      daylight = baseDaylight + (0.28 - baseDaylight) * caveBlend;
      if (fogMode !== 'off') {
        fogRange = [
          fogRange[0] + (14 - fogRange[0]) * caveBlend,
          fogRange[1] + (54 - fogRange[1]) * caveBlend,
        ];
      }
    }
    g.clearColor(sky[0], sky[1], sky[2], 1);
    g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
    g.useProgram(this.program);
    const far = Math.max(340, r * 16 + 144);
    const vp = matrix(eye, d, this.canvas.width / this.canvas.height, far, fov);
    g.uniformMatrix4fv(this.loc.matrix, false, vp);
    const planes = [];
    for (let j = 0; j < 3; j++)
      for (const sign of [-1, 1])
        planes.push([vp[3] + sign * vp[j], vp[7] + sign * vp[4 + j], vp[11] + sign * vp[8 + j], vp[15] + sign * vp[12 + j]]);
    const period = 20 * Math.PI;
    const tWrap = Number.isFinite(cloudSec) ? ((cloudSec % period) + period) % period : 0;
    g.uniform3f(this.loc.eye, eye.x, eye.y, eye.z);
    g.uniform2f(this.loc.fog, fogRange[0], fogRange[1]);
    g.uniform1f(this.loc.daylight, daylight);
    g.uniform3f(this.loc.sky, sky[0], sky[1], sky[2]);
    g.uniform1f(this.loc.time, tWrap);
    g.uniform1f(this.loc.tileSize, this.tileSize);

    let calls = 0, triangles = 0, bytes = 0;

    // 星空、太陽與月亮 billboard
    const skyDist = Math.min(far * 0.72, 260);
    const theta = time * Math.PI * 2;
    const sl = Math.hypot(Math.cos(theta), Math.sin(theta), 0.25);
    const sunDir = { x: Math.cos(theta) / sl, y: Math.sin(theta) / sl, z: 0.25 / sl };
    const moonDir = { x: -sunDir.x, y: -sunDir.y, z: -sunDir.z };
    g.disable(g.DEPTH_TEST);
    g.disable(g.CULL_FACE);
    g.depthMask(false);
    if (!underwater && baseDaylight < 0.45 && this.starVertCount > 0) {
      g.uniform3f(this.loc.origin, eye.x, eye.y, eye.z);
      g.uniform1f(this.loc.posScale, skyDist);
      g.uniform1i(this.loc.packUV, 0);
      g.uniform1i(this.loc.mode, 6);
      g.bindVertexArray(this.starVao);
      g.drawArrays(g.TRIANGLES, 0, this.starVertCount);
      calls++;
      triangles += this.starVertCount / 3;
    }
    g.uniform3f(this.loc.origin, 0, 0, 0);
    g.uniform1f(this.loc.posScale, 1);
    g.uniform1i(this.loc.packUV, 0);
    g.uniform1i(this.loc.mode, 2);
    g.bindVertexArray(this.line);
    g.bindBuffer(g.ARRAY_BUFFER, this.lineBuffer);
    if (sunDir.y > -0.2) {
      g.uniform3f(this.loc.flatColor, 1.0, 0.95, 0.76);
      g.bufferData(g.ARRAY_BUFFER, billboardQuad(eye, sunDir, skyDist, 9 * skyDist / 180), g.DYNAMIC_DRAW);
      g.drawArrays(g.TRIANGLES, 0, 6);
      calls++;
    }
    if (moonDir.y > -0.2) {
      g.uniform3f(this.loc.flatColor, 0.84, 0.90, 0.98);
      g.bufferData(g.ARRAY_BUFFER, billboardQuad(eye, moonDir, skyDist, 7 * skyDist / 180), g.DYNAMIC_DRAW);
      g.drawArrays(g.TRIANGLES, 0, 6);
      calls++;
    }
    g.depthMask(true);
    g.enable(g.CULL_FACE);
    g.enable(g.DEPTH_TEST);

    const visible = (b) => b.count > 0 && !planes.some(p =>
      p[0] * b.bounds[p[0] >= 0 ? 3 : 0] + p[1] * b.bounds[p[1] >= 0 ? 4 : 1] + p[2] * b.bounds[p[2] >= 0 ? 5 : 2] + p[3] < 0);

    // 1. 不透明 / cutout（壓縮頂點）
    g.activeTexture(g.TEXTURE1);
    g.bindTexture(g.TEXTURE_2D, this.emissiveTex);
    g.activeTexture(g.TEXTURE0);
    g.bindTexture(g.TEXTURE_2D, this.tex);
    g.uniform1i(this.loc.mode, 0);
    g.uniform1f(this.loc.posScale, 0.1);
    g.uniform1i(this.loc.packUV, 1);
    for (const c of this.chunks.values()) {
      bytes += c.bytes;
      if (!visible(c.opaque)) continue;
      g.uniform3f(this.loc.origin, c.ox, 0, c.oz);
      g.bindVertexArray(c.opaque.vao);
      g.drawElements(g.TRIANGLES, c.opaque.count, c.opaque.indexType, 0);
      calls++;
      triangles += c.opaque.count / 3;
    }

    // 1b. 額外動態幾何（生態生物與粒子，世界座標非貼圖三角形）
    if (extraGeom && extraGeom.positions && extraGeom.colors) {
      const pos = extraGeom.positions instanceof Float32Array ? extraGeom.positions : new Float32Array(extraGeom.positions);
      const col = extraGeom.colors instanceof Float32Array ? extraGeom.colors : new Float32Array(extraGeom.colors);
      const vertCount = Math.floor(Math.min(pos.length, col.length) / 9) * 3;
      if (vertCount > 0) {
        g.uniform3f(this.loc.origin, 0, 0, 0);
        g.uniform1f(this.loc.posScale, 1);
        g.uniform1i(this.loc.packUV, 0);
        g.uniform1i(this.loc.mode, 5);
        g.bindVertexArray(this.extraVao);
        g.bindBuffer(g.ARRAY_BUFFER, this.extraPosBuf);
        g.bufferData(g.ARRAY_BUFFER, pos, g.DYNAMIC_DRAW);
        g.bindBuffer(g.ARRAY_BUFFER, this.extraColBuf);
        g.bufferData(g.ARRAY_BUFFER, col, g.DYNAMIC_DRAW);
        g.disable(g.CULL_FACE);
        g.drawArrays(g.TRIANGLES, 0, vertCount);
        g.enable(g.CULL_FACE);
        calls++;
        triangles += vertCount / 3;
      }
    }

    // 2. 高空雲層
    g.uniform3f(this.loc.origin, 0, 0, 0);
    g.uniform1f(this.loc.posScale, 1);
    g.uniform1i(this.loc.packUV, 0);
    g.uniform1i(this.loc.mode, 4);
    g.bindTexture(g.TEXTURE_2D, this.cloudTex);
    g.enable(g.BLEND);
    g.blendFunc(g.SRC_ALPHA, g.ONE_MINUS_SRC_ALPHA);
    g.depthMask(false);
    g.disable(g.CULL_FACE);
    g.bindVertexArray(this.cloudVao);
    g.bindBuffer(g.ARRAY_BUFFER, this.cloudBuffer);
    g.bufferData(g.ARRAY_BUFFER, cloudQuad(eye.x, eye.z, HEIGHT - 16, Math.max(260, r * 24), cloudSec * 0.005 + eye.x / 200, cloudSec * 0.002 + eye.z / 200), g.DYNAMIC_DRAW);
    g.drawArrays(g.TRIANGLES, 0, 6);
    calls++;
    triangles += 2;
    g.enable(g.CULL_FACE);

    // 3. 半透明水體與冰（壓縮頂點，雙面繪製以支援水下仰視水面）
    g.bindTexture(g.TEXTURE_2D, this.tex);
    g.uniform1i(this.loc.mode, 3);
    g.uniform1f(this.loc.posScale, 0.1);
    g.uniform1i(this.loc.packUV, 1);
    g.disable(g.CULL_FACE);
    for (const c of this.chunks.values()) {
      if (!visible(c.water)) continue;
      g.uniform3f(this.loc.origin, c.ox, 0, c.oz);
      g.bindVertexArray(c.water.vao);
      g.drawElements(g.TRIANGLES, c.water.count, c.water.indexType, 0);
      calls++;
      triangles += c.water.count / 3;
    }
    g.enable(g.CULL_FACE);
    g.depthMask(true);
    g.disable(g.BLEND);

    if (h) {
      g.uniform3f(this.loc.origin, 0, 0, 0);
      g.uniform1f(this.loc.posScale, 1);
      g.uniform1i(this.loc.packUV, 0);
      g.uniform1i(this.loc.mode, 1);
      g.bindVertexArray(this.line);
      g.bindBuffer(g.ARRAY_BUFFER, this.lineBuffer);
      g.bufferData(g.ARRAY_BUFFER, highlight(h), g.DYNAMIC_DRAW);
      g.drawArrays(g.LINES, 0, 24);
      calls++;
    }
    g.bindVertexArray(null);
    return { calls, triangles, bytes };
  }

  dispose() {
    for (const k of this.chunks.keys()) this.remove(k);
    const g = this.g;
    g.deleteBuffer(this.extraPosBuf);
    g.deleteBuffer(this.extraColBuf);
    g.deleteVertexArray(this.extraVao);
    g.deleteBuffer(this.starBuffer);
    g.deleteVertexArray(this.starVao);
    g.deleteBuffer(this.lineBuffer);
    g.deleteVertexArray(this.line);
    g.deleteBuffer(this.cloudBuffer);
    g.deleteVertexArray(this.cloudVao);
    g.deleteTexture(this.cloudTex);
    g.deleteTexture(this.materialTex);
    g.deleteTexture(this.emissiveTex);
    g.deleteTexture(this.tex);
    g.deleteProgram(this.program);
  }
}
