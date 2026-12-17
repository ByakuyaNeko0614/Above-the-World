import test from 'node:test';
import assert from 'node:assert/strict';
import { SIZE, HEIGHT, B, index } from '../src/constants.js';
import { World } from '../src/world.js';
import { Player, collectPlayerBoxes, resolvePlayerOverlap, BODY } from '../src/physics.js';
import { buildMainShaders, buildShadowShaders, SHADER_PRESETS } from '../src/shaders.js';
import {
  HAIR_STYLES,
  CLOAK_STYLES,
  PLAYER_SKIN_PRESETS,
  normalizePlayerSkin,
  skinFromId,
  skinToRigPalette,
  skinToOverlayBoxes,
  packSkin,
  unpackSkin,
} from '../src/skins.js';
import {
  MSG,
  encodePlayerStateBinary,
  decodePlayerStateBinary,
  extractChunkDelta,
  chunkDeltaByteSize,
  applyChunkDelta,
  validateBlockOp,
  compressSDPCode,
  decompressSDPCode,
} from '../src/protocol.js';
import {
  createMockNetwork,
  MultiplayerSession,
  RemotePlayerInterpolator,
  buildHeldItemDescriptor,
  buildRemotePlayersGeometry,
  buildLocalPlayerShadowGeometry,
  buildPlayerShadowDecals,
  getRemotePlayerCollisionBoxes,
  getRemotePlayerMinimapMarkers,
  projectNameplates,
} from '../src/net.js';
import { deserialize } from '../src/save.js';

function flatWorld(floorY = 10, seed = 101) {
  const w = new World(seed);
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      const blocks = new Uint8Array(SIZE * SIZE * HEIGHT);
      for (let z = 0; z < SIZE; z++) {
        for (let x = 0; x < SIZE; x++) {
          blocks[index(x, 0, z)] = B.Bedrock;
          for (let y = 1; y <= floorY; y++) blocks[index(x, y, z)] = B.Stone;
        }
      }
      w.chunks.set(`${dx},${dz}`, { cx: dx, cz: dz, blocks });
    }
  }
  return w;
}

test('Phase 21 獨立皮膚系統：8 套預設、決定性ID配色、立體髮型／披風幾何與編碼 roundtrip', () => {
  assert.equal(PLAYER_SKIN_PRESETS.length, 8);
  assert.ok(HAIR_STYLES.length >= 6);
  assert.ok(CLOAK_STYLES.length >= 5);

  const s1 = skinFromId('Alice');
  const s2 = skinFromId('Bob');
  const s3 = skinFromId('Charlie');
  assert.notDeepEqual(s1, s2);
  assert.notDeepEqual(s2, s3);

  const custom = normalizePlayerSkin({
    preset: 'aether_pilot',
    hairStyle: 'crown',
    cloakStyle: 'wings',
    shirtColor: '#11aa88',
    hairColor: 'not-a-hex',
  });
  assert.equal(custom.shirtColor, '#11aa88');
  assert.equal(custom.hairColor, PLAYER_SKIN_PRESETS.find(p => p.id === 'aether_pilot').hairColor);
  assert.deepEqual(unpackSkin(packSkin(custom)), custom);

  const palA = skinToRigPalette(PLAYER_SKIN_PRESETS[0]);
  const palB = skinToRigPalette(PLAYER_SKIN_PRESETS[1]);
  assert.notDeepEqual(palA.body, palB.body);

  const ovCrown = skinToOverlayBoxes({ ...PLAYER_SKIN_PRESETS[0], hairStyle: 'crown', cloakStyle: 'wings' });
  const ovNone = skinToOverlayBoxes({ ...PLAYER_SKIN_PRESETS[0], hairStyle: 'short', cloakStyle: 'none' });
  assert.ok(ovCrown.head.length > ovNone.head.length);
  assert.ok(ovCrown.torso.length > ovNone.torso.length);

  // Different skins produce visibly distinct 3D vertex colors & geometry counts
  const gA = buildRemotePlayersGeometry([{ id: 'a', dim: 'overworld', x: 2, y: 11, z: 2, yaw: 0, skin: custom }], 'overworld', 0);
  const gB = buildRemotePlayersGeometry([{ id: 'b', dim: 'overworld', x: 2, y: 11, z: 2, yaw: 0, skin: PLAYER_SKIN_PRESETS[2] }], 'overworld', 0);
  assert.ok(gA.positions.length > 0 && gB.positions.length > 0);
  assert.notEqual(gA.positions.length, gB.positions.length);
  assert.notDeepEqual([...gA.colors.slice(0, 12)], [...gB.colors.slice(0, 12)]);

  const brickHeld = buildHeldItemDescriptor(B.Bricks);
  const grassHeld = buildHeldItemDescriptor(B.Grass);
  assert.equal(brickHeld.kind, 'block');
  assert.ok(brickHeld.color[0] > 0.6 && brickHeld.color[0] > brickHeld.color[2], '紅磚手持色應為紅磚本色而非灰色預設');
  assert.notDeepEqual(brickHeld.color, grassHeld.color);
});

test('Phase 21 玩家對玩家碰撞：水平阻擋、踩頭站立、重疊推離不卡牆、旁觀者無視碰撞', () => {
  const w = flatWorld(10);
  const remotePeers = [
    { id: 'p2', dim: 'overworld', mode: 'survival', x: 4.5, y: 11, z: 4.5, crouching: false },
    { id: 'p3_spec', dim: 'overworld', mode: 'spectator', x: 8.5, y: 11, z: 4.5, crouching: false },
  ];
  const boxes = getRemotePlayerCollisionBoxes(remotePeers, 'overworld');
  assert.equal(boxes.length, 1, '旁觀者不應產生碰撞箱');

  const p = new Player();
  p.pos = { x: 3.5, y: 11, z: 4.5 };
  p.grounded = true;
  const keys = new Set(['KeyD']); // 朝 +X 向 p2 (x=4.5) 移動
  for (let i = 0; i < 30; i++) {
    p.step(w, 1 / 60, keys, { solidBoxes: boxes });
  }
  // WIDTH = 0.30, p2 left edge = 4.2, so p.pos.x <= 3.90
  assert.ok(p.pos.x <= 3.91, `應被遠端玩家碰撞箱阻擋，實際 x=${p.pos.x}`);

  // 踩在另一位玩家頭頂上可穩定站立 (p2 top = 11 + BODY = 12.72)
  const pTop = new Player();
  pTop.pos = { x: 4.5, y: 11 + BODY + 0.05, z: 4.5 };
  for (let i = 0; i < 20; i++) {
    pTop.step(w, 1 / 60, new Set(), { solidBoxes: boxes });
  }
  assert.equal(pTop.grounded, true);
  assert.ok(Math.abs(pTop.pos.y - (11 + BODY)) < 0.02, `應站在另一位玩家頭頂，實際 y=${pTop.pos.y}`);

  // 相同位置出生應平滑推離，且不可推進實心方塊
  w.set(3, 11, 4, B.Stone);
  w.set(3, 12, 4, B.Stone);
  const pOverlap = new Player();
  pOverlap.pos = { x: 4.5, y: 11, z: 4.5 };
  for (let i = 0; i < 20; i++) {
    resolvePlayerOverlap(w, pOverlap, remotePeers, 'overworld', 1 / 60, false);
  }
  assert.ok(Math.hypot(pOverlap.pos.x - 4.5, pOverlap.pos.z - 4.5) >= 0.45, '重疊玩家應互相推離');
  assert.ok(pOverlap.pos.x >= 4.0, '推離時不可穿入左側牆壁');

  // 房主驗證禁止將實心方塊放在任何玩家身上
  const reject = validateBlockOp(w, { dim: 'overworld', x: 4, y: 11, z: 4, b: B.Stone }, {
    id: 'actor', dim: 'overworld', role: 'builder', mode: 'survival', pos: { x: 2.5, y: 11, z: 4.5 },
  }, remotePeers);
  assert.equal(reject.ok, false);
  assert.equal(reject.reason, 'player_overlap');
});

test('Phase 21 玩家影子：本地 3D 骨骼陰影投射、遠端玩家太陽陰影與全畫質接地接觸陰影', () => {
  const w = flatWorld(10);
  w.set(6, 11, 6, B.StoneSlab); // 半磚頂面 y = 11.5

  const localPlayer = { pos: { x: 6.5, y: 11.5, z: 6.5 }, yaw: 0.4, pitch: -0.1, crouching: false };
  const skin = PLAYER_SKIN_PRESETS[5];
  const localShadow = buildLocalPlayerShadowGeometry(localPlayer, skin, 'walk', 1.2, 0.5, 'survival', 1041);
  assert.ok(localShadow.length > 0 && localShadow.length % 9 === 0, '本地玩家應產生合法 3D 影子投射三角形');

  const specShadow = buildLocalPlayerShadowGeometry(localPlayer, skin, 'idle', 0, 0, 'spectator', 0);
  assert.equal(specShadow.length, 0, '旁觀者不應投射影子');

  const remote = [
    { id: 'r1', dim: 'overworld', mode: 'creative', x: 2.5, y: 11, z: 2.5, yaw: 0, skin: PLAYER_SKIN_PRESETS[1] },
  ];
  const decals = buildPlayerShadowDecals(w, localPlayer, remote, 'overworld', 'survival');
  assert.ok(decals.positions.length === 12 * 9 * 2, '本地與遠端兩位玩家皆應產生 12 瓣接地柔和陰影');
  // 第一位站在半磚 y=11.5 上，圓盤 y 應為 11.5 + 0.015
  assert.ok(Math.abs(decals.positions[1] - 11.515) < 0.01, `半磚上影子高度應為 11.515，實際 ${decals.positions[1]}`);

  for (const preset of SHADER_PRESETS) {
    const { fs } = buildMainShaders(preset);
    assert.ok(fs.includes('mode == 9'), `${preset} 著色器應支援 mode == 9 接地陰影`);
  }
  const sh = buildShadowShaders();
  assert.ok(sh.fs.includes('vTile >= -0.5'), '陰影著色器應讓非圖集實心玩家剪影正常寫入深度圖');
});

test('Phase 21.1 protocol.js：二進位 PLAYER_STATE (<48B)、Chunk Delta >98% 壓縮與 SDP 邀請碼編解碼', () => {
  const pkt = encodePlayerStateBinary({
    slot: 3,
    dim: 'aetheris',
    mode: 'survival',
    crouching: true,
    flying: false,
    gliding: true,
    anim: 'glide',
    x: 123.5,
    y: 88.25,
    z: -42.75,
    yaw: 1.25,
    pitch: -0.35,
    vx: 4.5,
    vy: -1.25,
    vz: -3.0,
    heldId: 1098,
    swing: 0.5,
    animPhase: 12.34,
    t: 999999,
    seq: 42,
  });
  assert.ok(pkt instanceof Uint8Array && pkt.byteLength === 44);
  const dec = decodePlayerStateBinary(pkt);
  assert.equal(dec.type, MSG.PLAYER_STATE);
  assert.equal(dec.slot, 3);
  assert.equal(dec.dim, 'aetheris');
  assert.equal(dec.mode, 'survival');
  assert.equal(dec.crouching, true);
  assert.equal(dec.gliding, true);
  assert.equal(dec.anim, 'glide');
  assert.ok(Math.abs(dec.x - 123.5) < 1e-4);
  assert.ok(Math.abs(dec.yaw - 1.25) < 0.002);
  assert.equal(dec.heldId, 1098);

  // Chunk Delta 壓縮率檢查（相對 49,152 bytes 原始區塊 >98%）
  const w = flatWorld(10);
  w.set(5, 11, 5, B.Bricks);
  w.set(6, 11, 5, B.Glass);
  w.setMeta(6, 11, 5, 1);
  const delta = extractChunkDelta(w, 'overworld', 0, 0);
  const rawBytes = SIZE * SIZE * HEIGHT; // 49152
  const deltaBytes = chunkDeltaByteSize(delta);
  assert.ok(deltaBytes < rawBytes * 0.02, `Chunk Delta (${deltaBytes}B) 應節省 >98% 頻寬 (raw=${rawBytes}B)`);

  const wDest = flatWorld(10);
  applyChunkDelta(wDest, delta);
  assert.equal(wDest.get(5, 11, 5), B.Bricks);
  assert.equal(wDest.get(6, 11, 5), B.Glass);

  const sdpCode = compressSDPCode({ type: 'offer', sdp: 'v=0\r\na=ice-ufrag:test\r\n', roomName: 'Sky', hostName: 'Lin' });
  assert.ok(sdpCode.startsWith('ATW1:'));
  const parsedSdp = decompressSDPCode(sdpCode);
  assert.equal(parsedSdp.ok, true);
  assert.equal(parsedSdp.data.roomName, 'Sky');
  assert.ok(parsedSdp.data.sdp.includes('a=ice-ufrag:test'));
});

test('Phase 21.3–21.6 模擬 3 端連線：獨立皮膚同步、方塊衝突裁決與回滾、跨維度隔離、AOI、插值、聊天路標與副本存檔', () => {
  const mockNet = createMockNetwork();
  const hostWorld = flatWorld(10, 777666);
  const clientAWorld = flatWorld(10, 1);
  const clientBWorld = flatWorld(10, 1);

  const hostState = { dim: 'overworld', mode: 'creative', x: 5.5, y: 11, z: 5.5, yaw: 0, pitch: 0, worldTime: 0.35, dayCount: 2, weather: 'rain', worldDifficulty: 'normal' };
  const hostChats = [];
  const clientAWps = [];
  let clientARejected = null;

  const host = new MultiplayerSession({
    getLocalState: () => hostState,
    onRemoteBlockOp: (op) => {
      hostWorld.setInDim(op.dim, op.x, op.y, op.z, op.b);
      hostWorld.setMetaInDim(op.dim, op.x, op.y, op.z, op.meta || 0);
    },
    onChatMessage: (pkt) => hostChats.push(pkt),
  });
  host.startHosting({
    roomName: 'Starlight Test',
    name: 'HostLin',
    skin: PLAYER_SKIN_PRESETS[0],
    world: hostWorld,
    seedText: 'star-777',
  });

  // 房主事先在世界修改兩個方塊（含跨維度 aetheris）
  hostWorld.set(7, 11, 7, B.Lantern);
  hostWorld.setInDim('aetheris', 3, 20, 3, B.AetheriumOre);

  const clientA = new MultiplayerSession({
    onWelcome: (msg) => {
      const w = new World(msg.seed >>> 0);
      w.load(0, 0);
      clientA._world = w;
    },
    onRemoteBlockOp: (op) => clientA._world.setInDim(op.dim, op.x, op.y, op.z, op.b),
    onBlockRejected: (reason) => { clientARejected = reason; },
    onWaypointShared: (pkt) => clientAWps.push(pkt.wp),
  });
  clientA.connectMockToHost(host, {
    mockNetwork: mockNet,
    localId: 'peer_A',
    name: 'Alice',
    skin: PLAYER_SKIN_PRESETS[3],
    world: clientAWorld,
  });

  const clientB = new MultiplayerSession({
    onWelcome: (msg) => {
      const w = new World(msg.seed >>> 0);
      w.load(0, 0);
      clientB._world = w;
    },
    onRemoteBlockOp: (op) => clientB._world.setInDim(op.dim, op.x, op.y, op.z, op.b),
  });
  clientB.connectMockToHost(host, {
    mockNetwork: mockNet,
    localId: 'peer_B',
    name: 'Bob',
    skin: PLAYER_SKIN_PRESETS[6],
    world: clientBWorld,
  });

  mockNet.flush();

  assert.equal(host.peerCount, 2);
  assert.equal(clientA._world.seed, 777666);
  assert.equal(clientA._world.get(7, 11, 7), B.Lantern, 'Client A 應同步取得 Host Chunk Delta 方塊');

  // 3 端皆看見彼此獨立皮膚
  const hostSeen = host.getRemotePlayers(Date.now());
  const aSeen = clientA.getRemotePlayers(Date.now());
  assert.equal(hostSeen.length, 2);
  assert.equal(aSeen.length, 2);
  assert.equal(aSeen.find(p => p.id === 'host').skin.preset, 'seiran_explorer');
  assert.equal(aSeen.find(p => p.id === 'peer_B').skin.preset, 'amber_druid');

  // Client A 與 Client B 的合法方塊操作同步；非法跨距操作被 Host 拒絕並回滾
  clientA.sendLocalState({ dim: 'overworld', x: 5.5, y: 11, z: 5.5, yaw: 0, pitch: 0 }, Date.now(), true);
  clientB.sendLocalState({ dim: 'overworld', x: 6.5, y: 11, z: 5.5, yaw: 0, pitch: 0 }, Date.now(), true);
  mockNet.flush();

  clientA._world.set(8, 11, 5, B.Bricks);
  clientA.sendLocalBlockOp('overworld', 8, 11, 5, B.Bricks, 0);
  // 非法遠距 (>7m) 放置，Client A 先本地樂觀放置，隨後被 Host 拒絕回滾
  clientA._world.set(40, 11, 40, B.DiamondOre);
  clientA.sendLocalBlockOp('overworld', 40, 11, 40, B.DiamondOre, 0);
  mockNet.flush();

  assert.equal(hostWorld.get(8, 11, 5), B.Bricks);
  assert.equal(clientB._world.get(8, 11, 5), B.Bricks);
  assert.equal(clientARejected, 'too_far');
  assert.equal(clientA._world.get(40, 11, 40), B.Air, '被 Host 拒絕的方塊應在 Client 回滾');

  // 設 Bob 為 visitor 後禁止編輯
  host.setPeerPermission('peer_B', 'visitor');
  mockNet.flush();
  assert.equal(clientB.canModifyBlocks(), false);

  // 跨維度並行：Client B 進入 aetheris 並請求該維度區塊差異，與主世界 Alice 隔離
  clientB._world.setDimension('aetheris');
  clientB.onLocalDimensionChanged('aetheris');
  clientB.syncVisibleChunks('aetheris', [{ cx: 0, cz: 0 }]);
  mockNet.flush();
  assert.equal(clientB._world.getInDim('aetheris', 3, 20, 3), B.AetheriumOre);
  assert.equal(clientA.getRemotePlayers(Date.now(), 'overworld').some(p => p.id === 'peer_B'), false, '跨維度玩家應被維度過濾隔離');

  // 聊天、路標分享與禁言
  clientA.sendChat('Hello Sky!');
  clientA.shareWaypoint({ id: 'wp1', name: 'Base', x: 10, y: 70, z: 12, color: '#86fae8', dim: 'overworld' });
  host.setPeerMuted('peer_B', true);
  clientB.sendChat('Should be blocked');
  mockNet.flush();
  assert.equal(hostChats.length, 1);
  assert.equal(hostChats[0].text, 'Hello Sky!');
  assert.equal(clientAWps.length, 1);
  assert.equal(clientAWps[0].name, 'Base');

  // Client 下載離線世界副本可通過 save.js 反序列化驗證
  const copyJson = clientA.exportJoinedWorldSave({
    world: clientA._world,
    player: { pos: { x: 5.5, y: 11, z: 5.5 }, yaw: 0, pitch: 0 },
    mode: 'survival',
    inventory: Array(36).fill(null),
    hotbar: [1, 2, 3, 4, 5, 6, 7, 8, 9],
  });
  const parsedCopy = deserialize(copyJson);
  assert.equal(parsedCopy.ok, true);
  assert.equal(parsedCopy.data.seed, 777666);

  // 踢出 & 離線單機零連線確認
  host.kickByName('Bob', 'bye');
  mockNet.flush();
  assert.equal(clientB.isOnline, false);
  assert.equal(host.peerCount, 1);

  const solo = new MultiplayerSession();
  assert.equal(solo.isOnline, false);
  assert.equal(solo.canModifyBlocks(), true);

  // 100ms 快照插值平滑驗證
  const interp = new RemotePlayerInterpolator();
  interp.push({ dim: 'overworld', x: 0, y: 64, z: 0, yaw: 0, pitch: 0 }, 1000);
  interp.push({ dim: 'overworld', x: 10, y: 64, z: 0, yaw: 1.0, pitch: 0 }, 1100);
  const mid = interp.sample(1150, 100); // targetT = 1050
  assert.ok(Math.abs(mid.x - 5) < 0.05, `100ms 插值緩衝中點 x 應為 5，實際 ${mid.x}`);
});

test('Phase 21 小地圖隊友標記與 3D 頭頂名牌投影', () => {
  const peers = [
    { id: 'p2', name: 'Suri', role: 'builder', dim: 'overworld', mode: 'creative', x: 2, y: 64, z: -10, yaw: 0.5, crouching: false, skin: PLAYER_SKIN_PRESETS[3] },
  ];
  const markers = getRemotePlayerMinimapMarkers(peers, 'overworld');
  assert.equal(markers.length, 1);
  assert.equal(markers[0].kind, 'player');

  // Column-major view-projection centered at y=65 looking down -Z
  const ident = new Float32Array([
    1, 0, 0, 0,
    0, 1, 0, 0,
    0, 0, -0.1, -1,
    0, -65, 0, 0,
  ]);
  const plates = projectNameplates(peers, 'overworld', ident, 1280, 720, { x: 0, y: 65, z: 0 });
  assert.equal(plates.length, 1);
  assert.equal(plates[0].name, 'Suri');
  assert.ok(Number.isFinite(plates[0].x) && Number.isFinite(plates[0].y));
});
