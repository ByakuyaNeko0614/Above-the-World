import test from 'node:test';
import assert from 'node:assert/strict';
import { BLOCKS } from '../src/blocks.js';
import { B } from '../src/constants.js';
import { materialOf, AudioEngine } from '../src/audio.js';

test('materialOf 涵蓋所有方塊且分類正確', () => {
  const valid = new Set(['dirt', 'stone', 'wood', 'sand', 'glass', 'leaves', 'snow', 'metal', 'fabric']);
  for (const blk of BLOCKS) {
    assert.ok(valid.has(materialOf(blk.id)), `${blk.key} 材質無效`);
  }
  assert.equal(materialOf(B.Grass), 'dirt');
  assert.equal(materialOf(B.Planks), 'wood');
  assert.equal(materialOf(B.Sand), 'sand');
  assert.equal(materialOf(B.Glass), 'glass');
  assert.equal(materialOf(B.Leaves), 'leaves');
  assert.equal(materialOf(B.Snow), 'snow');
  assert.equal(materialOf(B.Cobblestone), 'stone');
  assert.equal(materialOf(B.GlowCrystal), 'glass');
  assert.equal(materialOf(B.BirchLog), 'wood');
  assert.equal(materialOf(B.CherryLeaves), 'leaves');
  assert.equal(materialOf(B.DeepSlate), 'stone');
});

test('AudioEngine 在無 AudioContext 的 Node 環境可安全呼叫不拋錯', () => {
  const a = new AudioEngine(0.5);
  assert.equal(a.unlock(), false);
  a.setVolume(0.8);
  assert.equal(a.volume, 0.8);
  a.setVolume(5);
  assert.equal(a.volume, 1);
  a.playBreak(B.Stone);
  a.playPlace(B.Log);
  a.playStep(B.Grass);
  a.playSplash();
  a.updateAmbient(0.016, true, 0.3);
});
