// WebRTC P2P 雙軌連線層（Track A 零伺服器邀請碼 / Track B 邊緣 6 碼房間）、100ms 插值、AOI、遠端玩家與雙層影子建置（純邏輯，不碰 DOM）。
import { B, SIZE, HEIGHT, chunkCoord, key } from './constants.js';
import { DIMENSION_IDS } from './dimensions.js';
import { blockTile } from './blocks.js';
import { itemOf } from './items.js';
import { DEFAULT_TILES_RGB } from './pack.js';
import { sampleAnimationPose, appendRigGeometry } from './models.js';
import { collides, blockCollisionBox, collectPlayerBoxes, BODY, CROUCH_BODY } from './physics.js';
import { DEFAULT_PLAYER_SKIN, normalizePlayerSkin, skinFromId, skinToRigPalette, skinToOverlayBoxes, skinSwatchColor, hexToRgb01 } from './skins.js';
import { MSG, DEFAULT_AOI_RADIUS, normalizePlayerName, encodeMessage, decodeMessage, extractChunkDelta, chunkDeltaByteSize, applyChunkDelta, validateBlockOp, isInAOI, compressSDPCode, decompressSDPCode, packProfilePayload, unpackProfilePayload } from './protocol.js';
import { normalizeWaypoints } from './waypoints.js';
import { serialize } from './save.js';

export const INTERP_DELAY_MS = 100;
export const DEFAULT_STUN_URLS = Object.freeze([
  'stun:stun.l.google.com:19302',
  'stun:stun1.l.google.com:19302',
]);
const VALID_MODES = Object.freeze(['creative', 'survival', 'spectator']);

// ---- 可測試雙通道虛擬傳輸層 ----
export class MockLoopbackTransport {
  peer = null;
  queue = [];
  closed = false;
  latencyMs = 0;
  onmessage = null;
  onopen = null;
  onclose = null;

  constructor(latencyMs = 0) {
    this.latencyMs = Math.max(0, Number(latencyMs) || 0);
  }

  send(channel, data) {
    if (this.closed || !this.peer || this.peer.closed) return false;
    const copy = data instanceof Uint8Array ? new Uint8Array(data) : data;
    this.peer.queue.push({ channel, data: copy });
    return true;
  }

  deliverNext() {
    if (this.closed || this.queue.length === 0) return false;
    const pkt = this.queue.shift();
    this.onmessage?.(pkt.channel, pkt.data);
    return true;
  }

  flush() {
    let n = 0;
    while (!this.closed && this.queue.length > 0) {
      this.deliverNext();
      n++;
    }
    return n;
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    this.onclose?.();
    if (this.peer && !this.peer.closed) {
      this.peer.closed = true;
      this.peer.onclose?.();
    }
  }
}

export function createMockNetwork(opts = null) {
  const latencyMs = Number(opts?.latencyMs) || 0;
  const transports = [];
  return {
    createPair() {
      const a = new MockLoopbackTransport(latencyMs);
      const b = new MockLoopbackTransport(latencyMs);
      a.peer = b;
      b.peer = a;
      transports.push(a, b);
      return { a, b };
    },
    flush() {
      let moved = 0;
      for (let guard = 0; guard < 64; guard++) {
        let round = 0;
        for (const t of transports) round += t.flush();
        moved += round;
        if (round === 0) break;
      }
      return moved;
    },
  };
}

// ---- 瀏覽器原生 WebRTC 傳輸配接器 ----
function parseIceServers(extraStr = '') {
  const servers = [{ urls: [...DEFAULT_STUN_URLS] }];
  if (typeof extraStr !== 'string' || !extraStr.trim()) return servers;
  const raw = extraStr.trim();
  if (raw.startsWith('[') || raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw);
      const arr = Array.isArray(parsed) ? parsed : [parsed];
      for (const s of arr) if (s && s.urls) servers.push(s);
      return servers;
    } catch { /* fallback to line split */ }
  }
  for (const line of raw.split(/[\n,]+/)) {
    const u = line.trim();
    if (/^(stuns?|turns?):/i.test(u)) servers.push({ urls: u });
  }
  return servers;
}

function waitIceComplete(pc, timeoutMs = 2600) {
  if (pc.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      pc.removeEventListener('icegatheringstatechange', onState);
      clearTimeout(timer);
      resolve();
    };
    const onState = () => {
      if (pc.iceGatheringState === 'complete') finish();
    };
    const timer = setTimeout(finish, timeoutMs);
    pc.addEventListener('icegatheringstatechange', onState);
  });
}

class WebRtcPeerAdapter {
  pc = null;
  ctrl = null;
  move = null;
  closed = false;
  opened = false;
  onmessage = null;
  onopen = null;
  onclose = null;

  constructor(iceServersStr = '') {
    const RTCPC = globalThis.RTCPeerConnection;
    if (typeof RTCPC !== 'function') throw new Error('WebRTC RTCPeerConnection is not supported');
    this.pc = new RTCPC({ iceServers: parseIceServers(iceServersStr) });
    this.pc.onconnectionstatechange = () => {
      const st = this.pc?.connectionState;
      if (st === 'failed' || st === 'closed' || st === 'disconnected') {
        if (st === 'failed' || st === 'closed') this.close();
      }
    };
  }

  _bindChannel(ch, name) {
    ch.binaryType = 'arraybuffer';
    const triggerOpen = () => {
      if (name === 'ctrl' && !this.closed && !this.opened) {
        this.opened = true;
        this.onopen?.();
      }
    };
    ch.onopen = triggerOpen;
    if (ch.readyState === 'open') {
      queueMicrotask(() => {
        if (ch.readyState === 'open') triggerOpen();
      });
    }
    ch.onmessage = (e) => {
      this.onmessage?.(name, e.data);
    };
    ch.onclose = () => {
      if (name === 'ctrl') this.close();
    };
  }

  async createOffer(meta = {}) {
    this.ctrl = this.pc.createDataChannel('ctrl', { ordered: true });
    this.move = this.pc.createDataChannel('move', { ordered: false, maxRetransmits: 0 });
    this._bindChannel(this.ctrl, 'ctrl');
    this._bindChannel(this.move, 'move');
    const offer = await this.pc.createOffer();
    await this.pc.setLocalDescription(offer);
    await waitIceComplete(this.pc);
    return compressSDPCode({
      type: 'offer',
      sdp: this.pc.localDescription?.sdp || offer.sdp,
      roomName: meta.roomName,
      hostName: meta.hostName,
    });
  }

  async acceptOfferAndCreateAnswer(offerCode) {
    const decoded = decompressSDPCode(offerCode);
    if (!decoded.ok || decoded.data.type !== 'offer') {
      throw new Error(decoded.error || 'Invalid offer invite code');
    }
    this.pc.ondatachannel = (e) => {
      const ch = e.channel;
      if (ch.label === 'move') {
        this.move = ch;
        this._bindChannel(ch, 'move');
      } else {
        this.ctrl = ch;
        this._bindChannel(ch, 'ctrl');
      }
    };
    await this.pc.setRemoteDescription({ type: 'offer', sdp: decoded.data.sdp });
    const answer = await this.pc.createAnswer();
    await this.pc.setLocalDescription(answer);
    await waitIceComplete(this.pc);
    return {
      answerCode: compressSDPCode({ type: 'answer', sdp: this.pc.localDescription?.sdp || answer.sdp }),
      meta: decoded.data,
    };
  }

  async acceptAnswer(answerCode) {
    const decoded = decompressSDPCode(answerCode);
    if (!decoded.ok || decoded.data.type !== 'answer') {
      throw new Error(decoded.error || 'Invalid answer code');
    }
    await this.pc.setRemoteDescription({ type: 'answer', sdp: decoded.data.sdp });
  }

  send(channel, data) {
    if (this.closed) return false;
    const ch = channel === 'move' ? (this.move && this.move.readyState === 'open' ? this.move : this.ctrl) : this.ctrl;
    if (!ch || ch.readyState !== 'open') return false;
    try {
      ch.send(data);
      return true;
    } catch {
      return false;
    }
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    try { this.ctrl?.close(); } catch { /* noop */ }
    try { this.move?.close(); } catch { /* noop */ }
    try { this.pc?.close(); } catch { /* noop */ }
    this.onclose?.();
  }
}

// ---- 100ms 遠端玩家狀態插值緩衝 ----
function lerpAngle(a, b, t) {
  let diff = ((b - a) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI;
  return a + diff * t;
}

export class RemotePlayerInterpolator {
  buffer = [];
  maxLen = 16;

  push(snap, recvTimeMs) {
    const entry = {
      t: Number.isFinite(recvTimeMs) ? recvTimeMs : Date.now(),
      dim: snap.dim || 'overworld',
      x: Number(snap.x) || 0,
      y: Number(snap.y) || 0,
      z: Number(snap.z) || 0,
      yaw: Number(snap.yaw) || 0,
      pitch: Number(snap.pitch) || 0,
      vx: Number(snap.vx) || 0,
      vy: Number(snap.vy) || 0,
      vz: Number(snap.vz) || 0,
      mode: snap.mode || 'creative',
      crouching: Boolean(snap.crouching),
      flying: Boolean(snap.flying),
      gliding: Boolean(snap.gliding),
      anim: snap.anim || 'idle',
      animPhase: Number(snap.animPhase) || 0,
      heldId: Number(snap.heldId) || 0,
      swing: Number(snap.swing) || 0,
    };
    if (this.buffer.length > 0 && this.buffer[this.buffer.length - 1].dim !== entry.dim) {
      this.buffer.length = 0;
    }
    this.buffer.push(entry);
    if (this.buffer.length > this.maxLen) this.buffer.shift();
  }

  sample(nowMs, delayMs = INTERP_DELAY_MS) {
    if (this.buffer.length === 0) return null;
    if (this.buffer.length === 1) return { ...this.buffer[0] };
    const targetT = nowMs - delayMs;
    const last = this.buffer[this.buffer.length - 1];
    if (targetT <= this.buffer[0].t) return { ...this.buffer[0] };
    if (targetT >= last.t) {
      const dt = Math.min(0.15, (targetT - last.t) / 1000);
      return {
        ...last,
        x: last.x + last.vx * dt,
        y: last.y + last.vy * dt,
        z: last.z + last.vz * dt,
      };
    }
    for (let i = 0; i < this.buffer.length - 1; i++) {
      const a = this.buffer[i];
      const b = this.buffer[i + 1];
      if (targetT >= a.t && targetT <= b.t) {
        if (a.dim !== b.dim || Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) > 12) {
          return { ...b };
        }
        const span = Math.max(1, b.t - a.t);
        const k = Math.max(0, Math.min(1, (targetT - a.t) / span));
        return {
          ...b,
          x: a.x + (b.x - a.x) * k,
          y: a.y + (b.y - a.y) * k,
          z: a.z + (b.z - a.z) * k,
          yaw: lerpAngle(a.yaw, b.yaw, k),
          pitch: a.pitch + (b.pitch - a.pitch) * k,
          vx: a.vx + (b.vx - a.vx) * k,
          vy: a.vy + (b.vy - a.vy) * k,
          vz: a.vz + (b.vz - a.vz) * k,
          animPhase: a.animPhase + (b.animPhase - a.animPhase) * k,
        };
      }
    }
    return { ...last };
  }
}

// ---- 多人連線會話核心（Host-Authoritative P2P）----
export class MultiplayerSession {
  role = 'offline'; // 'offline' | 'host' | 'client'
  roomName = 'Above the World';
  roomCode = '';
  maxPlayers = 8;
  defaultPerm = 'builder';
  localId = 'local';
  localSlot = 0;
  localName = 'Explorer';
  localSkin = { ...DEFAULT_PLAYER_SKIN };
  localRole = 'builder';
  peers = new Map();
  slotToPeerId = new Map();
  nextSlot = 1;
  pingMs = 0;
  statusText = '';
  lastError = '';

  _world = null;
  _handlers = {};
  _pendingOffers = new Map();
  _clientTransport = null;
  _pendingOps = new Map();
  _opSeq = 1;
  _moveSeq = 1;
  _lastMoveSentMs = 0;
  _lastPingSentMs = 0;
  _lastEntitySyncMs = 0;
  _requestedChunks = new Set();
  _pollTimer = null;
  _pollBusy = false;
  _hostToken = '';
  _signalingUrl = '';
  _iceServers = '';
  _hostSeedText = '';
  _lastHostDim = 'overworld';
  _lastClientDim = 'overworld';

  constructor(handlers = {}) {
    this._handlers = handlers;
    this.localSkin = skinFromId(`local_${Date.now()}`);
  }

  get isOnline() {
    return this.role !== 'offline';
  }

  get peerCount() {
    return this.peers.size;
  }

  setWorld(world, seedText = '') {
    this._world = world;
    if (seedText) this._hostSeedText = seedText;
  }

  setHandlers(handlers = {}) {
    this._handlers = { ...this._handlers, ...handlers };
  }

  updateLocalProfile(name, skin) {
    this.localName = normalizePlayerName(name, this.localName || 'Explorer');
    this.localSkin = normalizePlayerSkin(skin);
    if (!this.isOnline) return;
    const msg = {
      type: MSG.SKIN_UPDATE,
      id: this.localId,
      ...packProfilePayload(this.localName, this.localSkin),
    };
    if (this.role === 'host') {
      this._broadcastCtrl(msg);
    } else if (this._clientTransport) {
      this._sendCtrl(this._clientTransport, msg);
    }
    this._handlers.onPeersChanged?.();
  }

  canModifyBlocks() {
    if (!this.isOnline || this.role === 'host') return true;
    return this.localRole !== 'visitor';
  }

  _sendCtrl(transport, obj) {
    if (!transport) return false;
    return transport.send('ctrl', encodeMessage(obj));
  }

  _sendMove(transport, stateObj) {
    if (!transport) return false;
    return transport.send('move', encodeMessage(stateObj, { binary: true }));
  }

  _broadcastCtrl(obj, excludeId = null) {
    const raw = encodeMessage(obj);
    for (const [pid, peer] of this.peers) {
      if (excludeId && pid === excludeId) continue;
      peer.transport?.send('ctrl', raw);
    }
  }

  startHosting(opts = {}) {
    this.disconnect();
    this.role = 'host';
    this.localId = opts.localId || 'host';
    this.localSlot = 0;
    this.localRole = 'builder';
    this.roomName = String(opts.roomName || 'Above the World').trim().slice(0, 32) || 'Above the World';
    this.maxPlayers = Math.max(2, Math.min(8, Number(opts.maxPlayers) || 8));
    this.defaultPerm = opts.defaultPerm === 'visitor' ? 'visitor' : 'builder';
    if (opts.name) this.localName = normalizePlayerName(opts.name, 'Host');
    if (opts.skin) this.localSkin = normalizePlayerSkin(opts.skin);
    if (opts.world) this._world = opts.world;
    if (opts.seedText) this._hostSeedText = opts.seedText;
    this._iceServers = opts.iceServers || '';
    this._signalingUrl = opts.signalingUrl || '';
    this.statusText = 'hosting';
    this._handlers.onPeersChanged?.();
    return true;
  }

  async createManualInvite() {
    if (this.role !== 'host') this.startHosting();
    const adapter = new WebRtcPeerAdapter(this._iceServers);
    const inviteId = `inv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const code = await adapter.createOffer({ roomName: this.roomName, hostName: this.localName });
    this._pendingOffers.set(inviteId, adapter);
    adapter.onopen = () => {
      this._pendingOffers.delete(inviteId);
      this.attachPeerTransport(inviteId, adapter);
    };
    adapter.onclose = () => {
      this._pendingOffers.delete(inviteId);
    };
    return { inviteId, offerCode: code };
  }

  async completeManualInvite(inviteId, answerCode) {
    const adapter = this._pendingOffers.get(inviteId);
    if (!adapter) throw new Error('Pending invite not found');
    await adapter.acceptAnswer(answerCode);
    return true;
  }

  async startTrackBRoom(signalingUrl, opts = {}) {
    const base = String(signalingUrl || this._signalingUrl || '').trim().replace(/\/+$/, '');
    if (!base) throw new Error('Signaling URL not configured');
    this.startHosting({ ...opts, signalingUrl: base });
    try {
      const res = await fetch(`${base}/room`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomName: this.roomName, hostName: this.localName }),
      });
      if (!res.ok) throw new Error(`Signaling server error (${res.status})`);
      const data = await res.json();
      this.roomCode = String(data.code || '').toUpperCase();
      this._hostToken = String(data.hostToken || '');
      if (!this.roomCode) throw new Error('No room code returned');
      this._startHostSignalingPoll(base);
      this._handlers.onPeersChanged?.();
      return this.roomCode;
    } catch (err) {
      this.disconnect();
      throw err;
    }
  }

  _startHostSignalingPoll(base) {
    if (this._pollTimer) clearInterval(this._pollTimer);
    this._pollBusy = false;
    this._pollTimer = setInterval(async () => {
      if (this.role !== 'host' || !this.roomCode || this._pollBusy) return;
      this._pollBusy = true;
      const authHdr = this._hostToken ? { 'X-Host-Token': this._hostToken } : {};
      try {
        const res = await fetch(`${base}/room/${encodeURIComponent(this.roomCode)}/joins`, { headers: authHdr });
        if (!res.ok) return;
        const body = await res.json();
        for (const req of (body.joins || [])) {
          if (!req?.guestId || !req?.offer) continue;
          const guestKey = `trackb_${req.guestId}`;
          let adapter = null;
          try {
            const prevAd = this._pendingOffers.get(guestKey);
            if (prevAd) {
              this._pendingOffers.delete(guestKey);
              prevAd.onclose = null;
              prevAd.onopen = null;
              try { prevAd.close(); } catch { /* noop */ }
            }
            adapter = new WebRtcPeerAdapter(this._iceServers);
            this._pendingOffers.set(guestKey, adapter);
            adapter.onopen = () => {
              this._pendingOffers.delete(guestKey);
              this.attachPeerTransport(`p_${req.guestId}`, adapter);
            };
            adapter.onclose = () => {
              this._pendingOffers.delete(guestKey);
            };
            const { answerCode } = await adapter.acceptOfferAndCreateAnswer(req.offer);
            await fetch(`${base}/room/${encodeURIComponent(this.roomCode)}/answer/${encodeURIComponent(req.guestId)}`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', ...authHdr },
              body: JSON.stringify({ answer: answerCode }),
            });
          } catch {
            this._pendingOffers.delete(guestKey);
            try { adapter?.close(); } catch { /* noop */ }
          }
        }
      } catch { /* signaling offline; existing P2P peers unaffected */ } finally {
        this._pollBusy = false;
      }
    }, 1500);
  }

  async joinManualInvite(offerCode, opts = {}) {
    this.disconnect();
    this.role = 'client';
    this.localId = opts.localId || `c_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    if (opts.name) this.localName = normalizePlayerName(opts.name, 'Explorer');
    if (opts.skin) this.localSkin = normalizePlayerSkin(opts.skin);
    this._iceServers = opts.iceServers || '';
    let adapter = null;
    try {
      adapter = new WebRtcPeerAdapter(this._iceServers);
      const { answerCode, meta } = await adapter.acceptOfferAndCreateAnswer(offerCode);
      this.roomName = meta.roomName || 'Multiplayer';
      this._bindClientTransport(adapter);
      return { answerCode, meta };
    } catch (err) {
      try { adapter?.close(); } catch { /* noop */ }
      this.disconnect();
      throw err;
    }
  }

  async joinByRoomCode(roomCode, signalingUrl, opts = {}) {
    const base = String(signalingUrl || '').trim().replace(/\/+$/, '');
    const code = String(roomCode || '').trim().toUpperCase();
    if (!base || !code) throw new Error('Missing signaling URL or room code');
    this.disconnect();
    this.role = 'client';
    this.roomCode = code;
    this._signalingUrl = base;
    this.localId = opts.localId || `c_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    if (opts.name) this.localName = normalizePlayerName(opts.name, 'Explorer');
    if (opts.skin) this.localSkin = normalizePlayerSkin(opts.skin);
    this._iceServers = opts.iceServers || '';

    let adapter = null;
    try {
      adapter = new WebRtcPeerAdapter(this._iceServers);
      const offerCode = await adapter.createOffer({ hostName: this.localName });
      const guestId = this.localId;
      const postRes = await fetch(`${base}/room/${encodeURIComponent(code)}/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ guestId, offer: offerCode }),
      });
      if (!postRes.ok) throw new Error(`Room ${code} not found (${postRes.status})`);
      const joinData = await postRes.json().catch(() => ({}));
      const guestToken = typeof joinData?.guestToken === 'string' ? joinData.guestToken : '';
      const ansHdr = guestToken ? { 'X-Guest-Token': guestToken } : {};

      this._bindClientTransport(adapter);
      const start = Date.now();
      while (this.role === 'client' && this._clientTransport === adapter && Date.now() - start < 15000) {
        await new Promise(r => setTimeout(r, 900));
        if (this.role !== 'client' || this._clientTransport !== adapter) throw new Error('Join cancelled');
        const ansRes = await fetch(`${base}/room/${encodeURIComponent(code)}/answer/${encodeURIComponent(guestId)}`, { headers: ansHdr });
        if (ansRes.status === 404 || ansRes.status === 401) throw new Error(`Room ${code} unavailable (${ansRes.status})`);
        if (ansRes.status === 200) {
          const data = await ansRes.json();
          if (data?.answer) {
            await adapter.acceptAnswer(data.answer);
            return true;
          }
        }
      }
      throw new Error('Timed out waiting for host answer');
    } catch (err) {
      try { adapter?.close(); } catch { /* noop */ }
      this.disconnect();
      throw err;
    }
  }

  // ---- 供 Node 整合測試注入虛擬通道 ----
  attachMockPeer(peerId, transport) {
    if (this.role !== 'host') this.startHosting();
    return this.attachPeerTransport(peerId, transport);
  }

  connectMockToHost(hostSession, opts = {}) {
    const net = opts.mockNetwork || createMockNetwork();
    const pair = net.createPair();
    const peerId = opts.localId || `peer_${Math.random().toString(36).slice(2, 7)}`;
    this.disconnect();
    this.role = 'client';
    this.localId = peerId;
    if (opts.name) this.localName = normalizePlayerName(opts.name, peerId);
    if (opts.skin) this.localSkin = normalizePlayerSkin(opts.skin);
    if (opts.world) this._world = opts.world;

    hostSession.attachPeerTransport(peerId, pair.a);
    this._bindClientTransport(pair.b);
    this._sendHello(pair.b);
    return { net, hostTransport: pair.a, clientTransport: pair.b };
  }

  attachPeerTransport(peerId, transport) {
    if (this.role !== 'host') return null;
    if (this.peers.has(peerId)) {
      const old = this.peers.get(peerId);
      if (old?.transport) {
        old.transport.onclose = null;
        old.transport.onmessage = null;
        try { old.transport.close(); } catch { /* noop */ }
      }
      this.peers.delete(peerId);
      if (old) this.slotToPeerId.delete(old.slot);
    }
    if (this.peers.size >= this.maxPlayers - 1) {
      this._sendCtrl(transport, { type: MSG.KICK, reason: 'Room is full' });
      transport.close();
      return null;
    }
    const slot = this.nextSlot++;
    const peer = {
      id: peerId,
      slot,
      name: peerId,
      skin: skinFromId(peerId),
      role: this.defaultPerm,
      muted: false,
      welcomed: false,
      lastMoveSeq: undefined,
      dim: 'overworld',
      mode: 'creative',
      crouching: false,
      dead: false,
      x: 0,
      y: 70,
      z: 0,
      yaw: 0,
      pitch: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      heldId: 0,
      anim: 'idle',
      animPhase: 0,
      swing: 0,
      ping: 0,
      transport,
      interp: new RemotePlayerInterpolator(),
      lastActiveMs: Date.now(),
    };
    this.peers.set(peerId, peer);
    this.slotToPeerId.set(slot, peerId);
    transport.onmessage = (channel, raw) => this._onHostMessage(peer, channel, raw);
    transport.onclose = () => this._removePeer(peerId, 'disconnected');
    return peer;
  }

  _removePeer(peerId, reason = 'left') {
    const peer = this.peers.get(peerId);
    if (!peer) return;
    this.peers.delete(peerId);
    this.slotToPeerId.delete(peer.slot);
    this._broadcastCtrl({ type: MSG.PEER_LEAVE, id: peerId, slot: peer.slot, name: peer.name, reason });
    this._handlers.onPeersChanged?.();
  }

  _bindClientTransport(transport) {
    this._clientTransport = transport;
    transport.onopen = () => {
      this._sendHello(transport);
    };
    if (transport.opened) {
      queueMicrotask(() => {
        if (this._clientTransport === transport && this.role === 'client') this._sendHello(transport);
      });
    }
    transport.onmessage = (channel, raw) => this._onClientMessage(channel, raw);
    transport.onclose = () => {
      if (this.role === 'client') {
        this.disconnect('Connection closed');
        this._handlers.onKicked?.('Connection closed');
      }
    };
  }

  _sendHello(transport) {
    this._sendCtrl(transport, {
      type: MSG.HELLO,
      id: this.localId,
      ...packProfilePayload(this.localName, this.localSkin),
      dim: this._world?.activeDim || 'overworld',
    });
  }

  _onHostMessage(peer, channel, raw) {
    peer.lastActiveMs = Date.now();
    const msg = decodeMessage(raw);
    if (!msg || !msg.type) return;

    if (msg.type === MSG.HELLO) {
      if (peer.welcomed) return;
      peer.welcomed = true;
      const prof = unpackProfilePayload(msg, peer.id);
      peer.name = prof.name;
      peer.skin = msg.skin ? prof.skin : skinFromId(peer.name);
      const localCtx = this._handlers.getLocalState?.() || {};
      const hostDim = localCtx.dim || this._world?.activeDim || 'overworld';
      const baseSpawn = localCtx.spawn || { x: localCtx.x ?? 0.5, y: localCtx.y ?? 72, z: localCtx.z ?? 0.5, dim: hostDim };
      const spawnDim = baseSpawn.dim || hostDim;
      const angle = peer.slot * 1.1;
      const candX = baseSpawn.x + Math.cos(angle) * 1.35;
      const candZ = baseSpawn.z + Math.sin(angle) * 1.35;
      let spawn = { x: baseSpawn.x, y: baseSpawn.y, z: baseSpawn.z, dim: spawnDim };
      if (!this._world || spawnDim !== this._world.activeDim || !collides(this._world, { x: candX, y: baseSpawn.y, z: candZ })) {
        spawn = { x: candX, y: baseSpawn.y, z: candZ, dim: spawnDim };
      }
      peer.dim = spawn.dim;
      peer.x = spawn.x;
      peer.y = spawn.y;
      peer.z = spawn.z;

      const peerList = [
        {
          id: this.localId,
          slot: 0,
          role: 'host',
          dim: hostDim,
          mode: localCtx.mode || 'creative',
          crouching: Boolean(localCtx.crouching),
          x: localCtx.x ?? spawn.x,
          y: localCtx.y ?? spawn.y,
          z: localCtx.z ?? spawn.z,
          yaw: localCtx.yaw ?? 0,
          pitch: localCtx.pitch ?? 0,
          ...packProfilePayload(this.localName, this.localSkin),
        },
      ];
      for (const other of this.peers.values()) {
        if (other.id === peer.id) continue;
        peerList.push({
          id: other.id,
          slot: other.slot,
          role: other.role,
          dim: other.dim,
          mode: other.mode,
          crouching: other.crouching,
          x: other.x,
          y: other.y,
          z: other.z,
          yaw: other.yaw,
          pitch: other.pitch,
          ...packProfilePayload(other.name, other.skin),
        });
      }

      // 預先打包出生點附近 3×3 Chunk Deltas
      const scx = chunkCoord(spawn.x), scz = chunkCoord(spawn.z);
      const deltas = [];
      if (this._world) {
        for (let dz = -1; dz <= 1; dz++) {
          for (let dx = -1; dx <= 1; dx++) {
            const d = extractChunkDelta(this._world, peer.dim, scx + dx, scz + dz);
            if (d.edits.length > 0 || d.meta.length > 0 || d.blockEntities.length > 0) deltas.push(d);
          }
        }
      }

      this._sendCtrl(peer.transport, {
        type: MSG.WELCOME,
        roomName: this.roomName,
        assignedId: peer.id,
        assignedSlot: peer.slot,
        role: peer.role,
        seed: this._world?.seed ?? 0,
        seedText: this._hostSeedText || String(this._world?.seed ?? ''),
        activeDim: peer.dim,
        spawn,
        worldTime: localCtx.worldTime ?? 0.14,
        dayCount: localCtx.dayCount ?? 0,
        weather: localCtx.weather ?? 'auto',
        worldDifficulty: localCtx.worldDifficulty ?? 'normal',
        peers: peerList,
        deltas,
      });

      this._broadcastCtrl({
        type: MSG.PEER_JOIN,
        id: peer.id,
        slot: peer.slot,
        role: peer.role,
        dim: peer.dim,
        x: peer.x,
        y: peer.y,
        z: peer.z,
        ...packProfilePayload(peer.name, peer.skin),
      }, peer.id);
      this._handlers.onPeersChanged?.();
      return;
    }

    if (msg.type === MSG.SKIN_UPDATE) {
      const prof = unpackProfilePayload(msg, peer.name);
      peer.name = prof.name;
      peer.skin = prof.skin;
      this._broadcastCtrl({
        type: MSG.SKIN_UPDATE,
        id: peer.id,
        slot: peer.slot,
        ...packProfilePayload(peer.name, peer.skin),
      }, peer.id);
      this._handlers.onPeersChanged?.();
      return;
    }

    if (msg.type === MSG.PLAYER_STATE) {
      const nx = Number(msg.x), ny = Number(msg.y), nz = Number(msg.z);
      if (!Number.isFinite(nx) || !Number.isFinite(ny) || !Number.isFinite(nz)) return;
      const nyaw = Number(msg.yaw), npitch = Number(msg.pitch);
      if (typeof msg.seq === 'number' && Number.isFinite(msg.seq)) {
        const seq = msg.seq >>> 0;
        if (peer.lastMoveSeq !== undefined && ((seq - peer.lastMoveSeq) | 0) <= 0) return;
        peer.lastMoveSeq = seq;
      }
      const prevDim = peer.dim;
      const nextDim = DIMENSION_IDS.includes(msg.dim) ? msg.dim : peer.dim;
      const nextMode = VALID_MODES.includes(msg.mode) ? msg.mode : peer.mode;
      peer.dim = nextDim;
      peer.x = nx;
      peer.y = ny;
      peer.z = nz;
      peer.yaw = Number.isFinite(nyaw) ? nyaw : peer.yaw;
      peer.pitch = Number.isFinite(npitch) ? npitch : peer.pitch;
      peer.vx = Number.isFinite(Number(msg.vx)) ? Number(msg.vx) : 0;
      peer.vy = Number.isFinite(Number(msg.vy)) ? Number(msg.vy) : 0;
      peer.vz = Number.isFinite(Number(msg.vz)) ? Number(msg.vz) : 0;
      peer.mode = nextMode;
      peer.crouching = Boolean(msg.crouching);
      peer.heldId = Number.isFinite(Number(msg.heldId)) ? Number(msg.heldId) : 0;
      peer.anim = typeof msg.anim === 'string' ? msg.anim : 'idle';
      peer.animPhase = Number.isFinite(Number(msg.animPhase)) ? Number(msg.animPhase) : 0;
      peer.swing = Number.isFinite(Number(msg.swing)) ? Number(msg.swing) : 0;
      const relayMsg = {
        ...msg,
        slot: peer.slot,
        dim: peer.dim,
        mode: peer.mode,
        x: peer.x,
        y: peer.y,
        z: peer.z,
        yaw: peer.yaw,
        pitch: peer.pitch,
        vx: peer.vx,
        vy: peer.vy,
        vz: peer.vz,
        heldId: peer.heldId,
        anim: peer.anim,
        animPhase: peer.animPhase,
        swing: peer.swing,
      };
      peer.interp.push(relayMsg, Date.now());

      // 依 AOI 轉發給其他同維度且在視野內的連線玩家；若切換維度則通知全房更新所屬維度
      const dimChanged = peer.dim !== prevDim;
      for (const other of this.peers.values()) {
        if (other.id === peer.id) continue;
        if (dimChanged) {
          this._sendCtrl(other.transport, { ...relayMsg, type: MSG.PLAYER_STATE });
        } else if (isInAOI(other, peer, DEFAULT_AOI_RADIUS)) {
          this._sendMove(other.transport, relayMsg);
        }
      }
      return;
    }

    if (msg.type === MSG.CHUNK_REQUEST) {
      if (!this._world || !Array.isArray(msg.coords)) return;
      const reqDim = msg.dim || peer.dim || 'overworld';
      const deltas = [];
      for (const pair of msg.coords.slice(0, 64)) {
        if (!Array.isArray(pair) || pair.length < 2) continue;
        const d = extractChunkDelta(this._world, reqDim, pair[0], pair[1]);
        if (d.edits.length > 0 || d.meta.length > 0 || d.blockEntities.length > 0) {
          deltas.push(d);
        }
      }
      if (deltas.length > 0) {
        const MAX_BATCH_BYTES = 48 * 1024;
        let batch = [], batchBytes = 0;
        for (const d of deltas) {
          const sz = chunkDeltaByteSize(d);
          if (batch.length > 0 && batchBytes + sz > MAX_BATCH_BYTES) {
            this._sendCtrl(peer.transport, { type: MSG.CHUNK_DELTAS, deltas: batch });
            batch = [];
            batchBytes = 0;
          }
          batch.push(d);
          batchBytes += sz;
        }
        if (batch.length > 0) {
          this._sendCtrl(peer.transport, { type: MSG.CHUNK_DELTAS, deltas: batch });
        }
      }
      return;
    }

    if (msg.type === MSG.BLOCK_OP) {
      if (!this._world) return;
      const localCtx = this._handlers.getLocalState?.() || {};
      const hostActor = {
        id: this.localId,
        dim: localCtx.dim || this._world.activeDim,
        mode: localCtx.mode || 'creative',
        crouching: Boolean(localCtx.crouching),
        pos: { x: localCtx.x ?? 0, y: localCtx.y ?? 70, z: localCtx.z ?? 0 },
      };
      const allPeers = [hostActor, ...this.peers.values()];
      const check = validateBlockOp(this._world, msg, peer, allPeers);
      if (!check.ok) {
        const dim = msg.dim || peer.dim;
        const knownPrev = this._world.getInDim(dim, msg.x, msg.y, msg.z, -1);
        const rejectPkt = {
          type: MSG.BLOCK_REJECT,
          opId: msg.opId,
          dim,
          x: msg.x,
          y: msg.y,
          z: msg.z,
          reason: check.reason,
        };
        if (knownPrev >= 0) {
          rejectPkt.prevB = knownPrev;
          rejectPkt.prevMeta = this._world.getMetaInDim(dim, msg.x, msg.y, msg.z);
        }
        this._sendCtrl(peer.transport, rejectPkt);
        return;
      }

      const dim = msg.dim || peer.dim;
      const meta = Number.isInteger(msg.meta) ? (msg.meta & 0xff) : 0;
      this._applyAuthoritativeBlockOp({ dim, x: msg.x, y: msg.y, z: msg.z, b: msg.b, meta });
      const bcast = { type: MSG.BLOCK_OP, opId: msg.opId, fromId: peer.id, dim, x: msg.x, y: msg.y, z: msg.z, b: msg.b, meta };
      for (const other of this.peers.values()) {
        if (other.id === peer.id) continue;
        if (isInAOI(other, { dim, x: msg.x, z: msg.z }, 160)) {
          this._sendCtrl(other.transport, bcast);
        }
      }
      return;
    }

    if (msg.type === MSG.CHAT) {
      if (peer.muted) {
        this._sendCtrl(peer.transport, { type: MSG.CHAT, system: true, text: 'You are muted by the host.' });
        return;
      }
      const text = typeof msg.text === 'string' ? msg.text.replace(/[\r\n\x00-\x1f]/g, ' ').trim().slice(0, 160) : '';
      if (!text) return;
      const chatPkt = {
        type: MSG.CHAT,
        id: peer.id,
        name: peer.name,
        color: skinSwatchColor(peer.skin),
        text,
        ts: Date.now(),
      };
      this._broadcastCtrl(chatPkt);
      this._handlers.onChatMessage?.(chatPkt);
      return;
    }

    if (msg.type === MSG.WAYPOINT_SHARE) {
      if (peer.muted) return;
      const wpList = normalizeWaypoints(msg.wp ? [msg.wp] : []);
      if (wpList.length === 0) return;
      const pkt = {
        type: MSG.WAYPOINT_SHARE,
        id: peer.id,
        name: peer.name,
        color: skinSwatchColor(peer.skin),
        wp: wpList[0],
        ts: Date.now(),
      };
      this._broadcastCtrl(pkt);
      this._handlers.onWaypointShared?.(pkt);
      return;
    }

    if (msg.type === MSG.PING) {
      this._sendCtrl(peer.transport, { type: MSG.PONG, ts: msg.ts, peerPing: peer.ping });
      return;
    }

    if (msg.type === MSG.PONG) {
      const rtt = Math.max(0, Date.now() - (Number(msg.ts) || Date.now()));
      peer.ping = Math.round(rtt);
    }
  }

  _onClientMessage(channel, raw) {
    const msg = decodeMessage(raw);
    if (!msg || !msg.type) return;

    if (msg.type === MSG.WELCOME) {
      this.localId = msg.assignedId || this.localId;
      this.localSlot = Number(msg.assignedSlot) || 1;
      this.localRole = msg.role === 'visitor' ? 'visitor' : 'builder';
      this.roomName = msg.roomName || this.roomName;
      this._hostSeedText = msg.seedText || String(msg.seed || '');
      this.peers.clear();
      this.slotToPeerId.clear();
      this._requestedChunks.clear();

      if (Array.isArray(msg.peers)) {
        for (const p of msg.peers) {
          if (!p || p.id === this.localId) continue;
          const slot = Number(p.slot) || 0;
          const peerObj = {
            id: p.id,
            slot,
            name: normalizePlayerName(p.name, p.id),
            skin: p.skin ? unpackProfilePayload(p, p.id).skin : skinFromId(p.id),
            role: p.role || 'builder',
            dim: p.dim || 'overworld',
            mode: p.mode || 'creative',
            crouching: Boolean(p.crouching),
            dead: false,
            x: Number(p.x) || 0,
            y: Number(p.y) || 70,
            z: Number(p.z) || 0,
            yaw: Number(p.yaw) || 0,
            pitch: Number(p.pitch) || 0,
            vx: 0,
            vy: 0,
            vz: 0,
            heldId: 0,
            anim: 'idle',
            animPhase: 0,
            swing: 0,
            ping: 0,
            interp: new RemotePlayerInterpolator(),
          };
          peerObj.interp.push(peerObj, Date.now());
          this.peers.set(p.id, peerObj);
          this.slotToPeerId.set(slot, p.id);
        }
      }

      this._handlers.onWelcome?.(msg);
      if (this._world && Array.isArray(msg.deltas)) {
        for (const d of msg.deltas) applyChunkDelta(this._world, d);
      }
      this.statusText = 'connected';
      this._handlers.onPeersChanged?.();
      return;
    }

    if (msg.type === MSG.PEER_JOIN) {
      if (msg.id === this.localId) return;
      const slot = Number(msg.slot) || 0;
      const prof = unpackProfilePayload(msg, msg.id);
      const peerObj = {
        id: msg.id,
        slot,
        name: prof.name,
        skin: msg.skin ? prof.skin : skinFromId(msg.id),
        role: msg.role || 'builder',
        dim: msg.dim || 'overworld',
        mode: 'creative',
        crouching: false,
        dead: false,
        x: Number(msg.x) || 0,
        y: Number(msg.y) || 70,
        z: Number(msg.z) || 0,
        yaw: 0,
        pitch: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        heldId: 0,
        anim: 'idle',
        animPhase: 0,
        swing: 0,
        ping: 0,
        interp: new RemotePlayerInterpolator(),
      };
      peerObj.interp.push(peerObj, Date.now());
      this.peers.set(msg.id, peerObj);
      this.slotToPeerId.set(slot, msg.id);
      this._handlers.onPeersChanged?.();
      return;
    }

    if (msg.type === MSG.PEER_LEAVE) {
      this.peers.delete(msg.id);
      this.slotToPeerId.delete(Number(msg.slot));
      this._handlers.onPeersChanged?.();
      return;
    }

    if (msg.type === MSG.SKIN_UPDATE) {
      const peer = this.peers.get(msg.id);
      if (peer) {
        const prof = unpackProfilePayload(msg, peer.name);
        peer.name = prof.name;
        peer.skin = prof.skin;
        this._handlers.onPeersChanged?.();
      }
      return;
    }

    if (msg.type === MSG.PLAYER_STATE) {
      const pid = this.slotToPeerId.get(Number(msg.slot));
      const peer = pid ? this.peers.get(pid) : null;
      if (!peer) return;
      const nx = Number(msg.x), ny = Number(msg.y), nz = Number(msg.z);
      if (!Number.isFinite(nx) || !Number.isFinite(ny) || !Number.isFinite(nz)) return;
      if (typeof msg.seq === 'number' && Number.isFinite(msg.seq)) {
        const seq = msg.seq >>> 0;
        if (peer.lastMoveSeq !== undefined && ((seq - peer.lastMoveSeq) | 0) <= 0) return;
        peer.lastMoveSeq = seq;
      }
      peer.dim = DIMENSION_IDS.includes(msg.dim) ? msg.dim : peer.dim;
      peer.x = nx;
      peer.y = ny;
      peer.z = nz;
      peer.yaw = Number.isFinite(Number(msg.yaw)) ? Number(msg.yaw) : peer.yaw;
      peer.pitch = Number.isFinite(Number(msg.pitch)) ? Number(msg.pitch) : peer.pitch;
      peer.mode = VALID_MODES.includes(msg.mode) ? msg.mode : peer.mode;
      peer.crouching = Boolean(msg.crouching);
      peer.heldId = Number.isFinite(Number(msg.heldId)) ? Number(msg.heldId) : 0;
      peer.anim = typeof msg.anim === 'string' ? msg.anim : 'idle';
      peer.animPhase = Number.isFinite(Number(msg.animPhase)) ? Number(msg.animPhase) : 0;
      peer.swing = Number.isFinite(Number(msg.swing)) ? Number(msg.swing) : 0;
      peer.interp.push({ ...msg, dim: peer.dim, x: peer.x, y: peer.y, z: peer.z, yaw: peer.yaw, pitch: peer.pitch, mode: peer.mode }, Date.now());
      return;
    }

    if (msg.type === MSG.CHUNK_DELTAS) {
      if (this._world && Array.isArray(msg.deltas)) {
        let changed = 0;
        for (const d of msg.deltas) changed += applyChunkDelta(this._world, d);
        if (changed > 0) this._handlers.onChunksDeltaApplied?.(msg.deltas);
      }
      return;
    }

    if (msg.type === MSG.BLOCK_OP) {
      this._applyAuthoritativeBlockOp(msg);
      return;
    }

    if (msg.type === MSG.BLOCK_REJECT) {
      const pending = this._pendingOps.get(msg.opId);
      this._pendingOps.delete(msg.opId);
      const rbB = (typeof msg.prevB === 'number' && Number.isInteger(msg.prevB))
        ? msg.prevB
        : (typeof pending?.prevB === 'number' && Number.isInteger(pending.prevB) ? pending.prevB : null);
      const rbMeta = typeof msg.prevMeta === 'number' ? msg.prevMeta : (pending?.prevMeta ?? 0);
      if (rbB !== null) {
        this._applyAuthoritativeBlockOp({
          dim: msg.dim ?? pending?.dim,
          x: msg.x ?? pending?.x,
          y: msg.y ?? pending?.y,
          z: msg.z ?? pending?.z,
          b: rbB,
          meta: rbMeta,
        });
      }
      this._handlers.onBlockRejected?.(msg.reason || 'rejected');
      return;
    }

    if (msg.type === MSG.ENTITY_SYNC) {
      this._handlers.onEntitySync?.(msg);
      return;
    }

    if (msg.type === MSG.BOSS_SYNC) {
      this._handlers.onBossSync?.(msg);
      return;
    }

    if (msg.type === MSG.WORLD_SYNC) {
      this._handlers.onWorldSync?.(msg);
      return;
    }

    if (msg.type === MSG.CHAT) {
      const text = typeof msg.text === 'string' ? msg.text.replace(/[\r\n\x00-\x1f]/g, ' ').trim().slice(0, 160) : '';
      if (!text) return;
      const color = typeof msg.color === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(msg.color) ? msg.color : '#86fae8';
      this._handlers.onChatMessage?.({
        ...msg,
        name: msg.system ? '' : normalizePlayerName(msg.name, 'Player'),
        color,
        text,
      });
      return;
    }

    if (msg.type === MSG.WAYPOINT_SHARE) {
      const wp = normalizeWaypoints(msg.wp ? [msg.wp] : [])[0];
      if (!wp) return;
      const color = typeof msg.color === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(msg.color) ? msg.color : '#86fae8';
      this._handlers.onWaypointShared?.({
        ...msg,
        name: normalizePlayerName(msg.name, 'Player'),
        color,
        wp,
      });
      return;
    }

    if (msg.type === MSG.PERMISSION) {
      if (msg.id === this.localId) {
        this.localRole = msg.role === 'visitor' ? 'visitor' : 'builder';
      } else {
        const peer = this.peers.get(msg.id);
        if (peer) peer.role = msg.role === 'visitor' ? 'visitor' : 'builder';
      }
      this._handlers.onPeersChanged?.();
      return;
    }

    if (msg.type === MSG.KICK || msg.type === MSG.ROOM_CLOSED) {
      const reason = msg.reason || (msg.type === MSG.ROOM_CLOSED ? 'Host closed the room' : 'Kicked by host');
      this.disconnect(reason);
      this._handlers.onKicked?.(reason);
      return;
    }

    if (msg.type === MSG.PING) {
      this._sendCtrl(this._clientTransport, { type: MSG.PONG, ts: msg.ts });
      return;
    }

    if (msg.type === MSG.PONG) {
      this.pingMs = Math.max(0, Date.now() - (Number(msg.ts) || Date.now()));
    }
  }

  _applyAuthoritativeBlockOp(op) {
    if (!this._world) return;
    if (op.dim === this._world.activeDim && typeof this._handlers.onRemoteBlockOp === 'function') {
      this._handlers.onRemoteBlockOp(op);
      return;
    }
    const prev = this._world.getInDim(op.dim, op.x, op.y, op.z, -1);
    this._world.setInDim(op.dim, op.x, op.y, op.z, op.b);
    this._world.setMetaInDim(op.dim, op.x, op.y, op.z, op.meta || 0);
    if (prev !== op.b && this._world.blockEntities?.delete) {
      this._world.blockEntities.delete(op.dim, op.x, op.y, op.z);
    }
  }

  sendLocalBlockOp(dim, x, y, z, b, meta = 0, prevB = undefined, prevMeta = undefined) {
    if (!this.isOnline) return true;
    if (!this.canModifyBlocks()) return false;
    const opId = this._opSeq++;
    const bx = Math.floor(x), by = Math.floor(y), bz = Math.floor(z);
    const pkt = {
      type: MSG.BLOCK_OP,
      opId,
      dim,
      x: bx,
      y: by,
      z: bz,
      b: Number(b) || 0,
      meta: Number(meta) & 0xff,
    };
    if (this.role === 'host') {
      for (const peer of this.peers.values()) {
        if (isInAOI(peer, { dim, x: pkt.x, z: pkt.z }, 160)) {
          this._sendCtrl(peer.transport, pkt);
        }
      }
      return true;
    }
    const localPrevB = typeof prevB === 'number' ? prevB : this._world?.getInDim?.(dim, bx, by, bz, undefined);
    const localPrevMeta = typeof prevMeta === 'number' ? prevMeta : this._world?.getMetaInDim?.(dim, bx, by, bz);
    const rec = { ...pkt };
    if (typeof localPrevB === 'number' && localPrevB >= 0) {
      rec.prevB = localPrevB;
      rec.prevMeta = Number(localPrevMeta) || 0;
    }
    this._pendingOps.set(opId, rec);
    if (this._pendingOps.size > 128) {
      const oldest = this._pendingOps.keys().next().value;
      this._pendingOps.delete(oldest);
    }
    return this._sendCtrl(this._clientTransport, pkt);
  }

  sendLocalState(localState, nowMs = Date.now(), force = false) {
    if (!this.isOnline) return false;
    if (!force && nowMs - this._lastMoveSentMs < 50) return false; // 20 Hz
    this._lastMoveSentMs = nowMs;
    const pkt = {
      type: MSG.PLAYER_STATE,
      slot: this.localSlot,
      dim: localState.dim || 'overworld',
      mode: localState.mode || 'creative',
      crouching: Boolean(localState.crouching),
      flying: Boolean(localState.flying),
      gliding: Boolean(localState.gliding),
      x: Number(localState.x) || 0,
      y: Number(localState.y) || 0,
      z: Number(localState.z) || 0,
      yaw: Number(localState.yaw) || 0,
      pitch: Number(localState.pitch) || 0,
      vx: Number(localState.vx) || 0,
      vy: Number(localState.vy) || 0,
      vz: Number(localState.vz) || 0,
      heldId: Number(localState.heldId) || 0,
      anim: localState.anim || 'idle',
      animPhase: Number(localState.animPhase) || 0,
      swing: Number(localState.swing) || 0,
      t: nowMs >>> 0,
      seq: this._moveSeq++,
    };
    if (this.role === 'host') {
      const hostDimChanged = this._lastHostDim !== pkt.dim;
      this._lastHostDim = pkt.dim;
      for (const peer of this.peers.values()) {
        if (hostDimChanged) {
          this._sendCtrl(peer.transport, pkt);
        } else if (isInAOI(peer, pkt, DEFAULT_AOI_RADIUS)) {
          this._sendMove(peer.transport, pkt);
        }
      }
      return true;
    }
    const clientDimChanged = this._lastClientDim !== pkt.dim;
    this._lastClientDim = pkt.dim;
    return clientDimChanged
      ? this._sendCtrl(this._clientTransport, pkt)
      : this._sendMove(this._clientTransport, pkt);
  }

  syncVisibleChunks(dim, targets) {
    if (this.role !== 'client' || !this._clientTransport || !Array.isArray(targets)) return 0;
    const missing = [];
    for (const tg of targets) {
      const dk = `${dim}:${tg.cx},${tg.cz}`;
      if (this._requestedChunks.has(dk)) continue;
      this._requestedChunks.add(dk);
      missing.push([tg.cx, tg.cz]);
      if (missing.length >= 48) break;
    }
    if (missing.length === 0) return 0;
    this._sendCtrl(this._clientTransport, { type: MSG.CHUNK_REQUEST, dim, coords: missing });
    return missing.length;
  }

  onChunkUnloaded(dim, cx, cz) {
    this._requestedChunks.delete(`${dim || 'overworld'}:${cx},${cz}`);
  }

  onLocalDimensionChanged(dim) {
    if (!this.isOnline) return;
    const keepPrefix = `${dim}:`;
    for (const k of [...this._requestedChunks]) {
      if (!k.startsWith(keepPrefix)) this._requestedChunks.delete(k);
    }
    const st = this._handlers.getLocalState?.() || { x: 0, y: 70, z: 0, yaw: 0, pitch: 0 };
    this.sendLocalState({ ...st, dim }, Date.now(), true);
    if (this.role === 'client') {
      const targets = this._handlers.getTargets?.() || [];
      this.syncVisibleChunks(dim, targets);
    }
  }

  broadcastWorldSync(partial = null) {
    if (this.role !== 'host') return;
    const st = partial || this._handlers.getLocalState?.() || {};
    this._broadcastCtrl({
      type: MSG.WORLD_SYNC,
      worldTime: st.worldTime,
      dayCount: st.dayCount,
      weather: st.weather,
      worldDifficulty: st.worldDifficulty,
    });
  }

  sendChat(text) {
    const clean = typeof text === 'string' ? text.replace(/[\r\n\x00-\x1f]/g, ' ').trim().slice(0, 160) : '';
    if (!clean || !this.isOnline) return false;
    if (this.role === 'host') {
      const pkt = {
        type: MSG.CHAT,
        id: this.localId,
        name: this.localName,
        color: skinSwatchColor(this.localSkin),
        text: clean,
        ts: Date.now(),
      };
      this._broadcastCtrl(pkt);
      this._handlers.onChatMessage?.(pkt);
      return true;
    }
    return this._sendCtrl(this._clientTransport, { type: MSG.CHAT, text: clean });
  }

  shareWaypoint(wp) {
    if (!wp || !this.isOnline) return false;
    const clean = normalizeWaypoints([wp])[0];
    if (!clean) return false;
    if (this.role === 'host') {
      const pkt = {
        type: MSG.WAYPOINT_SHARE,
        id: this.localId,
        name: this.localName,
        color: skinSwatchColor(this.localSkin),
        wp: clean,
        ts: Date.now(),
      };
      this._broadcastCtrl(pkt);
      this._handlers.onWaypointShared?.(pkt);
      return true;
    }
    return this._sendCtrl(this._clientTransport, { type: MSG.WAYPOINT_SHARE, wp: clean });
  }

  setPeerPermission(peerId, role) {
    if (this.role !== 'host') return false;
    const peer = this.peers.get(peerId);
    if (!peer) return false;
    peer.role = role === 'visitor' ? 'visitor' : 'builder';
    this._broadcastCtrl({ type: MSG.PERMISSION, id: peerId, role: peer.role });
    this._handlers.onPeersChanged?.();
    return true;
  }

  setPeerMuted(peerId, muted) {
    if (this.role !== 'host') return false;
    const peer = this.peers.get(peerId);
    if (!peer) return false;
    peer.muted = Boolean(muted);
    this._handlers.onPeersChanged?.();
    return true;
  }

  findPeerByNameOrId(query) {
    const q = String(query || '').trim().toLowerCase();
    if (!q) return null;
    for (const p of this.peers.values()) {
      if (p.id.toLowerCase() === q || p.name.toLowerCase() === q) return p;
    }
    return null;
  }

  kickPeer(peerId, reason = 'Kicked by host') {
    if (this.role !== 'host') return false;
    const peer = this.peers.get(peerId);
    if (!peer) return false;
    const t = peer.transport;
    this._sendCtrl(t, { type: MSG.KICK, reason });
    if (t) {
      t.onclose = null;
      t.onmessage = null;
    }
    this._removePeer(peerId, reason);
    const tm = setTimeout(() => {
      try { t?.close(); } catch { /* noop */ }
    }, 60);
    tm.unref?.();
    return true;
  }

  kickByName(nameOrId, reason = 'Kicked by host') {
    const p = this.findPeerByNameOrId(nameOrId);
    return p ? this.kickPeer(p.id, reason) : false;
  }

  step(dt, nowMs = Date.now(), ctx = null) {
    if (!this.isOnline) return;
    if (this.role === 'host' && nowMs > 0) {
      for (const [pid, p] of [...this.peers]) {
        if (p.lastActiveMs > 0 && nowMs - p.lastActiveMs > 35000) {
          const t = p.transport;
          if (t) {
            t.onclose = null;
            t.onmessage = null;
          }
          this._removePeer(pid, 'timeout');
          try { t?.close(); } catch { /* noop */ }
        }
      }
    }
    const localState = ctx?.localState || this._handlers.getLocalState?.();
    if (localState) this.sendLocalState(localState, nowMs);

    if (nowMs - this._lastPingSentMs >= 2000) {
      this._lastPingSentMs = nowMs;
      if (this.role === 'host') {
        for (const p of this.peers.values()) this._sendCtrl(p.transport, { type: MSG.PING, ts: nowMs });
        this.broadcastWorldSync(localState);
      } else if (this._clientTransport) {
        this._sendCtrl(this._clientTransport, { type: MSG.PING, ts: nowMs });
      }
    }

    if (this.role === 'host' && nowMs - this._lastEntitySyncMs >= 200) {
      this._lastEntitySyncMs = nowMs;
      if (ctx?.mobs && this.peers.size > 0) {
        for (const peer of this.peers.values()) {
          const nearMobs = [];
          for (const m of ctx.mobs) {
            if (!m || m.dead) continue;
            if (isInAOI(peer, { dim: m.dim || 'overworld', x: m.x, z: m.z }, 52)) {
              nearMobs.push({
                id: m.id,
                type: m.type,
                dim: m.dim || 'overworld',
                x: Math.round(m.x * 100) / 100,
                y: Math.round(m.y * 100) / 100,
                z: Math.round(m.z * 100) / 100,
                yaw: Math.round((m.yaw || 0) * 100) / 100,
                hp: m.hp,
                animState: m.animState || 'idle',
              });
              if (nearMobs.length >= 24) break;
            }
          }
          if (nearMobs.length > 0) {
            this._sendCtrl(peer.transport, { type: MSG.ENTITY_SYNC, mobs: nearMobs });
          }
          if (ctx.boss && !ctx.boss.dead && (ctx.boss.dim || 'overworld') === peer.dim) {
            this._sendCtrl(peer.transport, {
              type: MSG.BOSS_SYNC,
              boss: {
                id: ctx.boss.id,
                dim: ctx.boss.dim || 'overworld',
                x: ctx.boss.x,
                y: ctx.boss.y,
                z: ctx.boss.z,
                hp: ctx.boss.hp,
                maxHp: ctx.boss.maxHp,
                phase: ctx.boss.phase,
              },
            });
          }
        }
      }
    }
  }

  getRemotePlayers(nowMs = Date.now(), dimFilter = null) {
    if (!this.isOnline) return [];
    const out = [];
    for (const peer of this.peers.values()) {
      const s = peer.interp?.sample(nowMs) || peer;
      const dim = peer.dim || s.dim || 'overworld';
      if (dimFilter && dim !== dimFilter) continue;
      out.push({
        id: peer.id,
        slot: peer.slot,
        name: peer.name,
        skin: peer.skin,
        role: peer.role,
        ping: peer.ping || 0,
        dim,
        mode: s.mode || peer.mode || 'creative',
        crouching: Boolean(s.crouching),
        flying: Boolean(s.flying),
        gliding: Boolean(s.gliding),
        dead: Boolean(peer.dead),
        x: Number(s.x) || 0,
        y: Number(s.y) || 0,
        z: Number(s.z) || 0,
        yaw: Number(s.yaw) || 0,
        pitch: Number(s.pitch) || 0,
        anim: s.anim || 'idle',
        animPhase: Number(s.animPhase) || 0,
        heldId: Number(s.heldId) || 0,
        swing: Number(s.swing) || 0,
      });
    }
    return out;
  }

  exportJoinedWorldSave(state) {
    if (!state?.world) return null;
    return serialize({
      id: `mp_${Date.now().toString(36)}`,
      name: `${this.roomName || 'Multiplayer'} (Copy)`,
      seedText: this._hostSeedText || state.currentSeedText || '',
      seed: state.world.seed,
      activeDim: state.world.activeDim,
      mode: state.mode,
      worldDifficulty: state.worldDifficulty,
      survivalDifficulty: state.survivalDifficulty,
      gen: 4,
      player: {
        x: state.player.pos.x,
        y: state.player.pos.y,
        z: state.player.pos.z,
        yaw: state.player.yaw,
        pitch: state.player.pitch,
      },
      spawn: state.spawn,
      health: state.health,
      hunger: state.hunger,
      temperature: state.temperature,
      time: state.worldTime,
      dayCount: state.dayCount,
      world: state.world,
      hotbar: state.hotbar,
      inventory: state.inventory,
      equipment: state.equipment,
      discoveredRecipes: state.discoveredRecipes,
      defeatedBosses: state.defeatedBosses,
      astralWings: state.astralWings,
      waypoints: state.waypoints,
      quests: state.quests,
      npcs: state.npcs,
      reputation: state.reputation,
      companion: state.companion,
      npcStates: state.npcStates,
      xp: state.xp,
      xpLevel: state.xpLevel,
      codex: state.codex,
      vehicles: state.vehicles,
      rails: state.rails,
      minecarts: state.minecarts,
    });
  }

  closeRoom(reason = 'Host closed the room') {
    const delayed = [];
    if (this.role === 'host') {
      this._broadcastCtrl({ type: MSG.ROOM_CLOSED, reason });
      for (const p of this.peers.values()) {
        if (p.transport) {
          p.transport.onclose = null;
          p.transport.onmessage = null;
          delayed.push(p.transport);
        }
      }
      this.peers.clear();
      this.slotToPeerId.clear();
      if (this._signalingUrl && this.roomCode && typeof fetch === 'function') {
        try {
          fetch(`${this._signalingUrl}/room/${encodeURIComponent(this.roomCode)}`, {
            method: 'DELETE',
            headers: this._hostToken ? { 'X-Host-Token': this._hostToken } : {},
          }).catch(() => {});
        } catch { /* noop */ }
      }
    }
    this.disconnect(reason);
    if (delayed.length > 0) {
      const tm = setTimeout(() => {
        for (const t of delayed) {
          try { t.close(); } catch { /* noop */ }
        }
      }, 60);
      tm.unref?.();
    }
  }

  disconnect(reason = '') {
    if (this._pollTimer) {
      clearInterval(this._pollTimer);
      this._pollTimer = null;
    }
    this._pollBusy = false;
    this._hostToken = '';
    this._lastHostDim = 'overworld';
    this._lastClientDim = 'overworld';
    for (const ad of this._pendingOffers.values()) {
      try { ad.close(); } catch { /* noop */ }
    }
    this._pendingOffers.clear();
    for (const p of this.peers.values()) {
      try {
        if (p.transport) {
          p.transport.onclose = null;
          p.transport.close();
        }
      } catch { /* noop */ }
    }
    if (this._clientTransport) {
      try {
        this._clientTransport.onclose = null;
        this._clientTransport.close();
      } catch { /* noop */ }
      this._clientTransport = null;
    }
    this.peers.clear();
    this.slotToPeerId.clear();
    this._pendingOps.clear();
    this._requestedChunks.clear();
    const wasOnline = this.role !== 'offline';
    this.role = 'offline';
    this.roomCode = '';
    this.pingMs = 0;
    this.statusText = reason || '';
    if (wasOnline) this._handlers.onPeersChanged?.();
  }
}

// ---- 遠端玩家渲染、影子（3D 太陽投影 + 全等級接地陰影）、碰撞與小地圖工具 ----
export function buildHeldItemDescriptor(heldId) {
  const id = Number(heldId) || 0;
  if (!id) return null;
  if (id === B.Torch || id === B.Lantern || id === 1113) {
    return { kind: 'lantern', color: [0.28, 0.24, 0.20], glowColor: [1.0, 0.86, 0.44] };
  }
  if (id === B.GlowCrystal || id === B.SeaLanternBlock) {
    return { kind: 'lantern', color: [0.28, 0.62, 0.64], glowColor: [0.46, 0.96, 0.90] };
  }
  if (id >= 1000) {
    const it = itemOf(id);
    if (!it) return null;
    const col = hexToRgb01(it.color, [0.76, 0.84, 0.92]);
    if (it.key === 'RecurveBow') return { kind: 'bow', color: col };
    if (it.key === 'ResonanceStaff' || it.key === 'NatureStaff') return { kind: 'staff', color: col };
    if (it.cat === 'weapon') return { kind: 'weapon', color: col };
    if (it.cat === 'tool') return { kind: 'tool', color: col };
    return { kind: 'block', color: col };
  }
  const tileIdx = blockTile(id, 2);
  const rgb = DEFAULT_TILES_RGB[tileIdx];
  const col = rgb ? [rgb[0] / 255, rgb[1] / 255, rgb[2] / 255] : [0.68, 0.72, 0.70];
  return { kind: 'block', color: col };
}

export function buildRemotePlayersGeometry(remotePlayers, activeDim = 'overworld', nowSec = 0) {
  if (!Array.isArray(remotePlayers) || remotePlayers.length === 0) {
    return { positions: new Float32Array(0), colors: new Float32Array(0) };
  }
  const pos = [];
  const col = [];
  for (const p of remotePlayers) {
    if (!p || p.dead || p.mode === 'spectator') continue;
    if (activeDim && (p.dim || 'overworld') !== activeDim) continue;
    const animState = p.swing > 0.05 ? 'attack' : (p.anim || 'idle');
    const phase = p.swing > 0.05 ? (1 - p.swing) * Math.PI : ((p.animPhase || 0) + nowSec * 0.6);
    const pose = sampleAnimationPose('humanoid', animState, phase, 0, p.pitch || 0);
    const palette = skinToRigPalette(p.skin);
    const customOverlays = skinToOverlayBoxes(p.skin);
    const heldItem = buildHeldItemDescriptor(p.heldId);
    const yOff = p.crouching ? -0.18 : 0;
    appendRigGeometry(pos, col, 'humanoid', pose, { x: p.x, y: p.y + yOff, z: p.z }, p.yaw || 0, 0.96, palette, null, {
      customOverlays,
      heldItem,
    });
  }
  return { positions: new Float32Array(pos), colors: new Float32Array(col) };
}

export function buildLocalPlayerShadowGeometry(player, skin, animState = 'idle', animPhase = 0, nowSec = 0, mode = 'creative', heldId = 0) {
  if (!player?.pos || mode === 'spectator') return new Float32Array(0);
  const pos = [];
  const col = [];
  const effAnim = player.crouching && animState === 'idle' ? 'crouch' : animState;
  const pose = sampleAnimationPose('humanoid', effAnim, animPhase + nowSec * 0.4, 0, player.pitch || 0);
  const palette = skinToRigPalette(skin || DEFAULT_PLAYER_SKIN);
  const customOverlays = skinToOverlayBoxes(skin || DEFAULT_PLAYER_SKIN);
  const heldItem = buildHeldItemDescriptor(heldId);
  const yOff = player.crouching ? -0.18 : 0;
  appendRigGeometry(
    pos,
    col,
    'humanoid',
    pose,
    { x: player.pos.x, y: player.pos.y + yOff, z: player.pos.z },
    player.yaw || 0,
    0.96,
    palette,
    null,
    { customOverlays, heldItem },
  );
  return new Float32Array(pos);
}

function findGroundYBelow(world, x, y, z) {
  if (!world || typeof world.get !== 'function') return null;
  const bx = Math.floor(x);
  const bz = Math.floor(z);
  const fx = x - bx;
  const fz = z - bz;
  const startY = Math.min(HEIGHT - 1, Math.floor(y + 0.35));
  const minY = Math.max(0, startY - 8);
  const hasMeta = typeof world.getMeta === 'function';
  for (let iy = startY; iy >= minY; iy--) {
    const b = world.get(bx, iy, bz, 0);
    if (!b) continue;
    const meta = hasMeta ? world.getMeta(bx, iy, bz) : 0;
    const box = blockCollisionBox(b, meta);
    if (!box) continue;
    if (fx >= box[0] - 0.3 && fx <= box[3] + 0.3 && fz >= box[2] - 0.3 && fz <= box[5] + 0.3) {
      const top = iy + box[4];
      if (top <= y + 0.45) return top;
    }
  }
  return null;
}

function appendContactShadowDisc(pos, col, cx, gy, cz, radius, alpha) {
  const segs = 12;
  const y = gy + 0.015;
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    pos.push(
      cx, y, cz,
      cx + Math.cos(a0) * radius, y, cz + Math.sin(a0) * radius,
      cx + Math.cos(a1) * radius, y, cz + Math.sin(a1) * radius,
    );
    col.push(
      alpha, alpha, alpha,
      alpha * 0.14, alpha * 0.14, alpha * 0.14,
      alpha * 0.14, alpha * 0.14, alpha * 0.14,
    );
  }
}

export function buildPlayerShadowDecals(world, localPlayer, remotePlayers = [], activeDim = 'overworld', localMode = 'creative') {
  const pos = [];
  const col = [];
  const actors = [];
  if (localPlayer?.pos && localMode !== 'spectator') {
    actors.push({ x: localPlayer.pos.x, y: localPlayer.pos.y, z: localPlayer.pos.z, crouching: localPlayer.crouching });
  }
  if (Array.isArray(remotePlayers)) {
    for (const p of remotePlayers) {
      if (!p || p.dead || p.mode === 'spectator') continue;
      if (activeDim && (p.dim || 'overworld') !== activeDim) continue;
      actors.push(p);
    }
  }
  for (const a of actors) {
    const gy = findGroundYBelow(world, a.x, a.y, a.z);
    if (gy === null) continue;
    const h = Math.max(0, a.y - gy);
    if (h > 6.5) continue;
    const fade = Math.max(0, 1 - h / 6.5);
    const radius = (a.crouching ? 0.45 : 0.40) * (0.58 + 0.42 * fade);
    const alpha = 0.46 * fade * fade;
    if (alpha > 0.02) appendContactShadowDisc(pos, col, a.x, gy, a.z, radius, alpha);
  }
  return { positions: new Float32Array(pos), colors: new Float32Array(col) };
}

export function getRemotePlayerCollisionBoxes(remotePlayers, activeDim = 'overworld') {
  return collectPlayerBoxes(remotePlayers, activeDim);
}

export function getRemotePlayerMinimapMarkers(remotePlayers, activeDim = 'overworld') {
  if (!Array.isArray(remotePlayers)) return [];
  const out = [];
  for (const p of remotePlayers) {
    if (!p || p.dead || (p.dim || 'overworld') !== activeDim) continue;
    out.push({
      kind: 'player',
      id: p.id,
      name: p.name,
      x: p.x,
      z: p.z,
      yaw: p.yaw || 0,
      dim: p.dim || 'overworld',
      color: skinSwatchColor(p.skin),
    });
  }
  return out;
}

export function projectNameplates(remotePlayers, activeDim, vp, viewW, viewH, eyePos) {
  if (!Array.isArray(remotePlayers) || !vp || !viewW || !viewH) return [];
  const out = [];
  for (const p of remotePlayers) {
    if (!p || p.dead || p.mode === 'spectator') continue;
    if ((p.dim || 'overworld') !== activeDim) continue;
    const dist = eyePos ? Math.hypot(p.x - eyePos.x, (p.y + 1.5) - eyePos.y, p.z - eyePos.z) : 0;
    if (dist > 48) continue;
    const hx = p.x;
    const hy = p.y + (p.crouching ? CROUCH_BODY : BODY) + 0.42;
    const hz = p.z;
    const cx = vp[0] * hx + vp[4] * hy + vp[8] * hz + vp[12];
    const cy = vp[1] * hx + vp[5] * hy + vp[9] * hz + vp[13];
    const cw = vp[3] * hx + vp[7] * hy + vp[11] * hz + vp[15];
    if (cw <= 0.05) continue;
    const ndcX = cx / cw;
    const ndcY = cy / cw;
    if (ndcX < -1.05 || ndcX > 1.05 || ndcY < -1.05 || ndcY > 1.05) continue;
    out.push({
      id: p.id,
      name: p.name,
      role: p.role,
      color: skinSwatchColor(p.skin),
      x: (ndcX * 0.5 + 0.5) * viewW,
      y: (0.5 - ndcY * 0.5) * viewH,
      dist,
    });
  }
  return out;
}
