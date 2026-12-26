// WebGL 2 分級原創著色器建構器（Low / Medium / High / Ultra＋Sky Dome＋Shadow Map＋Bloom/God Rays Post；純字串模組，不碰 DOM）。
import { ATLAS_COLS, ATLAS_ROWS } from './mesh.js';

export const SHADER_PRESETS = Object.freeze(['low', 'medium', 'high', 'ultra']);

export function buildMainShaders(preset = 'low') {
  const tier = SHADER_PRESETS.indexOf(preset);
  const tLvl = tier >= 0 ? tier : 0;
  const hasMed = tLvl >= 1;
  const hasHigh = tLvl >= 2;
  const hasUltra = tLvl >= 3;

  const vs = `#version 300 es
layout(location=0) in vec3 p;
layout(location=1) in vec2 uv;
layout(location=2) in vec3 color;
layout(location=3) in vec4 aLight;

uniform mat4 vp;
uniform vec3 eye;
uniform vec3 uOrigin;
uniform float uPosScale;
uniform int uPackUV;
uniform float uTileSize;
uniform float uTime;
${hasHigh ? 'uniform mat4 uLightVP; uniform float uWind;' : ''}

out vec2 vUV;
out vec2 vLocalUV;
out vec3 vColor;
out vec4 vLight;
out float dist;
out vec3 vWorldPos;
flat out float vTile;
flat out float vCtm;

void main(){
  vec3 wp = p * uPosScale + uOrigin;
  float packedHi4 = 0.0;
  if (uPackUV == 1) {
    float col = mod(uv.x, ${ATLAS_COLS}.0);
    float row = floor(uv.x / ${ATLAS_COLS}.0);
    float u = mod(uv.y, 2.0);
    float vv = mod(floor(uv.y / 2.0), 2.0);
    float rot = mod(floor(uv.y / 4.0), 4.0);
    packedHi4 = floor(uv.y / 16.0);
    float ru = rot < 0.5 ? u : (rot < 1.5 ? 1.0 - vv : (rot < 2.5 ? 1.0 - u : vv));
    float rvv = rot < 0.5 ? vv : (rot < 1.5 ? u : (rot < 2.5 ? 1.0 - vv : 1.0 - u));
    float aw = uTileSize * ${ATLAS_COLS}.0;
    float ah = uTileSize * ${ATLAS_ROWS}.0;
    vUV = vec2((col * uTileSize + 0.5 + ru * (uTileSize - 1.0)) / aw, (row * uTileSize + 0.5 + (1.0 - rvv) * (uTileSize - 1.0)) / ah);
    vLocalUV = vec2(u, 1.0 - vv);
    vTile = uv.x;
    vCtm = packedHi4;
    ${hasHigh ? `
    if (packedHi4 > 0.5 && packedHi4 < 1.5 && abs(uv.x - 8.0) > 0.5 && abs(uv.x - 12.0) > 0.5) {
      if (abs(uv.x - 65.0) < 0.5 || abs(uv.x - 102.0) < 0.5 || (uv.x >= 105.5 && uv.x <= 109.5)) {
        if (vv > 0.5) {
          wp.x += sin(uTime * 2.2 + wp.x * 0.9 + wp.z * 0.7) * 0.052 * uWind;
          wp.z += cos(uTime * 1.8 + wp.z * 0.85 - wp.x * 0.5) * 0.042 * uWind;
        }
      } else {
        float ph = uTime * 1.8 + wp.x * 0.65 + wp.z * 0.55 + wp.y * 0.35;
        float swayX = sin(ph) * 0.032 * uWind;
        float swayY = cos(ph * 0.8 + wp.y * 0.4) * 0.014 * uWind;
        float swayZ = cos(ph * 0.85 + wp.z * 0.3) * 0.026 * uWind;
        wp.x += swayX;
        wp.y += swayY;
        wp.z += swayZ;
      }
    }` : ''}
  } else {
    vUV = uv;
    vLocalUV = vec2(0.5);
    vTile = -1.0;
    vCtm = 0.0;
  }
  vWorldPos = wp;
  gl_Position = vp * vec4(wp, 1.0);
  vColor = color;
  vLight = aLight;
  dist = length(wp - eye);
}`;

  const fs = `#version 300 es
precision highp float;

in vec2 vUV;
in vec2 vLocalUV;
in vec3 vColor;
in vec4 vLight;
in float dist;
in vec3 vWorldPos;
flat in float vTile;
flat in float vCtm;

uniform sampler2D tex;
uniform sampler2D uEmissiveTex;
uniform sampler2D uMaterialTex;
${hasHigh ? 'uniform highp sampler2DShadow uShadowMap; uniform float uShadowEnabled; uniform mat4 uLightVP;' : ''}
uniform vec2 fog;
uniform vec3 eye;
uniform int mode;
uniform float daylight;
uniform vec3 sky;
uniform vec3 flatColor;
uniform float uTime;
uniform float uTileSize;
uniform float uSea;
uniform vec3 uSunDir;
uniform vec3 uSeasonTint;
uniform float uLightning;
uniform float uRainMist;
uniform vec3 uDimAmbient;
uniform float uNightVision;
uniform vec4 uHeldLightPos;
uniform vec3 uHeldLightCol;
uniform vec4 uCompLightPos;
uniform vec3 uCompLightCol;

out vec4 outColor;

vec3 evalDynLight(vec3 wp) {
  vec3 dl = vec3(0.0);
  if (uHeldLightPos.w > 0.01) {
    float d1 = length(wp - uHeldLightPos.xyz);
    float a1 = clamp(1.0 - d1 / uHeldLightPos.w, 0.0, 1.0);
    dl += uHeldLightCol * (a1 * a1);
  }
  if (uCompLightPos.w > 0.01) {
    float d2 = length(wp - uCompLightPos.xyz);
    float a2 = clamp(1.0 - d2 / uCompLightPos.w, 0.0, 1.0);
    dl += uCompLightCol * (a2 * a2);
  }
  return dl;
}

float hash21(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

${hasHigh ? `
float ign(vec2 fc) {
  return fract(52.9829189 * fract(dot(fc, vec2(0.06711056, 0.00583715))));
}
float sampleShadow(vec3 wp, vec3 nrm, float d, float ndl) {
  if (uShadowEnabled <= 0.01) return 1.0;
  float fade = (1.0 - smoothstep(40.0, 62.0, d)) * clamp(uShadowEnabled, 0.0, 1.0);
  if (fade <= 0.01) return 1.0;
  float nBias = 0.045 + 0.095 * (1.0 - clamp(ndl, 0.0, 1.0));
  vec4 sc = uLightVP * vec4(wp + nrm * nBias, 1.0);
  vec3 p = sc.xyz / max(0.0001, sc.w) * 0.5 + 0.5;
  if (p.x <= 0.01 || p.x >= 0.99 || p.y <= 0.01 || p.y >= 0.99 || p.z <= 0.0 || p.z >= 0.999) return 1.0;
  float zBias = 0.00035 + 0.00055 * (1.0 - clamp(ndl, 0.0, 1.0));
  float refZ = clamp(p.z - zBias, 0.0, 1.0);
  float ang = ign(gl_FragCoord.xy) * 6.2831853;
  float cs = cos(ang), sn = sin(ang);
  mat2 rot = mat2(cs, -sn, sn, cs);
  float spread = (2.2 + smoothstep(8.0, 44.0, d) * 1.1) / 2048.0;
  const vec2 POISSON_16[16] = vec2[16](
    vec2(-0.9420, -0.3991), vec2(0.9456, -0.7689), vec2(-0.0942, -0.9294), vec2(0.3450, 0.2939),
    vec2(-0.9159, 0.4577), vec2(-0.8154, -0.8791), vec2(-0.3828, 0.2768), vec2(0.9748, 0.7565),
    vec2(0.4432, -0.9751), vec2(0.5374, -0.4737), vec2(-0.2650, -0.4189), vec2(0.7920, 0.1909),
    vec2(-0.2419, 0.9971), vec2(-0.8141, 0.9144), vec2(0.1998, 0.7864), vec2(0.1438, -0.1410)
  );
  float s = 0.0;
  for (int i = 0; i < 16; i++) {
    vec2 off = (rot * POISSON_16[i]) * spread;
    s += texture(uShadowMap, vec3(p.xy + off, refZ));
  }
  return mix(1.0, s / 16.0, fade);
}` : ''}

${hasMed ? `
float fbmWater(vec2 p) {
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 3; i++) {
    v += a * vnoise(p);
    p = rot * p * 2.03 + vec2(13.7, 7.1);
    a *= 0.5;
  }
  return v;
}
float waterHeight(vec2 p, float t) {
  float h = 0.0;
  h += sin(dot(p, vec2(0.86, 0.51)) * 1.15 + t * 1.35) * 0.032;
  h += sin(dot(p, vec2(-0.62, 0.78)) * 1.75 - t * 1.65) * 0.022;
  h += sin(dot(p, vec2(0.31, -0.95)) * 2.65 + t * 2.15) * 0.013;
  h += (fbmWater(p * 0.72 + vec2(t * 0.24, -t * 0.18)) - 0.5) * 0.048;
  h += (fbmWater(p * 1.65 + vec2(-t * 0.32, t * 0.26)) - 0.5) * 0.022;
  return h;
}
float causticPattern(vec2 p, float t) {
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  float n1 = vnoise(p * 0.85 + vec2(t * 0.32, -t * 0.24));
  float n2 = vnoise(rot * p * 1.28 + vec2(-t * 0.28, t * 0.36));
  float r1 = 1.0 - abs(n1 * 2.0 - 1.0);
  float r2 = 1.0 - abs(n2 * 2.0 - 1.0);
  return pow(clamp(r1 * r2 * 1.35, 0.0, 1.0), 2.4);
}` : ''}

void main(){
  if (mode == 2) { outColor = vec4(flatColor, 1.0); return; }
  if (mode == 6) {
    float starAlpha = clamp((0.46 - daylight) * 2.8, 0.0, 1.0);
    outColor = vec4(mix(sky, vColor, starAlpha), 1.0);
    return;
  }
  vec3 dynLight = evalDynLight(vWorldPos);
  if (mode == 1) {
    vec3 lc = vec3(0.12, 0.19, 0.19) + dynLight * 0.15;
    outColor = vec4(mix(lc, sky, smoothstep(fog.x, fog.y, dist)), 1.0);
    return;
  }
  if (mode == 5) {
    vec3 c = vColor * (clamp(daylight + uLightning * 0.7, 0.18, 1.35) + dynLight);
    ${hasHigh ? `
    if (uShadowEnabled > 0.01 && dist >= 1.3) {
      vec3 mN = cross(dFdx(vWorldPos), dFdy(vWorldPos));
      float mLen = length(mN);
      vec3 sN = mLen > 1e-5 ? mN / mLen : vec3(0.0, 1.0, 0.0);
      if (!gl_FrontFacing) sN = -sN;
      vec3 sL = normalize(uSunDir);
      if (sL.y > 0.04) {
        float mSh = sampleShadow(vWorldPos, sN, dist, max(0.0, dot(sN, sL)));
        c *= mix(0.64, 1.0, mSh);
      }
    }
    ` : ''}
    outColor = vec4(mix(c, sky, smoothstep(fog.x, fog.y, dist)), 1.0);
    return;
  }
  if (mode == 9) {
    float sFog = smoothstep(fog.x, fog.y, dist);
    float sa = clamp(vColor.r * (1.0 - sFog), 0.0, 0.72);
    outColor = vec4(0.03, 0.05, 0.07, sa);
    return;
  }

  if (mode == 7) {
    vec4 ct = texture(tex, vUV);
    if (ct.a < 0.02) discard;
    float cFog = smoothstep(fog.x, fog.y, dist);
    outColor = vec4(mix(ct.rgb, sky, cFog * 0.45), ct.a);
    return;
  }

  vec4 t = texture(tex, vUV);
  if (mode == 4) {
    vec3 c = t.rgb * (daylight * 0.85 + 0.15 + uLightning * 0.5 + dynLight * 0.25);
    outColor = vec4(mix(c, sky, smoothstep(fog.x * 1.5, fog.y * 2.8, dist)), t.a * 0.68);
    return;
  }
  if ((mode == 0 || mode == 8) && t.a < 0.5) discard;
  if (mode == 0 && abs(vTile - 12.0) < 0.5 && vCtm > 0.5) {
    float bw = 1.02 / uTileSize;
    float mTop = mod(vCtm, 2.0);
    float mRight = mod(floor(vCtm / 2.0), 2.0);
    float mBot = mod(floor(vCtm / 4.0), 2.0);
    float mLeft = floor(vCtm / 8.0);
    if ((mTop > 0.5 && vLocalUV.y < bw) || (mRight > 0.5 && vLocalUV.x > 1.0 - bw) || (mBot > 0.5 && vLocalUV.y > 1.0 - bw) || (mLeft > 0.5 && vLocalUV.x < bw)) discard;
  }

  vec3 crossN = cross(dFdx(vWorldPos), dFdy(vWorldPos));
  float nLen = length(crossN);
  vec3 N = nLen > 1e-5 ? crossN / nLen : vec3(0.0, 1.0, 0.0);
  if (!gl_FrontFacing) N = -N;
  vec3 V = normalize(eye - vWorldPos);
  vec3 L = normalize(uSunDir);
  float NdotL = max(0.0, dot(N, L));
  float sunVis = smoothstep(0.0, 0.22, L.y);
  float skyVal = vLight.x;
  vec3 blockGlow = vLight.yzw * 1.25;
  vec3 ambientFloor = vec3(0.03 + skyVal * 0.035) + uDimAmbient;
  ${hasHigh ? 'float shadow = (mode == 0 && skyVal > 0.005) ? sampleShadow(vWorldPos, N, dist, NdotL) : ((mode == 3 && abs(vTile - 8.0) < 0.5) ? sampleShadow(vWorldPos, vec3(0.0, 1.0, 0.0), dist, max(0.0, L.y)) : 1.0);' : 'float shadow = 1.0;'}
  vec3 sunCol = mix(vec3(1.20, 0.62, 0.30), vec3(1.05, 0.99, 0.91), smoothstep(0.24, 0.76, daylight));

  ${hasMed ? `
  vec3 skyHemi = mix(vec3(0.18, 0.23, 0.34), vec3(0.36, 0.54, 0.80), N.y * 0.5 + 0.5);
  vec3 moonBounce = vec3(0.10, 0.14, 0.24) * (0.35 + 0.65 * (N.y * 0.5 + 0.5)) * skyVal * (1.0 - smoothstep(0.22, 0.45, daylight));
  vec3 groundBounce = vec3(0.13, 0.11, 0.09) * max(0.0, -N.y) * skyVal * daylight;
  vec3 directSky = sunCol * (0.04 + 0.82 * NdotL) * shadow * skyVal * sunVis * (1.0 - uRainMist * 0.35);
  vec3 ambientSky = skyHemi * (0.14 + 0.34 * daylight + uLightning * 0.55) * skyVal + moonBounce + groundBounce;
  vec3 skyTerm = directSky + ambientSky;
  vec3 litTotal = max(skyTerm, ambientFloor) + blockGlow * (1.0 - 0.35 * clamp(length(skyTerm) * 0.58, 0.0, 1.0)) + dynLight;
  litTotal = max(litTotal, vec3(0.52, 0.58, 0.68) * uNightVision);
  vec3 voxLit = vColor * litTotal;
  vec3 H = normalize(L + V);
  ` : `
  float sunFactor = max(daylight, 0.10) + uLightning * 0.75;
  float dirBoost = 0.72 + 0.34 * NdotL * sunVis;
  vec3 directSky = vec3(skyVal * sunFactor * dirBoost) * mix(vec3(1.04, 0.72, 0.48), vec3(1.02, 0.98, 0.92), smoothstep(0.28, 0.78, daylight));
  vec3 litTotal = max(directSky, ambientFloor) + blockGlow * (1.0 - 0.35 * clamp(skyVal * daylight, 0.0, 1.0)) + dynLight;
  litTotal = max(litTotal, vec3(0.52, 0.58, 0.68) * uNightVision);
  vec3 voxLit = vColor * litTotal;
  `}

  vec3 viewDir = normalize(vWorldPos - eye);
  float vh = clamp(viewDir.y, 0.0, 1.0);
  vec3 zenithCol = mix(vec3(0.03, 0.05, 0.12), vec3(0.28, 0.56, 0.82), smoothstep(0.25, 0.78, daylight));
  float domeMask = step(30.0, fog.y) * (1.0 - step(0.15, uDimAmbient.r)) * smoothstep(0.10, 0.22, length(sky));
  vec3 domeGrad = mix(sky, zenithCol, smoothstep(0.0, 0.65, vh) * domeMask);
  float sunView = pow(max(0.0, dot(viewDir, L)), 6.0) * sunVis * domeMask;
  vec3 fogSky = ${hasMed ? 'mix(domeGrad, sunCol * 0.94, sunView * 0.28)' : 'sky'};
  float fogStart = fog.x * (1.0 - uRainMist * 0.22);
  float fogEnd = fog.y * (1.0 - uRainMist * 0.18);
  float fogF = smoothstep(fogStart, fogEnd, dist);

  if (mode == 3) {
    if (abs(vTile - 22.0) < 0.5) {
      float iceFresnel = pow(1.0 - max(0.0, abs(V.y)), 3.0);
      vec3 iceLight = max(vec3(skyVal * (0.28 + 0.72 * daylight) + uLightning * 0.55), ambientFloor) + blockGlow * 0.85 + dynLight * 0.65;
      iceLight = max(iceLight, vec3(0.52, 0.58, 0.68) * uNightVision);
      vec3 cIce = t.rgb * vColor * iceLight + sunCol * (0.12 * sunVis * skyVal);
      cIce = mix(cIce, fogSky * 0.92 + vec3(0.08, 0.14, 0.18), clamp(iceFresnel * 0.28, 0.0, 0.28));
      outColor = vec4(mix(cIce, fogSky, fogF), 0.78);
      return;
    }
    ${hasMed ? `
    if (abs(vTile - 8.0) < 0.5) {
      float depth = clamp(vCtm / 15.0, 0.0, 1.0);
      float eps = 0.06;
      float waveAtten = 1.0 - smoothstep(22.0, 115.0, dist);
      float h0 = 0.0;
      vec3 wN = vec3(0.0, 1.0, 0.0);
      if (waveAtten > 0.005) {
        h0 = waterHeight(vWorldPos.xz, uTime) * waveAtten;
        float hx = waterHeight(vWorldPos.xz + vec2(eps, 0.0), uTime) * waveAtten;
        float hz = waterHeight(vWorldPos.xz + vec2(0.0, eps), uTime) * waveAtten;
        wN = normalize(vec3((h0 - hx) / eps, 1.0, (h0 - hz) / eps));
      }
      if (!gl_FrontFacing) wN = -wN;
      float NoV = max(0.0, dot(wN, V));
      float fresnel = clamp(0.02 + 0.98 * pow(1.0 - NoV, 5.0), 0.02, 0.92);
      vec3 shallowCol = vec3(0.08, 0.48, 0.50);
      vec3 deepCol = vec3(0.015, 0.09, 0.22);
      float effDepth = clamp(depth + (1.0 - NoV) * 0.25, 0.0, 1.0);
      vec3 absorb = exp(-effDepth * vec3(4.2, 1.7, 0.95));
      vec3 waterTint = mix(deepCol, shallowCol, absorb);
      vec3 R = reflect(-V, wN);
      vec3 reflSky = mix(fogSky, zenithCol, smoothstep(0.0, 0.7, max(0.0, R.y)));
      float reflSun = pow(max(0.0, dot(R, L)), 14.0) * sunVis * domeMask;
      reflSky = mix(reflSky, sunCol, reflSun * 0.45);
      float sunGlintTight = pow(max(0.0, dot(wN, H)), 320.0);
      float sunGlintBroad = pow(max(0.0, dot(wN, H)), 36.0) * 0.14;
      float sunGlint = (sunGlintTight + sunGlintBroad) * sunVis * shadow * (1.0 - uRainMist * 0.7);
      vec3 moonDirW = normalize(-L);
      float moonVisW = smoothstep(0.0, 0.25, moonDirW.y) * (1.0 - smoothstep(0.22, 0.48, daylight));
      vec3 moonH = normalize(moonDirW + V);
      float moonGlint = pow(max(0.0, dot(wN, moonH)), 140.0) * moonVisW * 0.35;
      float sss = pow(max(0.0, dot(V, -L)), 3.0) * clamp(h0 * 10.0, 0.0, 1.0) * sunVis * shadow;
      float skyReflMask = clamp(skyVal * 0.90 + 0.10, 0.10, 1.0);
      float litWater = (0.24 + 0.68 * skyVal * daylight) * (0.45 + 0.55 * shadow);
      vec3 waterBase = waterTint * litWater + vec3(0.05, 0.26, 0.28) * sss * skyVal + blockGlow * 0.75 + dynLight * 0.55 + uDimAmbient * 0.4;
      vec3 cWater = mix(waterBase, reflSky, fresnel * 0.88 * skyReflMask);
      cWater += sunCol * sunGlint * 0.95 + vec3(0.65, 0.78, 0.98) * moonGlint * skyVal;
      float shoreMask = (1.0 - smoothstep(0.0, 1.4, vCtm)) * (1.0 - smoothstep(16.0, 52.0, dist));
      float shoreFoam = 0.0;
      if (shoreMask > 0.002) {
        float foamNoise = fbmWater(vWorldPos.xz * 2.4 + vec2(uTime * 0.18, -uTime * 0.14));
        shoreFoam = shoreMask * smoothstep(0.54, 0.82, foamNoise);
      }
      cWater = mix(cWater, vec3(0.88, 0.96, 0.98), shoreFoam * 0.46 * (0.35 + 0.65 * skyVal));
      float alpha = clamp(mix(0.46, 0.92, clamp(effDepth * 1.35 + fresnel * 0.75, 0.0, 1.0)), 0.45, 0.96);
      outColor = vec4(mix(cWater, fogSky, fogF), alpha);
      return;
    }
    if (abs(vTile - 68.0) < 0.5) {
      float rip = fbmWater(vWorldPos.xz * 1.4 + vec2(uTime * 0.32, -uTime * 0.25));
      vec3 springCol = mix(vec3(0.16, 0.64, 0.60), vec3(0.38, 0.84, 0.80), smoothstep(0.25, 0.78, rip));
      vec3 cSpring = springCol * (0.45 + 0.50 * skyVal * daylight) + blockGlow * 0.85 + dynLight * 0.55 + vec3(0.06, 0.18, 0.18);
      outColor = vec4(mix(cSpring, fogSky, fogF), 0.76);
      return;
    }
    if (abs(vTile - 67.0) < 0.5) {
      float flow = sin(vWorldPos.x * 1.5 + uTime * 0.9) * cos(vWorldPos.z * 1.4 - uTime * 0.7);
      float fissure = smoothstep(-0.2, 0.65, flow + sin((vWorldPos.x - vWorldPos.z) * 2.3 + uTime * 1.3) * 0.45);
      vec3 crust = t.rgb * vec3(0.42, 0.14, 0.06);
      vec3 magma = mix(vec3(1.05, 0.36, 0.06), vec3(1.38, 0.72, 0.16), fissure);
      vec3 cLava = mix(crust, magma, 0.38 + 0.62 * fissure);
      outColor = vec4(mix(cLava, fogSky, fogF), 0.96);
      return;
    }
    if (abs(vTile - 98.0) < 0.5) {
      vec2 puv = vLocalUV - 0.5;
      float r = length(puv);
      float ang = atan(puv.y, puv.x);
      float swirl = sin(r * 18.0 - uTime * 4.5 + ang * 3.0) * 0.5 + 0.5;
      vec3 portalCol = mix(vec3(0.26, 0.64, 1.08), vec3(0.74, 0.36, 1.15), swirl);
      vec3 cPortal = portalCol * (0.75 + 0.55 * (1.0 - clamp(r * 1.6, 0.0, 1.0)));
      outColor = vec4(mix(cPortal, fogSky, fogF), 0.82);
      return;
    }` : `
    float shimmer = (vnoise(vWorldPos.xz * 1.2 + vec2(uTime * 0.45, -uTime * 0.35)) - 0.5) * 0.10;
    voxLit = clamp(voxLit + shimmer, 0.0, 1.15);
    `}
  }

  vec3 albedo = t.rgb;
  ${hasMed ? `
  bool isFullFoliage = abs(vTile - 0.0) < 0.5 || abs(vTile - 7.0) < 0.5 || abs(vTile - 25.0) < 0.5 || abs(vTile - 33.0) < 0.5 || abs(vTile - 36.0) < 0.5 || abs(vTile - 39.0) < 0.5 || abs(vTile - 41.0) < 0.5;
  bool isCrimson = abs(vTile - 87.0) < 0.5;
  bool isGrassSide = (abs(vTile - 1.0) < 0.5 || abs(vTile - 42.0) < 0.5) && vLocalUV.y < 0.45 && t.g > t.r * 0.98;
  if (isFullFoliage || isGrassSide) albedo *= uSeasonTint;
  else if (isCrimson) albedo *= mix(vec3(1.0), uSeasonTint, 0.4);
  ` : ''}

  vec3 em = (mode == 0 || mode == 3 || mode == 8) ? texture(uEmissiveTex, vUV).rgb : vec3(0.0);
  ${hasMed ? `
  vec4 mat = (mode == 0) ? texture(uMaterialTex, vUV) : vec4(0.8, 0.5, 0.05, 1.0);
  if (mode == 0 && abs(vCtm - 2.0) < 0.5 && abs(vTile - 12.0) > 0.5 && skyVal > 0.12) {
    float caustFade = 1.0 - smoothstep(10.0, 44.0, dist);
    float caust = causticPattern(vWorldPos.xz + vWorldPos.y * 0.2, uTime) * caustFade * (0.25 + 0.75 * shadow);
    voxLit += vec3(0.10, 0.28, 0.32) * caust * skyVal * daylight;
  }
  float leafTrans = (isFullFoliage || isCrimson) ? (pow(max(0.0, dot(V, -L)), 2.5) * 0.22 * sunVis * skyVal * daylight) : 0.0;
  float shininess = mix(96.0, 14.0, clamp(mat.r, 0.0, 1.0));
  float specPow = pow(max(0.0, dot(N, H)), shininess);
  vec3 specBoost = sunCol * (mat.b * 0.36 * specPow * shadow * skyVal * sunVis * (1.0 - uRainMist * 0.6));
  vec3 rawC = albedo * (voxLit + sunCol * leafTrans) + specBoost + em * ${hasUltra ? '1.15' : '0.98'};
  vec3 c = ${hasUltra ? 'min(vec3(2.4), rawC)' : 'clamp((rawC * (2.51 * rawC + 0.03)) / (rawC * (2.43 * rawC + 0.59) + 0.14), 0.0, 1.0)'};
  ` : `
  vec3 c = min(vec3(1.0), albedo * voxLit + em * 0.95);
  `}
  outColor = vec4(mix(c, fogSky, fogF), t.a);
}`;

  return { vs, fs };
}

export function buildSkyShaders() {
  const vs = `#version 300 es
out vec2 vNdc;
void main() {
  vec2 pos = vec2((gl_VertexID & 1) * 4 - 1, (gl_VertexID & 2) * 2 - 1);
  vNdc = pos;
  gl_Position = vec4(pos, 0.9999, 1.0);
}`;

  const fs = `#version 300 es
precision highp float;
in vec2 vNdc;
uniform mat4 uInvVP;
uniform vec3 uEye;
uniform vec3 uSunDir;
uniform vec3 uSkyColor;
uniform float uDaylight;
uniform float uTime;
uniform float uAurora;
uniform float uLightning;
out vec4 outColor;

void main() {
  vec4 farP = uInvVP * vec4(vNdc, 1.0, 1.0);
  vec3 dir = normalize(farP.xyz / max(0.0001, farP.w) - uEye);
  float h = clamp(dir.y, -0.2, 1.0);

  vec3 zenithDay = vec3(0.28, 0.56, 0.82);
  vec3 horizonDay = uSkyColor;
  vec3 twilight = vec3(0.92, 0.46, 0.30);
  vec3 nightZenith = vec3(0.03, 0.05, 0.12);

  float sunsetMask = (1.0 - smoothstep(0.25, 0.65, uDaylight)) * smoothstep(0.18, 0.42, uDaylight);
  vec3 baseSky = mix(horizonDay, mix(nightZenith, zenithDay, smoothstep(0.25, 0.78, uDaylight)), smoothstep(0.0, 0.65, max(0.0, h)));

  float sunDot = max(0.0, dot(dir, normalize(uSunDir)));
  vec3 mieHalo = mix(vec3(1.0, 0.72, 0.42), vec3(1.0, 0.95, 0.80), smoothstep(0.2, 0.8, uDaylight)) * pow(sunDot, 7.0) * (0.45 + sunsetMask * 0.85);
  baseSky += mieHalo * smoothstep(-0.1, 0.2, uSunDir.y + 0.15);

  if (h > 0.08 && uDaylight < 0.48 && uAurora > 0.05) {
    float wave = sin(dir.x * 5.2 + uTime * 0.45 + sin(dir.z * 3.8 - uTime * 0.3)) * 0.5 + 0.5;
    float band = smoothstep(0.15, 0.42, h) * (1.0 - smoothstep(0.35, 0.88, h)) * smoothstep(0.35, 0.88, wave);
    vec3 aurCol = mix(vec3(0.15, 0.92, 0.68), vec3(0.56, 0.42, 0.95), sin(dir.z * 3.0 + uTime * 0.2) * 0.5 + 0.5);
    baseSky += aurCol * band * uAurora * clamp((0.48 - uDaylight) * 2.5, 0.0, 1.0) * 0.55;
  }

  vec3 m2Dir = normalize(vec3(-uSunDir.x * 0.85 + 0.25, -uSunDir.y * 0.85 + 0.22, -uSunDir.z * 0.85 - 0.18));
  float m2 = smoothstep(0.9988, 0.9994, dot(dir, m2Dir));
  baseSky = mix(baseSky, vec3(0.84, 0.76, 0.98), m2 * (1.0 - smoothstep(0.28, 0.52, uDaylight)));

  baseSky += vec3(0.55, 0.65, 0.82) * uLightning * 0.45;
  outColor = vec4(baseSky, 1.0);
}`;
  return { vs, fs };
}

export function buildShadowShaders() {
  const vs = `#version 300 es
layout(location=0) in vec3 p;
layout(location=1) in vec2 uv;
uniform mat4 uLightVP;
uniform vec3 uOrigin;
uniform float uPosScale;
uniform int uPackUV;
uniform float uTileSize;
out vec2 vUV;
flat out float vTile;
void main() {
  vec3 wp = p * uPosScale + uOrigin;
  if (uPackUV == 1) {
    float col = mod(uv.x, ${ATLAS_COLS}.0);
    float row = floor(uv.x / ${ATLAS_COLS}.0);
    float u = mod(uv.y, 2.0);
    float vv = mod(floor(uv.y / 2.0), 2.0);
    float rot = mod(floor(uv.y / 4.0), 4.0);
    float ru = rot < 0.5 ? u : (rot < 1.5 ? 1.0 - vv : (rot < 2.5 ? 1.0 - u : vv));
    float rvv = rot < 0.5 ? vv : (rot < 1.5 ? u : (rot < 2.5 ? 1.0 - vv : 1.0 - u));
    float aw = uTileSize * ${ATLAS_COLS}.0;
    float ah = uTileSize * ${ATLAS_ROWS}.0;
    vUV = vec2((col * uTileSize + 0.5 + ru * (uTileSize - 1.0)) / aw, (row * uTileSize + 0.5 + (1.0 - rvv) * (uTileSize - 1.0)) / ah);
    vTile = uv.x;
  } else {
    vUV = vec2(0.0);
    vTile = -1.0;
  }
  gl_Position = uLightVP * vec4(wp, 1.0);
}`;
  const fs = `#version 300 es
precision mediump float;
in vec2 vUV;
flat in float vTile;
uniform sampler2D tex;
void main() {
  if (vTile >= -0.5) {
    float a = texture(tex, vUV).a;
    bool isLeaf = abs(vTile - 7.0) < 0.5 || abs(vTile - 25.0) < 0.5 || abs(vTile - 33.0) < 0.5 || abs(vTile - 36.0) < 0.5 || abs(vTile - 39.0) < 0.5 || abs(vTile - 87.0) < 0.5;
    if (a < (isLeaf ? 0.12 : 0.5)) discard;
  }
}`;
  return { vs, fs };
}

export function buildPostShaders() {
  const vs = `#version 300 es
out vec2 vUV;
void main() {
  vec2 pos = vec2((gl_VertexID & 1) * 4 - 1, (gl_VertexID & 2) * 2 - 1);
  vUV = pos * 0.5 + 0.5;
  gl_Position = vec4(pos, 0.0, 1.0);
}`;

  const fsBloom = `#version 300 es
precision highp float;
in vec2 vUV;
uniform sampler2D uSceneTex;
uniform vec2 uTexel;
out vec4 outColor;
void main() {
  vec3 acc = vec3(0.0);
  for (int x = -1; x <= 1; x++) {
    for (int y = -1; y <= 1; y++) {
      vec3 c = texture(uSceneTex, vUV + vec2(float(x), float(y)) * uTexel * 2.2).rgb;
      float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
      acc += c * smoothstep(0.92, 1.38, lum);
    }
  }
  outColor = vec4(acc / 9.0, 1.0);
}`;

  const fsComp = `#version 300 es
precision highp float;
in vec2 vUV;
uniform sampler2D uSceneTex;
uniform sampler2D uBloomTex;
uniform vec2 uSunScreen;
uniform float uGodRays;
uniform float uUnderwater;
uniform float uTime;
out vec4 outColor;

vec3 aces(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

void main() {
  vec2 uv = vUV;
  if (uUnderwater > 0.5) {
    uv += vec2(sin(uv.y * 28.0 + uTime * 3.4), cos(uv.x * 24.0 + uTime * 2.9)) * 0.0035;
  }
  vec3 base = texture(uSceneTex, uv).rgb;
  vec3 bloom = texture(uBloomTex, uv).rgb * 0.38;

  vec3 shafts = vec3(0.0);
  if (uGodRays > 0.02) {
    vec2 delta = (uv - uSunScreen) * (1.0 / 12.0) * 0.85;
    vec2 sampleUv = uv;
    float weight = 0.055;
    for (int i = 0; i < 12; i++) {
      sampleUv -= delta;
      vec3 s = texture(uSceneTex, clamp(sampleUv, 0.0, 1.0)).rgb;
      float lum = smoothstep(0.84, 1.18, dot(s, vec3(0.2126, 0.7152, 0.0722)));
      shafts += s * lum * weight;
      weight *= 0.90;
    }
    shafts *= uGodRays;
  }

  vec3 col = aces((base + bloom + shafts) * 1.12);
  outColor = vec4(col, 1.0);
}`;

  return { vs, fsBloom, fsComp };
}
