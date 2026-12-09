// 統一多關節體素骨骼樹與單幀批次幾何建置器（純邏輯，不碰 DOM）。

export const ANIM_STATES = Object.freeze([
  'idle',
  'walk',
  'run',
  'jump',
  'swim',
  'attack',
  'cast',
  'sleep',
  'glide',
]);

const BOX_FACES = Object.freeze([
  { shade: 0.82, c: [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]] },     // +X
  { shade: 0.70, c: [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]] }, // -X
  { shade: 1.00, c: [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]] },     // +Y
  { shade: 0.58, c: [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]] }, // -Y
  { shade: 0.88, c: [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]] },     // +Z
  { shade: 0.76, c: [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]] }, // -Z
]);

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

function normVec3(v, fb = [0, 0, 0]) {
  if (!Array.isArray(v) || v.length < 3) return fb;
  return [Number(v[0]) || 0, Number(v[1]) || 0, Number(v[2]) || 0];
}

export function createRig(spec) {
  const rawBones = Array.isArray(spec) ? spec : (Array.isArray(spec?.bones) ? spec.bones : []);
  const id = typeof spec?.id === 'string' ? spec.id : 'custom';
  const byId = {};
  const normalized = [];

  for (const b of rawBones) {
    if (!b || typeof b.id !== 'string' || !b.id) continue;
    const node = Object.freeze({
      id: b.id,
      parent: typeof b.parent === 'string' && b.parent ? b.parent : null,
      pivot: Object.freeze(normVec3(b.pivot, [0, 0, 0])),
      size: Object.freeze(normVec3(b.size, [0.4, 0.4, 0.4])),
      offset: Object.freeze(normVec3(b.offset, [0, 0, 0])),
      colorKey: typeof b.colorKey === 'string' ? b.colorKey : 'body',
      heldSlot: b.heldSlot ?? null,
    });
    byId[node.id] = node;
    normalized.push(node);
  }

  // 拓撲排序：確保父骨骼永遠先於子骨骼計算，並檢查無循環參考
  const ordered = [];
  const state = new Map();
  function visit(node, stack) {
    const st = state.get(node.id);
    if (st === 'done') return;
    if (st === 'visiting') {
      throw new Error(`Rig ${id} 存在循環骨骼：${[...stack, node.id].join(' -> ')}`);
    }
    state.set(node.id, 'visiting');
    if (node.parent && byId[node.parent]) {
      visit(byId[node.parent], [...stack, node.id]);
    }
    state.set(node.id, 'done');
    ordered.push(node);
  }
  for (const node of normalized) visit(node, []);

  return Object.freeze({
    id,
    bones: Object.freeze(ordered),
    byId: Object.freeze(byId),
  });
}

export const RIG_PRESETS = Object.freeze({
  humanoid: createRig({
    id: 'humanoid',
    bones: [
      { id: 'torso', parent: null, pivot: [0, 0.95, 0], size: [0.56, 0.72, 0.30], offset: [0, 0.10, 0], colorKey: 'body' },
      { id: 'head', parent: 'torso', pivot: [0, 0.48, 0], size: [0.46, 0.46, 0.46], offset: [0, 0.24, 0], colorKey: 'head' },
      { id: 'armL', parent: 'torso', pivot: [-0.38, 0.40, 0], size: [0.20, 0.66, 0.20], offset: [0, -0.26, 0], colorKey: 'limb' },
      { id: 'armR', parent: 'torso', pivot: [0.38, 0.40, 0], size: [0.20, 0.66, 0.20], offset: [0, -0.26, 0], colorKey: 'limb', heldSlot: 'mainHand' },
      { id: 'legL', parent: 'torso', pivot: [-0.15, -0.26, 0], size: [0.22, 0.68, 0.24], offset: [0, -0.34, 0], colorKey: 'limb' },
      { id: 'legR', parent: 'torso', pivot: [0.15, -0.26, 0], size: [0.22, 0.68, 0.24], offset: [0, -0.34, 0], colorKey: 'limb' },
    ],
  }),
  quadruped: createRig({
    id: 'quadruped',
    bones: [
      { id: 'body', parent: null, pivot: [0, 0.72, 0], size: [0.54, 0.48, 0.96], offset: [0, 0.04, 0], colorKey: 'body' },
      { id: 'head', parent: 'body', pivot: [0, 0.22, -0.46], size: [0.38, 0.36, 0.40], offset: [0, 0.14, -0.18], colorKey: 'head' },
      { id: 'hornL', parent: 'head', pivot: [-0.12, 0.32, -0.02], size: [0.08, 0.28, 0.08], offset: [-0.04, 0.12, 0.02], colorKey: 'accent' },
      { id: 'hornR', parent: 'head', pivot: [0.12, 0.32, -0.02], size: [0.08, 0.28, 0.08], offset: [0.04, 0.12, 0.02], colorKey: 'accent' },
      { id: 'legFL', parent: 'body', pivot: [-0.18, -0.18, -0.34], size: [0.16, 0.54, 0.16], offset: [0, -0.27, 0], colorKey: 'limb' },
      { id: 'legFR', parent: 'body', pivot: [0.18, -0.18, -0.34], size: [0.16, 0.54, 0.16], offset: [0, -0.27, 0], colorKey: 'limb' },
      { id: 'legBL', parent: 'body', pivot: [-0.18, -0.18, 0.34], size: [0.16, 0.54, 0.16], offset: [0, -0.27, 0], colorKey: 'limb' },
      { id: 'legBR', parent: 'body', pivot: [0.18, -0.18, 0.34], size: [0.16, 0.54, 0.16], offset: [0, -0.27, 0], colorKey: 'limb' },
      { id: 'tail', parent: 'body', pivot: [0, 0.14, 0.48], size: [0.12, 0.14, 0.28], offset: [0, -0.04, 0.12], colorKey: 'accent' },
    ],
  }),
  frog: createRig({
    id: 'frog',
    bones: [
      { id: 'body', parent: null, pivot: [0, 0.22, 0], size: [0.46, 0.26, 0.48], offset: [0, 0, 0], colorKey: 'body' },
      { id: 'head', parent: 'body', pivot: [0, 0.12, -0.16], size: [0.38, 0.18, 0.24], offset: [0, 0.06, -0.08], colorKey: 'head' },
      { id: 'eyeL', parent: 'head', pivot: [-0.12, 0.14, -0.08], size: [0.10, 0.10, 0.10], offset: [0, 0.02, 0], colorKey: 'eye' },
      { id: 'eyeR', parent: 'head', pivot: [0.12, 0.14, -0.08], size: [0.10, 0.10, 0.10], offset: [0, 0.02, 0], colorKey: 'eye' },
      { id: 'legFL', parent: 'body', pivot: [-0.20, -0.06, -0.14], size: [0.10, 0.20, 0.10], offset: [0, -0.08, -0.04], colorKey: 'limb' },
      { id: 'legFR', parent: 'body', pivot: [0.20, -0.06, -0.14], size: [0.10, 0.20, 0.10], offset: [0, -0.08, -0.04], colorKey: 'limb' },
      { id: 'legBL', parent: 'body', pivot: [-0.22, -0.04, 0.16], size: [0.14, 0.18, 0.28], offset: [-0.04, -0.06, 0.06], colorKey: 'limb' },
      { id: 'legBR', parent: 'body', pivot: [0.22, -0.04, 0.16], size: [0.14, 0.18, 0.28], offset: [0.04, -0.06, 0.06], colorKey: 'limb' },
    ],
  }),
  wing_quadruped: createRig({
    id: 'wing_quadruped',
    bones: [
      { id: 'body', parent: null, pivot: [0, 0.85, 0], size: [0.58, 0.52, 1.08], offset: [0, 0, 0], colorKey: 'body' },
      { id: 'head', parent: 'body', pivot: [0, 0.30, -0.50], size: [0.36, 0.36, 0.44], offset: [0, 0.18, -0.18], colorKey: 'head' },
      { id: 'wingL', parent: 'body', pivot: [-0.28, 0.24, -0.08], size: [0.96, 0.08, 0.56], offset: [-0.48, 0.02, 0.08], colorKey: 'accent' },
      { id: 'wingR', parent: 'body', pivot: [0.28, 0.24, -0.08], size: [0.96, 0.08, 0.56], offset: [0.48, 0.02, 0.08], colorKey: 'accent' },
      { id: 'legFL', parent: 'body', pivot: [-0.20, -0.22, -0.38], size: [0.16, 0.62, 0.16], offset: [0, -0.31, 0], colorKey: 'limb' },
      { id: 'legFR', parent: 'body', pivot: [0.20, -0.22, -0.38], size: [0.16, 0.62, 0.16], offset: [0, -0.31, 0], colorKey: 'limb' },
      { id: 'legBL', parent: 'body', pivot: [-0.20, -0.22, 0.38], size: [0.16, 0.62, 0.16], offset: [0, -0.31, 0], colorKey: 'limb' },
      { id: 'legBR', parent: 'body', pivot: [0.20, -0.22, 0.38], size: [0.16, 0.62, 0.16], offset: [0, -0.31, 0], colorKey: 'limb' },
      { id: 'tail', parent: 'body', pivot: [0, 0.12, 0.54], size: [0.14, 0.14, 0.44], offset: [0, -0.06, 0.20], colorKey: 'accent' },
    ],
  }),
  avian: createRig({
    id: 'avian',
    bones: [
      { id: 'body', parent: null, pivot: [0, 0.45, 0], size: [0.34, 0.30, 0.52], offset: [0, 0, 0], colorKey: 'body' },
      { id: 'head', parent: 'body', pivot: [0, 0.16, -0.22], size: [0.24, 0.24, 0.26], offset: [0, 0.10, -0.10], colorKey: 'head' },
      { id: 'wingL', parent: 'body', pivot: [-0.18, 0.10, -0.04], size: [0.58, 0.06, 0.34], offset: [-0.29, 0, 0.04], colorKey: 'accent' },
      { id: 'wingR', parent: 'body', pivot: [0.18, 0.10, -0.04], size: [0.58, 0.06, 0.34], offset: [0.29, 0, 0.04], colorKey: 'accent' },
      { id: 'tail', parent: 'body', pivot: [0, 0.04, 0.26], size: [0.24, 0.06, 0.32], offset: [0, 0, 0.16], colorKey: 'accent' },
      { id: 'legL', parent: 'body', pivot: [-0.09, -0.14, 0.04], size: [0.06, 0.24, 0.06], offset: [0, -0.12, 0], colorKey: 'limb' },
      { id: 'legR', parent: 'body', pivot: [0.09, -0.14, 0.04], size: [0.06, 0.24, 0.06], offset: [0, -0.12, 0], colorKey: 'limb' },
    ],
  }),
  aquatic: createRig({
    id: 'aquatic',
    bones: [
      { id: 'body', parent: null, pivot: [0, 0.45, 0], size: [0.46, 0.44, 0.92], offset: [0, 0, 0], colorKey: 'body' },
      { id: 'head', parent: 'body', pivot: [0, 0.02, -0.46], size: [0.40, 0.38, 0.38], offset: [0, 0, -0.16], colorKey: 'head' },
      { id: 'finL', parent: 'body', pivot: [-0.24, -0.04, -0.10], size: [0.36, 0.06, 0.24], offset: [-0.18, 0, 0.06], colorKey: 'accent' },
      { id: 'finR', parent: 'body', pivot: [0.24, -0.04, -0.10], size: [0.36, 0.06, 0.24], offset: [0.18, 0, 0.06], colorKey: 'accent' },
      { id: 'tail', parent: 'body', pivot: [0, 0, 0.46], size: [0.18, 0.32, 0.44], offset: [0, 0, 0.22], colorKey: 'accent' },
    ],
  }),
  golem: createRig({
    id: 'golem',
    bones: [
      { id: 'torso', parent: null, pivot: [0, 1.15, 0], size: [0.96, 0.92, 0.62], offset: [0, 0.12, 0], colorKey: 'body' },
      { id: 'head', parent: 'torso', pivot: [0, 0.62, -0.06], size: [0.54, 0.48, 0.50], offset: [0, 0.24, -0.04], colorKey: 'head' },
      { id: 'core', parent: 'torso', pivot: [0, 0.14, -0.32], size: [0.34, 0.34, 0.14], offset: [0, 0, -0.04], colorKey: 'accent' },
      { id: 'armL', parent: 'torso', pivot: [-0.64, 0.46, 0], size: [0.32, 1.08, 0.34], offset: [0, -0.46, 0], colorKey: 'limb' },
      { id: 'armR', parent: 'torso', pivot: [0.64, 0.46, 0], size: [0.32, 1.08, 0.34], offset: [0, -0.46, 0], colorKey: 'limb', heldSlot: 'mainHand' },
      { id: 'legL', parent: 'torso', pivot: [-0.26, -0.34, 0], size: [0.34, 0.78, 0.36], offset: [0, -0.39, 0], colorKey: 'limb' },
      { id: 'legR', parent: 'torso', pivot: [0.26, -0.34, 0], size: [0.34, 0.78, 0.36], offset: [0, -0.39, 0], colorKey: 'limb' },
    ],
  }),
  beetle: createRig({
    id: 'beetle',
    bones: [
      { id: 'body', parent: null, pivot: [0, 0.34, 0], size: [0.66, 0.36, 0.82], offset: [0, 0, 0], colorKey: 'body' },
      { id: 'head', parent: 'body', pivot: [0, 0.02, -0.40], size: [0.40, 0.24, 0.32], offset: [0, 0, -0.14], colorKey: 'head' },
      { id: 'legFL', parent: 'body', pivot: [-0.32, -0.10, -0.24], size: [0.28, 0.12, 0.12], offset: [-0.14, -0.10, 0], colorKey: 'limb' },
      { id: 'legFR', parent: 'body', pivot: [0.32, -0.10, -0.24], size: [0.28, 0.12, 0.12], offset: [0.14, -0.10, 0], colorKey: 'limb' },
      { id: 'legML', parent: 'body', pivot: [-0.32, -0.10, 0], size: [0.28, 0.12, 0.12], offset: [-0.14, -0.10, 0], colorKey: 'limb' },
      { id: 'legMR', parent: 'body', pivot: [0.32, -0.10, 0], size: [0.28, 0.12, 0.12], offset: [0.14, -0.10, 0], colorKey: 'limb' },
      { id: 'legBL', parent: 'body', pivot: [-0.32, -0.10, 0.24], size: [0.28, 0.12, 0.12], offset: [-0.14, -0.10, 0], colorKey: 'limb' },
      { id: 'legBR', parent: 'body', pivot: [0.32, -0.10, 0.24], size: [0.28, 0.12, 0.12], offset: [0.14, -0.10, 0], colorKey: 'limb' },
    ],
  }),
  weaver: createRig({
    id: 'weaver',
    bones: [
      { id: 'torso', parent: null, pivot: [0, 1.45, 0], size: [0.84, 1.06, 0.58], offset: [0, 0, 0], colorKey: 'body' },
      { id: 'head', parent: 'torso', pivot: [0, 0.66, 0], size: [0.46, 0.52, 0.46], offset: [0, 0.26, 0], colorKey: 'head' },
      { id: 'crown', parent: 'head', pivot: [0, 0.54, 0], size: [0.62, 0.18, 0.62], offset: [0, 0.10, 0], colorKey: 'accent' },
      { id: 'armL', parent: 'torso', pivot: [-0.56, 0.42, 0], size: [0.24, 0.96, 0.24], offset: [0, -0.44, 0], colorKey: 'limb' },
      { id: 'armR', parent: 'torso', pivot: [0.56, 0.42, 0], size: [0.24, 0.96, 0.24], offset: [0, -0.44, 0], colorKey: 'limb', heldSlot: 'mainHand' },
      { id: 'wingL', parent: 'torso', pivot: [-0.28, 0.34, 0.28], size: [1.18, 0.10, 0.44], offset: [-0.58, 0.14, 0.16], colorKey: 'accent' },
      { id: 'wingR', parent: 'torso', pivot: [0.28, 0.34, 0.28], size: [1.18, 0.10, 0.44], offset: [0.58, 0.14, 0.16], colorKey: 'accent' },
      { id: 'tail', parent: 'torso', pivot: [0, -0.54, 0], size: [0.52, 0.68, 0.42], offset: [0, -0.34, 0], colorKey: 'accent' },
    ],
  }),
});

export function sampleAnimationPose(rigId, animState = 'idle', phase = 0, aimYaw = 0, aimPitch = 0) {
  const t = Number.isFinite(phase) ? phase : 0;
  const yaw = Math.max(-0.95, Math.min(0.95, Number(aimYaw) || 0));
  const pitch = Math.max(-0.75, Math.min(0.75, Number(aimPitch) || 0));
  const s = Math.sin(t);
  const c = Math.cos(t);

  const pose = {
    torso: [0, 0, 0],
    body: [0, 0, 0],
    head: [pitch, yaw, 0],
    armL: [0, 0, 0],
    armR: [0, 0, 0],
    legL: [0, 0, 0],
    legR: [0, 0, 0],
    legFL: [0, 0, 0],
    legFR: [0, 0, 0],
    legML: [0, 0, 0],
    legMR: [0, 0, 0],
    legBL: [0, 0, 0],
    legBR: [0, 0, 0],
    wingL: [0, 0, 0],
    wingR: [0, 0, 0],
    finL: [0, 0, 0],
    finR: [0, 0, 0],
    tail: [0, 0, 0],
    core: [0, 0, 0],
    crown: [0, 0, 0],
  };

  if (animState === 'walk') {
    const swing = s * 0.55;
    pose.legL = [swing, 0, 0];
    pose.legR = [-swing, 0, 0];
    pose.armL = [-swing * 0.8, 0, 0];
    pose.armR = [swing * 0.8, 0, 0];
    pose.legFL = [swing * 0.9, 0, 0];
    pose.legFR = [-swing * 0.9, 0, 0];
    pose.legML = [-swing * 0.8, 0, 0];
    pose.legMR = [swing * 0.8, 0, 0];
    pose.legBL = [-swing * 0.9, 0, 0];
    pose.legBR = [swing * 0.9, 0, 0];
    pose.wingL = [0, 0, s * 0.42];
    pose.wingR = [0, 0, -s * 0.42];
    pose.tail = [s * 0.12, c * 0.22, 0];
    pose.body = [Math.abs(s) * 0.05, 0, c * 0.04];
  } else if (animState === 'run') {
    const swing = Math.sin(t * 1.6) * 0.95;
    pose.torso = [0.14, 0, 0];
    pose.body = [0.12, 0, Math.cos(t * 1.6) * 0.07];
    pose.legL = [swing, 0, 0];
    pose.legR = [-swing, 0, 0];
    pose.armL = [-swing, 0, 0];
    pose.armR = [swing, 0, 0];
    pose.legFL = [swing, 0, 0];
    pose.legFR = [swing * 0.85, 0, 0];
    pose.legML = [-swing * 0.85, 0, 0];
    pose.legMR = [swing * 0.85, 0, 0];
    pose.legBL = [-swing, 0, 0];
    pose.legBR = [-swing * 0.85, 0, 0];
    pose.wingL = [0, 0, Math.sin(t * 2.2) * 0.65];
    pose.wingR = [0, 0, -Math.sin(t * 2.2) * 0.65];
  } else if (animState === 'jump') {
    pose.legL = [-0.45, 0, 0];
    pose.legR = [0.35, 0, 0];
    pose.armL = [-0.65, 0, -0.35];
    pose.armR = [-0.65, 0, 0.35];
    pose.legFL = [-0.50, 0, 0];
    pose.legFR = [-0.50, 0, 0];
    pose.legBL = [0.60, 0, 0];
    pose.legBR = [0.60, 0, 0];
    pose.wingL = [0, 0, 0.52];
    pose.wingR = [0, 0, -0.52];
  } else if (animState === 'swim') {
    pose.body = [0.18, s * 0.14, 0];
    pose.finL = [0, s * 0.36, s * 0.25];
    pose.finR = [0, -s * 0.36, -s * 0.25];
    pose.tail = [0, Math.sin(t * 1.8) * 0.58, 0];
    pose.legL = [s * 0.55, 0, 0];
    pose.legR = [-s * 0.55, 0, 0];
    pose.armL = [-0.8 + s * 0.4, 0, -0.25];
    pose.armR = [-0.8 - s * 0.4, 0, 0.25];
  } else if (animState === 'attack') {
    const strike = Math.sin(Math.min(Math.PI, (t % Math.PI)));
    pose.torso = [0.16 * strike, -0.28 * strike, 0];
    pose.armR = [-1.45 * strike, 0, 0.22 * strike];
    pose.armL = [-0.35 * strike, 0, -0.25];
    pose.head = [pitch - 0.12 * strike, yaw, 0];
    pose.body = [0.18 * strike, 0, 0];
  } else if (animState === 'cast') {
    pose.armL = [-1.15, 0, -0.45 + s * 0.18];
    pose.armR = [-1.15, 0, 0.45 - s * 0.18];
    pose.crown = [0, t * 1.2, 0];
    pose.core = [0, 0, t * 0.8];
    pose.wingL = [0, 0, 0.40 + s * 0.25];
    pose.wingR = [0, 0, -0.40 - s * 0.25];
  } else if (animState === 'sleep') {
    pose.body = [0, 0, Math.PI * 0.42];
    pose.torso = [Math.PI * 0.45, 0, 0];
    pose.head = [0.22, 0.28, 0];
    pose.wingL = [0, 0, -0.35];
    pose.wingR = [0, 0, 0.35];
  } else if (animState === 'glide') {
    pose.wingL = [0, 0, 0.16 + s * 0.12];
    pose.wingR = [0, 0, -0.16 - s * 0.12];
    pose.armL = [0, 0, -1.25];
    pose.armR = [0, 0, 1.25];
    pose.body = [0.08, 0, c * 0.06];
    pose.tail = [-0.14, 0, 0];
  } else {
    // idle 呼吸微動
    pose.torso = [s * 0.03, 0, 0];
    pose.body = [s * 0.02, 0, 0];
    pose.armL = [s * 0.05, 0, -0.06];
    pose.armR = [-s * 0.05, 0, 0.06];
    pose.wingL = [0, 0, 0.14 + s * 0.08];
    pose.wingR = [0, 0, -0.14 - s * 0.08];
    pose.tail = [0, s * 0.14, 0];
    pose.core = [0, 0, t * 0.3];
  }

  if (rigId === 'frog' && (animState === 'walk' || animState === 'run' || animState === 'jump')) {
    pose.legBL = [0.45 + s * 0.45, 0, 0];
    pose.legBR = [0.45 + s * 0.45, 0, 0];
  }

  return pose;
}

// 建置右手局部變換矩陣（欄優先 4×4：T * Ry * Rx * Rz * S，純旋轉時 det === +1）
function makeLocalMatrix(tx, ty, tz, rx, ry, rz, scale = 1) {
  const cx = Math.cos(rx), sx = Math.sin(rx);
  const cy = Math.cos(ry), sy = Math.sin(ry);
  const cz = Math.cos(rz), sz = Math.sin(rz);

  // R = Ry * Rx * Rz
  const r00 = cy * cz + sy * sx * sz;
  const r10 = cx * sz;
  const r20 = -sy * cz + cy * sx * sz;

  const r01 = -cy * sz + sy * sx * cz;
  const r11 = cx * cz;
  const r21 = sy * sz + cy * sx * cz;

  const r02 = sy * cx;
  const r12 = -sx;
  const r22 = cy * cx;

  const m = new Float32Array(16);
  m[0] = r00 * scale; m[1] = r10 * scale; m[2] = r20 * scale; m[3] = 0;
  m[4] = r01 * scale; m[5] = r11 * scale; m[6] = r21 * scale; m[7] = 0;
  m[8] = r02 * scale; m[9] = r12 * scale; m[10] = r22 * scale; m[11] = 0;
  m[12] = tx; m[13] = ty; m[14] = tz; m[15] = 1;
  return m;
}

function mulMat4(a, b) {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    const c4 = c * 4;
    const b0 = b[c4], b1 = b[c4 + 1], b2 = b[c4 + 2], b3 = b[c4 + 3];
    out[c4]     = a[0] * b0 + a[4] * b1 + a[8]  * b2 + a[12] * b3;
    out[c4 + 1] = a[1] * b0 + a[5] * b1 + a[9]  * b2 + a[13] * b3;
    out[c4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
    out[c4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
  }
  return out;
}

export function computeBoneWorldMatrices(rig, pose = {}, rootPos = { x: 0, y: 0, z: 0 }, rootYaw = 0, scale = 1) {
  const rigObj = typeof rig === 'string'
    ? (RIG_PRESETS[rig] ?? RIG_PRESETS.quadruped)
    : (Array.isArray(rig?.bones) ? rig : createRig(rig));
  const rx = Number(rootPos?.x) || 0;
  const ry = Number(rootPos?.y) || 0;
  const rz = Number(rootPos?.z) || 0;
  const rootMat = makeLocalMatrix(rx, ry, rz, 0, Number(rootYaw) || 0, 0, Number(scale) || 1);

  const out = {};
  for (const bone of rigObj.bones) {
    const rot = pose?.[bone.id];
    const bx = Array.isArray(rot) ? (Number(rot[0]) || 0) : 0;
    const by = Array.isArray(rot) ? (Number(rot[1]) || 0) : 0;
    const bz = Array.isArray(rot) ? (Number(rot[2]) || 0) : 0;
    const local = makeLocalMatrix(bone.pivot[0], bone.pivot[1], bone.pivot[2], bx, by, bz, 1);
    const parentMat = bone.parent && out[bone.parent] ? out[bone.parent] : rootMat;
    out[bone.id] = mulMat4(parentMat, local);
  }
  return out;
}

function pushTransformedBox(posArr, colArr, m, offset, size, rgb) {
  const cx = m[12] + m[0] * offset[0] + m[4] * offset[1] + m[8] * offset[2];
  const cy = m[13] + m[1] * offset[0] + m[5] * offset[1] + m[9] * offset[2];
  const cz = m[14] + m[2] * offset[0] + m[6] * offset[1] + m[10] * offset[2];

  const rx = m[0], ry = m[1], rz = m[2];
  const ux = m[4], uy = m[5], uz = m[6];
  const bx = m[8], by = m[9], bz = m[10];

  const hx = size[0] * 0.5;
  const hy = size[1] * 0.5;
  const hz = size[2] * 0.5;

  const r0 = rgb[0], g0 = rgb[1], b0 = rgb[2];
  for (let f = 0; f < 6; f++) {
    const face = BOX_FACES[f];
    const c = face.c;
    const s = face.shade;
    const r = clamp01(r0 * s), g = clamp01(g0 * s), b = clamp01(b0 * s);

    const lx0 = c[0][0] * hx, ly0 = c[0][1] * hy, lz0 = c[0][2] * hz;
    const lx1 = c[1][0] * hx, ly1 = c[1][1] * hy, lz1 = c[1][2] * hz;
    const lx2 = c[2][0] * hx, ly2 = c[2][1] * hy, lz2 = c[2][2] * hz;
    const lx3 = c[3][0] * hx, ly3 = c[3][1] * hy, lz3 = c[3][2] * hz;

    const x0 = cx + rx * lx0 + ux * ly0 + bx * lz0;
    const y0 = cy + ry * lx0 + uy * ly0 + by * lz0;
    const z0 = cz + rz * lx0 + uz * ly0 + bz * lz0;

    const x1 = cx + rx * lx1 + ux * ly1 + bx * lz1;
    const y1 = cy + ry * lx1 + uy * ly1 + by * lz1;
    const z1 = cz + rz * lx1 + uz * ly1 + bz * lz1;

    const x2 = cx + rx * lx2 + ux * ly2 + bx * lz2;
    const y2 = cy + ry * lx2 + uy * ly2 + by * lz2;
    const z2 = cz + rz * lx2 + uz * ly2 + bz * lz2;

    const x3 = cx + rx * lx3 + ux * ly3 + bx * lz3;
    const y3 = cy + ry * lx3 + uy * ly3 + by * lz3;
    const z3 = cz + rz * lx3 + uz * ly3 + bz * lz3;

    posArr.push(
      x0, y0, z0, x1, y1, z1, x2, y2, z2,
      x0, y0, z0, x2, y2, z2, x3, y3, z3,
    );
    colArr.push(
      r, g, b, r, g, b, r, g, b,
      r, g, b, r, g, b, r, g, b,
    );
  }
}

export function appendRigGeometry(posArr, colArr, rig, pose, rootPos, rootYaw = 0, scale = 1, palette = {}, tintRgb = null) {
  const rigObj = typeof rig === 'string'
    ? (RIG_PRESETS[rig] ?? RIG_PRESETS.quadruped)
    : (Array.isArray(rig?.bones) ? rig : createRig(rig));
  const mats = computeBoneWorldMatrices(rigObj, pose, rootPos, rootYaw, scale);
  const tintBlend = Array.isArray(tintRgb) ? (typeof tintRgb[3] === 'number' ? tintRgb[3] : 0.65) : 0;

  for (const bone of rigObj.bones) {
    const m = mats[bone.id];
    if (!m) continue;
    const base = palette?.[bone.colorKey] ?? palette?.body ?? [0.76, 0.80, 0.84];
    let rgb = [clamp01(base[0]), clamp01(base[1]), clamp01(base[2])];
    if (tintBlend > 0) {
      rgb = [
        clamp01(rgb[0] * (1 - tintBlend) + (Number(tintRgb[0]) || 0) * tintBlend),
        clamp01(rgb[1] * (1 - tintBlend) + (Number(tintRgb[1]) || 0) * tintBlend),
        clamp01(rgb[2] * (1 - tintBlend) + (Number(tintRgb[2]) || 0) * tintBlend),
      ];
    }
    pushTransformedBox(posArr, colArr, m, bone.offset, bone.size, rgb);
  }
}
