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
  assert.ok(med.fs.includes('shallowCol') && med.fs.includes('fresnel'));
  assert.ok(high.vs.includes('uLightVP') && high.vs.includes('uWind'));
  assert.ok(high.fs.includes('sampleShadow('));
});

test('buildSkyShaders / buildShadowShaders / buildPostShaders 輸出完整著色器對', () => {
  const sky = buildSkyShaders();
  assert.ok(sky.vs.startsWith('#version 300 es') && sky.fs.includes('uAurora'));

  const shadow = buildShadowShaders();
  assert.ok(shadow.vs.includes('uLightVP') && shadow.fs.includes('discard'));

  const post = buildPostShaders();
  assert.ok(post.vs.startsWith('#version 300 es'));
  assert.ok(post.fsBloom.includes('uSceneTex'));
  assert.ok(post.fsComp.includes('aces(') && post.fsComp.includes('uGodRays'));
});
