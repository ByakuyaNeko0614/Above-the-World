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
${hasHigh ? 'out vec4 vShadowCoord;' : ''}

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
      if (abs(uv.x - 65.0) < 0.5) {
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
  ${hasHigh ? 'vShadowCoord = uLightVP * vec4(wp, 1.0);' : ''}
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
${hasHigh ? 'in vec4 vShadowCoord;' : ''}

uniform sampler2D tex;
uniform sampler2D uEmissiveTex;
uniform sampler2D uMaterialTex;
${hasHigh ? 'uniform sampler2D uShadowMap; uniform float uShadowEnabled;' : ''}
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

${hasHigh ? `
float sampleShadow(vec4 sc, float d, float ndl) {
  if (uShadowEnabled <= 0.01) return 1.0;
  vec3 p = sc.xyz / max(0.0001, sc.w) * 0.5 + 0.5;
  if (p.x <= 0.01 || p.x >= 0.99 || p.y <= 0.01 || p.y >= 0.99 || p.z >= 0.999) return 1.0;
  float fade = (1.0 - smoothstep(48.0, 74.0, d)) * clamp(uShadowEnabled, 0.0, 1.0);
  if (fade <= 0.01) return 1.0;
  float texel = 1.0 / 1024.0;
  float bias = max(0.0008, 0.0024 * (1.0 - ndl));
  float s = 0.0;
  for (int ox = -1; ox <= 1; ox++) {
    for (int oy = -1; oy <= 1; oy++) {
      float z = texture(uShadowMap, p.xy + vec2(float(ox), float(oy)) * texel * 1.15).r;
      s += (p.z - bias <= z) ? 1.0 : 0.0;
    }
  }
  return mix(1.0, s / 9.0, fade);
}` : ''}

${hasMed ? `
float causticPattern(vec2 p, float t) {
  vec2 a = p * 1.15 + vec2(t * 0.35, -t * 0.28);
  vec2 b = p * 1.45 - vec2(t * 0.31, t * 0.42);
  float v = sin(a.x * 2.1 + cos(a.y * 1.9)) + cos(b.y * 2.0 + sin(b.x * 2.2));
  return smoothstep(0.95, 1.85, abs(v));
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
    outColor = vec4(mix(c, sky, smoothstep(fog.x, fog.y, dist)), 1.0);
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
  ${hasHigh ? 'float shadow = (mode == 0) ? sampleShadow(vShadowCoord, dist, NdotL) : 1.0;' : 'float shadow = 1.0;'}
  vec3 sunCol = mix(vec3(1.16, 0.66, 0.36), vec3(1.04, 0.99, 0.90), smoothstep(0.26, 0.78, daylight));

  ${hasMed ? `
  vec3 skyHemi = mix(vec3(0.24, 0.28, 0.38), vec3(0.42, 0.58, 0.78), N.y * 0.5 + 0.5);
  vec3 moonBounce = vec3(0.10, 0.14, 0.24) * (0.35 + 0.65 * (N.y * 0.5 + 0.5)) * skyVal * (1.0 - smoothstep(0.22, 0.45, daylight));
  vec3 directSky = sunCol * (0.06 + 0.78 * NdotL) * shadow * skyVal * sunVis * (1.0 - uRainMist * 0.35);
  vec3 ambientSky = skyHemi * (0.14 + 0.34 * daylight + uLightning * 0.55) * skyVal + moonBounce;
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
      vec3 shallowCol = vec3(0.18, 0.68, 0.66);
      vec3 deepCol = vec3(0.05, 0.22, 0.44);
      vec3 waterTint = mix(shallowCol, deepCol, depth);
      float w1 = sin(vWorldPos.x * 1.7 + uTime * 2.4) * cos(vWorldPos.z * 1.5 - uTime * 1.9);
      float w2 = cos((vWorldPos.x + vWorldPos.z) * 2.6 - uTime * 3.1);
      vec3 wN = normalize(vec3(w1 * 0.14, 1.0, w2 * 0.14));
      float fresnel = pow(1.0 - max(0.0, dot(wN, V)), 3.2);
      float sunGlint = pow(max(0.0, dot(wN, H)), 96.0) * sunVis * shadow * (1.0 - uRainMist * 0.7);
      float shoreFoam = (1.0 - smoothstep(0.0, 0.18, depth)) * smoothstep(0.35, 0.8, 0.5 + w1 * 0.5);
      float skyReflMask = clamp(skyVal * 0.85 + 0.15, 0.15, 1.0);
      vec3 waterBase = waterTint * (0.28 + 0.66 * skyVal * daylight) + blockGlow * 0.75 + dynLight * 0.55 + uDimAmbient * 0.4;
      vec3 cWater = mix(waterBase, fogSky, clamp(fresnel * 0.62, 0.04, 0.62) * skyReflMask);
      cWater += sunCol * sunGlint * 0.68;
      cWater = mix(cWater, vec3(0.92, 0.98, 1.0), shoreFoam * 0.54 * (0.35 + 0.65 * skyVal));
      float alpha = mix(0.68, 0.88, depth);
      outColor = vec4(mix(cWater, fogSky, fogF), alpha);
      return;
    }
    if (abs(vTile - 68.0) < 0.5) {
      float rip = sin(vWorldPos.x * 2.1 + uTime * 1.6) * cos(vWorldPos.z * 2.0 - uTime * 1.3);
      vec3 springCol = mix(vec3(0.20, 0.70, 0.64), vec3(0.42, 0.86, 0.82), 0.5 + rip * 0.5);
      vec3 cSpring = springCol * (0.45 + 0.50 * skyVal * daylight) + blockGlow * 0.85 + dynLight * 0.55 + vec3(0.06, 0.18, 0.18);
      outColor = vec4(mix(cSpring, fogSky, fogF), 0.78);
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
    float shimmer = sin(vWorldPos.x * 1.4 + uTime * 2.1) * cos(vWorldPos.z * 1.3 - uTime * 1.7) * 0.06;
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
    float caust = causticPattern(vWorldPos.xz + vWorldPos.y * 0.2, uTime);
    voxLit += vec3(0.10, 0.25, 0.29) * caust * skyVal * daylight;
  }
  float shininess = mix(96.0, 14.0, clamp(mat.r, 0.0, 1.0));
  float specPow = pow(max(0.0, dot(N, H)), shininess);
  vec3 specBoost = sunCol * (mat.b * 0.36 * specPow * shadow * skyVal * sunVis * (1.0 - uRainMist * 0.6));
  vec3 rawC = albedo * voxLit + specBoost + em * ${hasUltra ? '1.15' : '0.98'};
  vec3 c = ${hasUltra ? 'min(vec3(2.4), rawC)' : 'rawC / (1.0 + max(vec3(0.0), rawC - 0.88) * 0.45)'};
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
  } else {
    vUV = vec2(0.0);
  }
  gl_Position = uLightVP * vec4(wp, 1.0);
}`;
  const fs = `#version 300 es
precision mediump float;
in vec2 vUV;
uniform sampler2D tex;
void main() {
  if (texture(tex, vUV).a < 0.5) discard;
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
