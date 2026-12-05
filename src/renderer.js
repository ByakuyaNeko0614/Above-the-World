// WebGL 2 渲染器（含 SKY 與方塊高亮框）。
import { atlas } from './textures.js';

export const SKY = [.72, .83, .86];

export function highlight(h) {
  const a = -.003, b = 1.003,
    p = [a, a, a, b, a, a, b, b, a, a, b, a, a, a, b, b, a, b, b, b, b, a, b, b],
    edges = [0, 1, 1, 2, 2, 3, 3, 0, 4, 5, 5, 6, 6, 7, 7, 4, 0, 4, 1, 5, 2, 6, 3, 7];
  return new Float32Array(edges.flatMap(i => [p[3 * i] + h.x, p[3 * i + 1] + h.y, p[3 * i + 2] + h.z]));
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

export class Renderer {
  canvas;
  name = 'WebGL 2 · 離線';
  g;
  program;
  tex;
  chunks = new Map();
  line;
  lineBuffer;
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
 layout(location=0) in vec3 p; layout(location=1) in vec2 uv; layout(location=2) in vec3 color; uniform mat4 vp; uniform vec3 eye; out vec2 vUV; out vec3 vColor; out float dist; void main(){gl_Position=vp*vec4(p,1.);vUV=uv;vColor=color;dist=length(p-eye);}`),
      fs = compile(g.FRAGMENT_SHADER, `#version 300 es
 precision mediump float; in vec2 vUV;in vec3 vColor;in float dist;uniform sampler2D tex;uniform vec2 fog;uniform bool outline;out vec4 outColor;void main(){vec3 c=outline?vec3(.12,.19,.19):texture(tex,vUV).rgb*vColor;outColor=vec4(mix(c,vec3(.72,.83,.86),smoothstep(fog.x,fog.y,dist)),1.);}`);
    const p = g.createProgram();
    g.attachShader(p, vs);
    g.attachShader(p, fs);
    g.linkProgram(p);
    if (!g.getProgramParameter(p, g.LINK_STATUS)) throw Error(g.getProgramInfoLog(p) || 'link');
    g.deleteShader(vs);
    g.deleteShader(fs);
    this.program = p;
    g.useProgram(p);
    this.loc = { matrix: g.getUniformLocation(p, 'vp'), eye: g.getUniformLocation(p, 'eye'), fog: g.getUniformLocation(p, 'fog'), outline: g.getUniformLocation(p, 'outline') };
    this.tex = g.createTexture();
    g.bindTexture(g.TEXTURE_2D, this.tex);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, atlas());
    for (const param of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER]) g.texParameteri(g.TEXTURE_2D, param, g.NEAREST);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
    g.uniform1i(g.getUniformLocation(p, 'tex'), 0);
    g.enable(g.DEPTH_TEST);
    g.enable(g.CULL_FACE);
    g.clearColor(...SKY, 1);
    this.line = g.createVertexArray();
    this.lineBuffer = g.createBuffer();
    g.bindVertexArray(this.line);
    g.bindBuffer(g.ARRAY_BUFFER, this.lineBuffer);
    g.enableVertexAttribArray(0);
    g.vertexAttribPointer(0, 3, g.FLOAT, false, 0, 0);
    g.bindVertexArray(null);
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
    const g = this.g, vao = g.createVertexArray(), buffers = [];
    g.bindVertexArray(vao);
    for (const [loc, arr, n] of [[0, m.positions, 3], [1, m.uv, 2], [2, m.colors, 3]]) {
      const b = g.createBuffer();
      buffers.push(b);
      g.bindBuffer(g.ARRAY_BUFFER, b);
      g.bufferData(g.ARRAY_BUFFER, arr, g.STATIC_DRAW);
      g.enableVertexAttribArray(loc);
      g.vertexAttribPointer(loc, n, g.FLOAT, false, 0, 0);
    }
    const b = g.createBuffer();
    buffers.push(b);
    g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, b);
    g.bufferData(g.ELEMENT_ARRAY_BUFFER, m.indices, g.STATIC_DRAW);
    g.bindVertexArray(null);
    const bounds = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (let i = 0; i < m.positions.length; i += 3)
      for (let j = 0; j < 3; j++) {
        const v = m.positions[i + j];
        bounds[j] = Math.min(bounds[j], v);
        bounds[j + 3] = Math.max(bounds[j + 3], v);
      }
    this.chunks.set(k, { vao, buffers, count: m.indices.length, bounds, bytes: m.positions.byteLength + m.uv.byteLength + m.colors.byteLength + m.indices.byteLength });
  }

  remove(k) {
    const c = this.chunks.get(k);
    if (!c) return;
    for (const b of c.buffers) this.g.deleteBuffer(b);
    this.g.deleteVertexArray(c.vao);
    this.chunks.delete(k);
  }

  draw(eye, d, h, r, fov = 70) {
    const g = this.g;
    g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
    g.useProgram(this.program);
    const vp = matrix(eye, d, this.canvas.width / this.canvas.height, 200, fov);
    g.uniformMatrix4fv(this.loc.matrix, false, vp);
    const planes = [];
    for (let j = 0; j < 3; j++)
      for (const sign of [-1, 1])
        planes.push([vp[3] + sign * vp[j], vp[7] + sign * vp[4 + j], vp[11] + sign * vp[8 + j], vp[15] + sign * vp[12 + j]]);
    g.uniform3f(this.loc.eye, eye.x, eye.y, eye.z);
    g.uniform2f(this.loc.fog, Math.max(10, r * 16 - 12), r * 16 + 3);
    g.uniform1i(this.loc.outline, 0);
    let calls = 0, triangles = 0, bytes = 0;
    for (const c of this.chunks.values()) {
      bytes += c.bytes;
      if (!c.count || planes.some(p => p[0] * c.bounds[p[0] >= 0 ? 3 : 0] + p[1] * c.bounds[p[1] >= 0 ? 4 : 1] + p[2] * c.bounds[p[2] >= 0 ? 5 : 2] + p[3] < 0)) continue;
      g.bindVertexArray(c.vao);
      g.drawElements(g.TRIANGLES, c.count, g.UNSIGNED_INT, 0);
      calls++;
      triangles += c.count / 3;
    }
    if (h) {
      g.uniform1i(this.loc.outline, 1);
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
    g.deleteBuffer(this.lineBuffer);
    g.deleteVertexArray(this.line);
    g.deleteTexture(this.tex);
    g.deleteProgram(this.program);
  }
}
