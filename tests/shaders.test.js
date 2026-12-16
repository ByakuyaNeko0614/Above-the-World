import test from 'node:test';
import assert from 'node:assert/strict';
import { SHADER_PRESETS, buildMainShaders, buildSkyShaders, buildShadowShaders, buildPostShaders } from '../src/shaders.js';

test('SHADER_PRESETS 全 4 階主著色器均含合法 #version 300 es 與分段關鍵特色', () => {
  assert.deepEqual(SHADER_PRESETS, ['low', 'medium', 'high', 'ultra']);
  for (const preset of SHADER_PRESETS) {
    const { vs, fs } = buildMainShaders(preset);
    assert.ok(vs.startsWith('#version 300 es'));
    assert.ok(fs.startsWith('#version 300 es'));
    assert.ok(vs.includes('layout(location=3) in vec4 aLight'));
    assert.ok(fs.includes('out vec4 outColor'));
    assert.ok(fs.includes('uEmissiveTex'));
  }

  const low = buildMainShaders('low');
  const med = buildMainShaders('medium');
  const high = buildMainShaders('high');
  assert.ok(!low.fs.includes('causticPattern(') || !low.fs.includes('shallowCol'));
  assert.ok(low.fs.includes('uNightVision'));
  assert.ok(med.fs.includes('shallowCol') && med.fs.includes('fresnel'));
  assert.ok(med.fs.includes('abs(vCtm - 2.0)'));
  assert.ok(med.fs.includes('abs(vTile - 68.0)') && med.fs.includes('abs(vTile - 67.0)') && med.fs.includes('abs(vTile - 98.0)'));
  assert.ok(high.vs.includes('uLightVP') && high.vs.includes('uWind'));
  assert.ok(high.vs.includes('packedHi4 < 1.5'));
  assert.ok(high.fs.includes('sampleShadow('));
  assert.ok(high.fs.includes('sampler2DShadow') && high.fs.includes('POISSON_16') && high.fs.includes('ign('));
  assert.ok(med.fs.includes('waterHeight(') && med.fs.includes('0.02 + 0.98 * pow(1.0 - NoV, 5.0)'));
  assert.ok(!med.fs.includes('sin(vWorldPos.x * 1.7 + uTime * 2.4) * cos(vWorldPos.z * 1.5 - uTime * 1.9)'));
});

test('buildSkyShaders / buildShadowShaders / buildPostShaders 輸出完整著色器對', () => {
  const sky = buildSkyShaders();
  assert.ok(sky.vs.startsWith('#version 300 es') && sky.fs.includes('uAurora'));

  const shadow = buildShadowShaders();
  assert.ok(shadow.vs.includes('uLightVP') && shadow.fs.includes('discard'));
  assert.ok(shadow.vs.includes('vTile') && shadow.fs.includes('0.12 : 0.5'));

  const post = buildPostShaders();
  assert.ok(post.vs.startsWith('#version 300 es'));
  assert.ok(post.fsBloom.includes('uSceneTex'));
  assert.ok(post.fsComp.includes('aces(') && post.fsComp.includes('uGodRays'));
});

test('GLSL ES 300 所有數值 smoothstep(edge0, edge1, x) 滿足 edge0 < edge1', () => {
  const sources = [
    ...SHADER_PRESETS.flatMap(p => {
      const s = buildMainShaders(p);
      return [s.vs, s.fs];
    }),
    buildSkyShaders().fs,
    buildPostShaders().fsBloom,
    buildPostShaders().fsComp,
  ];
  const re = /smoothstep\(\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*,/g;
  for (const src of sources) {
    for (const m of src.matchAll(re)) {
      const e0 = Number(m[1]), e1 = Number(m[2]);
      assert.ok(e0 < e1, `發現非法反向 smoothstep(${e0}, ${e1}, ...)`);
    }
  }
});

test('R1.3 SHADER_PRESETS 全 4 階均含 mode == 7 方塊破壞裂紋覆蓋分支', () => {
  for (const preset of SHADER_PRESETS) {
    const { fs } = buildMainShaders(preset);
    assert.ok(fs.includes('mode == 7'), `${preset} 著色器應包含 mode == 7 裂紋分支`);
    const branchStart = fs.indexOf('mode == 7');
    const branchSnippet = fs.slice(branchStart, branchStart + 260);
    assert.ok(branchSnippet.includes('texture(tex, vUV)'), `${preset} mode == 7 應取樣 tex`);
    assert.ok(branchSnippet.includes('discard'), `${preset} mode == 7 應剔除透明像素`);
  }
});
