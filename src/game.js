// 遊戲主迴圈、輸入、存檔、設定、創造／生存玩法與 UI。
import { HEIGHT, SEA, B, key, chunkCoord } from './constants.js';
import { BLOCKS, DEFAULT_HOTBAR, blockOf, blockTile } from './blocks.js';
import { elevation, findSpawn, biomeAt } from './worldgen.js';
import { seedOf } from './noise.js';
import { World } from './world.js';
import { meshChunk, ATLAS_COLS } from './mesh.js';
import { atlas } from './textures.js';
import { Player, collides, overlaps, ray, fallDamage } from './physics.js';
import { loadSettings, saveSettings } from './settings.js';
import { WORLDS_KEY, worldKey, serialize, deserialize, summaryOf } from './save.js';
import { createInventory, normalizeInventory, addItem, removeItem, countItem, canCraft, craft, RECIPES, MAX_STACK } from './inventory.js';
import { AudioEngine } from './audio.js';
import { skyState } from './renderer.js';
import { t, COMPASS, localizedBlockName, localizedRecipeName, localizedBiomeName } from './i18n.js';
import { initTouch } from './touch.js';
import { Minimap } from './minimap.js';
import { MAX_WAYPOINTS, WAYPOINT_COLORS, normalizeWaypoints, addWaypoint, removeWaypoint, waypointBearing } from './waypoints.js';
import { ParticleSystem, WildlifeManager } from './wildlife.js';

const $ = (id) => document.getElementById(id);
const input = (id) => $(id);
const RING_C = 87.96;

export function start(factory) {
  const canvas = $('view'), menu = $('menu'), hud = $('hud'), play = $('play'), seed = input('seed'),
    worldname = input('worldname'), modeSelect = $('mode'), newworld = $('newworld'), debugpanel = $('debugpanel');
  let renderer;
  try {
    renderer = factory(canvas);
  } catch (e) {
    $('error').textContent = String(e);
    play.disabled = true;
    return;
  }

  const settings = loadSettings();
  let storageOk = true;
  try {
    localStorage.setItem('bth.probe', '1');
    localStorage.removeItem('bth.probe');
  } catch {
    storageOk = false;
  }

  let world = new World(seedOf(seed.value)), player = new Player(), selected = 1,
    playing = false, started = false, ready = false, hit = null, metrics = { calls: 0, triangles: 0, bytes: 0 },
    acc = 0, noticeUntil = 0, frames = 0, fps = 0, frameMs = 0, lastStat = performance.now(), last = lastStat,
    lastAutoSave = lastStat, lastJob = 0, maxJob = 0, preview = true,
    targets = world.target(0, 0, settings.radius), targetKey = '', lastHitName = '', lastCompassText = '',
    currentWorldId = null, currentWorldName = '', currentSeedText = seed.value, worldCreated = 0, worldTime = 0.22,
    mode = modeSelect.value === 'survival' ? 'survival' : 'creative',
    inventory = createInventory(), health = 20, oxygen = 10, lastDamageAgo = 99, drownAcc = 0, regenAcc = 0,
    spawn = { x: 0.5, y: SEA + 12, z: 0.5 }, dead = false, modalMode = null,
    mouseHeld = false, mineTarget = '', mineProgress = 0, invSwapIdx = -1;

  const hotbar = [...DEFAULT_HOTBAR];
  const keys = new Set();
  const a = atlas();
  const audio = new AudioEngine(settings.volume);
  const minimap = new Minimap($('minimap'));
  const particles = new ParticleSystem();
  const wildlife = new WildlifeManager();
  let waypoints = [];
  let wpColor = WAYPOINT_COLORS[0];
  let stepDist = 0, wasInWater = false, wantScreenshot = false, lastDialogFocus = null;
  let worldGenId = 0;
  const inFlight = new Set(), streamed = new Set();
  let worker = null;
  try {
    if (typeof window.__BTH_WORKER_SRC__ === 'string') {
      const blob = new Blob([window.__BTH_WORKER_SRC__], { type: 'text/javascript' });
      worker = new Worker(URL.createObjectURL(blob));
    } else {
      worker = new Worker('worker.js', { type: 'module' });
    }
  } catch {
    worker = null;
  }
  if (worker) {
    worker.onmessage = (e) => {
      const m = e.data;
      if (!m || m.type !== 'built') return;
      const k = key(m.cx, m.cz);
      inFlight.delete(k);
      if (m.genId !== worldGenId) return;
      if (!targets.some(t => t.cx === m.cx && t.cz === m.cz)) return;
      const t0 = performance.now();
      world.putChunk(m.cx, m.cz, m.blocks);
      renderer.put(k, { cx: m.cx, cz: m.cz, opaque: m.opaque, water: m.water });
      streamed.add(k);
      lastJob = performance.now() - t0;
      maxJob = Math.max(maxJob, lastJob);
      ready = targets.every(a => streamed.has(key(a.cx, a.cz))) && world.dirty.size === 0 && inFlight.size === 0;
    };
    worker.onerror = () => {
      worker?.terminate();
      worker = null;
      inFlight.clear();
    };
  }
  function syncWorkerReset() {
    worldGenId++;
    inFlight.clear();
    streamed.clear();
    if (!worker) return;
    world.dirty.clear();
    const edits = {};
    for (const [ck, m] of world.edits) {
      if (m.size > 0) edits[ck] = [...m.entries()];
    }
    worker.postMessage({ type: 'reset', seed: world.seed, edits });
  }
  const tr = (k, vars) => t(settings.language, k, vars);
  const bName = (id) => localizedBlockName(id, settings.language);

  const show = (s) => {
    $('notice').textContent = s;
    $('notice').classList.add('on');
    noticeUntil = performance.now() + 2200;
  };
  if (!storageOk) show('無法使用本機儲存，進度不會保留');

  const resize = () => renderer.resize(innerWidth, innerHeight, Math.min(1, devicePixelRatio || 1) * settings.quality);
  addEventListener('resize', resize);
  resize();

  function makeIcon(blkId, size = 16) {
    const c = document.createElement('canvas');
    c.width = c.height = 16;
    c.style.width = `${size}px`;
    c.style.height = `${size}px`;
    if (blkId > 0) {
      const tIdx = blockTile(blkId, 2);
      c.getContext('2d').drawImage(a, (tIdx % ATLAS_COLS) * 16, Math.floor(tIdx / ATLAS_COLS) * 16, 16, 16, 0, 0, 16, 16);
    }
    return c;
  }

  function renderVitals() {
    if (mode !== 'survival') return;
    let hStr = '';
    for (let i = 0; i < 10; i++) {
      const hp = health - i * 2;
      hStr += hp >= 2 ? '♥' : hp === 1 ? '❥' : '♡';
    }
    $('hearts').textContent = `${hStr} ${health}/20`;
    if (oxygen < 9.95 || player.submerged(world)) {
      const bubbles = Math.max(0, Math.ceil(oxygen));
      $('oxygen').textContent = `${tr('oxygenLabel')} ${'●'.repeat(bubbles)}${'○'.repeat(10 - bubbles)}`;
    } else {
      $('oxygen').textContent = '';
    }
  }

  function syncModeUI() {
    $('modeTag').textContent = mode === 'survival' ? tr('modeSurvival') : tr('modeCreative');
    $('hudMode').textContent = mode === 'survival' ? tr('hudSurvival') : tr('hudCreative');
    $('vitals').hidden = mode !== 'survival';
    touch.setCreative(mode === 'creative');
    renderVitals();
  }

  function applyLanguage() {
    document.documentElement.lang = settings.language;
    for (const el of document.querySelectorAll('[data-i18n]')) {
      el.textContent = tr(el.dataset.i18n);
    }
    $('heroDesc').innerHTML = tr('heroDesc');
    worldname.placeholder = tr('worldNamePlaceholder');
    $('wpName').placeholder = tr('wpNamePlaceholder');
    $('minimap').setAttribute('aria-label', tr('mapAria'));
    $('pause').textContent = tr('pauseBtn');
    $('menu-label').textContent = started ? (currentWorldName || tr('pausedTitle')) : tr('startTitle');
    play.innerHTML = `${started ? tr('resumeBtn') : tr('startBtn')} <span>→</span>`;
    syncModeUI();
    renderHotbar();
    renderWorlds();
    lastCompassText = '';
    if ($('wpDialog').open) renderWpModal();
  }
  modeSelect.onchange = () => {
    if (!started) {
      mode = modeSelect.value === 'survival' ? 'survival' : 'creative';
      syncModeUI();
      renderHotbar();
    }
  };

  function readWorldsIndex() {
    if (!storageOk) return [];
    try {
      const raw = localStorage.getItem(WORLDS_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  }

  function writeWorldsIndex(list) {
    if (!storageOk) return false;
    try {
      localStorage.setItem(WORLDS_KEY, JSON.stringify(list));
      return true;
    } catch {
      return false;
    }
  }

  function writeCurrentWorld() {
    if (!started || !currentWorldId || !storageOk) return false;
    const now = Date.now();
    const data = {
      id: currentWorldId,
      name: currentWorldName,
      seedText: currentSeedText,
      seed: world.seed,
      mode,
      gen: 3,
      created: worldCreated || now,
      updated: now,
      player: { x: player.pos.x, y: player.pos.y, z: player.pos.z, yaw: player.yaw, pitch: player.pitch },
      spawn: { ...spawn },
      health,
      time: worldTime,
      world,
      hotbar: [...hotbar],
      inventory: mode === 'survival' ? inventory : null,
      waypoints: normalizeWaypoints(waypoints),
    };
    const json = serialize(data);
    try {
      localStorage.setItem(worldKey(currentWorldId), json);
      const list = readWorldsIndex().filter(w => w.id !== currentWorldId);
      list.unshift(summaryOf(JSON.parse(json)));
      writeWorldsIndex(list);
      return true;
    } catch {
      show('儲存失敗（空間不足或無法寫入本機儲存）');
      return false;
    }
  }

  function autosave(notify = false) {
    if (!started || !currentWorldId) return false;
    const ok = writeCurrentWorld();
    if (ok && notify) show(tr('savedNotice'));
    return ok;
  }

  function resetMining() {
    mineTarget = '';
    mineProgress = 0;
    $('mineRing').hidden = true;
    $('mineArc').setAttribute('stroke-dashoffset', String(RING_C));
  }

  function reset(s) {
    for (const k of world.chunks.keys()) renderer.remove(k);
    world = new World(seedOf(s));
    player = new Player();
    const sp = findSpawn(world.seed);
    world.load(chunkCoord(sp.x), chunkCoord(sp.z));
    player.pos = { x: sp.x + .5, y: sp.y, z: sp.z + .5 };
    while (collides(world, player.pos) && player.pos.y < HEIGHT + 1) player.pos.y++;
    spawn = { ...player.pos };
    player.pitch = -.08;
    let best = Infinity;
    player.yaw = .72;
    for (let j = 0; j < 16; j++) {
      const angle = j * Math.PI / 8, h = elevation(sp.x - Math.round(22 * Math.sin(angle)), sp.z - Math.round(22 * Math.cos(angle)), world.seed);
      if (h < best) {
        best = h;
        player.yaw = angle;
      }
    }
    targetKey = '';
    lastCompassText = '';
    ready = false;
    acc = 0;
    hit = null;
    preview = true;
    dead = false;
    modalMode = null;
    health = 20;
    oxygen = 10;
    lastDamageAgo = 99;
    drownAcc = 0;
    regenAcc = 0;
    wasInWater = false;
    waypoints = [];
    particles.clear();
    wildlife.reset();
    minimap.reset();
    inventory = createInventory();
    resetMining();
    syncWorkerReset();
    updateTargets();
  }

  function updateTargets() {
    const cx = chunkCoord(player.pos.x), cz = chunkCoord(player.pos.z), k = `${cx},${cz},${settings.radius}`;
    if (k === targetKey) return;
    targetKey = k;
    ready = false;
    targets = world.target(player.pos.x, player.pos.z, settings.radius);
    const want = new Set(targets.map(t => key(t.cx, t.cz)));
    for (const [ck, c] of world.chunks) {
      if (!want.has(ck)) {
        renderer.remove(ck);
        world.unload(c.cx, c.cz);
        inFlight.delete(ck);
        streamed.delete(ck);
        worker?.postMessage({ type: 'unload', cx: c.cx, cz: c.cz });
      }
    }
  }

  function scheduleChunkJob() {
    const t = performance.now();
    let didWork = false;
    if (worker) {
      while (inFlight.size < 4) {
        const next = targets.find(a => {
          const ak = key(a.cx, a.cz);
          return !streamed.has(ak) && !inFlight.has(ak);
        });
        if (!next) break;
        const nk = key(next.cx, next.cz);
        inFlight.add(nk);
        worker.postMessage({ type: 'build', genId: worldGenId, cx: next.cx, cz: next.cz });
      }
      const neighborReady = targets.find(a =>
        world.dirty.has(key(a.cx, a.cz)) &&
        [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([x, z]) =>
          world.chunks.has(key(a.cx + x, a.cz + z)) || !targets.some(n => n.cx === a.cx + x && n.cz === a.cz + z)));
      const fallbackDirty = !neighborReady && targets.every(a => world.chunks.has(key(a.cx, a.cz)))
        ? targets.map(a => key(a.cx, a.cz)).find(dk => world.dirty.has(dk))
        : null;
      const dk = neighborReady ? key(neighborReady.cx, neighborReady.cz) : fallbackDirty;
      if (dk) {
        world.dirty.delete(dk);
        const c = world.chunks.get(dk);
        if (c) {
          renderer.put(dk, meshChunk(world, c));
          streamed.add(dk);
          didWork = true;
        }
      }
      ready = targets.every(a => streamed.has(key(a.cx, a.cz))) && world.dirty.size === 0 && inFlight.size === 0;
    } else {
      const neighborReady = targets.find(a =>
        world.dirty.has(key(a.cx, a.cz)) &&
        [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([x, z]) =>
          world.chunks.has(key(a.cx + x, a.cz + z)) || !targets.some(n => n.cx === a.cx + x && n.cz === a.cz + z)));
      if (neighborReady) {
        const k = key(neighborReady.cx, neighborReady.cz);
        world.dirty.delete(k);
        const c = world.chunks.get(k);
        if (c) { renderer.put(k, meshChunk(world, c)); didWork = true; }
      } else {
        const missing = targets.find(a => !world.chunks.has(key(a.cx, a.cz)));
        if (missing) { world.load(missing.cx, missing.cz); didWork = true; }
        else if (world.dirty.size) {
          const k = targets.map(a => key(a.cx, a.cz)).find(dk => world.dirty.has(dk));
          if (k) {
            world.dirty.delete(k);
            const c = world.chunks.get(k);
            if (c) { renderer.put(k, meshChunk(world, c)); didWork = true; }
          }
        }
      }
      ready = targets.every(a => world.chunks.has(key(a.cx, a.cz))) && world.dirty.size === 0;
    }
    if (didWork) {
      lastJob = performance.now() - t;
      maxJob = Math.max(maxJob, lastJob);
    }
  }

  const touch = initTouch({
    setKey(code, down) {
      if (down) keys.add(code);
      else keys.delete(code);
    },
    look(dx, dy) {
      if (!playing) return;
      const sens = settings.sensitivity * .0045;
      player.yaw = (player.yaw - dx * sens) % (Math.PI * 2);
      player.pitch = Math.max(-1.53, Math.min(1.53, player.pitch - dy * sens * (settings.invertY ? -1 : 1)));
    },
    breakStart() {
      if (!playing) return;
      audio.unlock();
      if (mode === 'creative') {
        hit = ray(world, player.eye(), player.direction());
        if (hit) breakBlock(hit);
      } else {
        mouseHeld = true;
      }
    },
    breakEnd() {
      mouseHeld = false;
      resetMining();
    },
    place() {
      if (playing) {
        audio.unlock();
        placeBlock();
      }
    },
    fly() {
      if (playing && mode === 'creative') {
        player.flying = !player.flying;
        player.vy = 0;
        show(tr(player.flying ? 'flyOn' : 'flyOff'));
      }
    },
    inv() { if (playing) openInventory(); },
    pause() {
      if (!playing) return;
      if (document.pointerLockElement === canvas) document.exitPointerLock();
      else pause();
    },
  });

  function renderHotbar() {
    const bar = $('hotbar');
    bar.innerHTML = '';
    for (let i = 1; i <= 9; i++) {
      const b = document.createElement('button');
      b.className = 'slot';
      const slot = mode === 'survival' ? inventory[i - 1] : null;
      const blkId = mode === 'survival' ? (slot ? slot.id : 0) : hotbar[i - 1];
      const title = blkId ? bName(blkId) : tr('emptySlot');
      b.title = title;
      b.setAttribute('aria-label', title);
      const n = document.createElement('b');
      n.textContent = String(i);
      b.append(n);
      if (blkId) b.append(makeIcon(blkId, 28));
      if (mode === 'survival' && slot && slot.count > 0) {
        const cnt = document.createElement('span');
        cnt.className = 'cnt';
        cnt.textContent = String(slot.count);
        b.append(cnt);
      }
      b.addEventListener('mousedown', e => e.stopPropagation());
      b.onclick = () => choose(i);
      bar.append(b);
    }
    choose(selected);
  }

  function choose(n) {
    selected = ((n - 1 + 9) % 9) + 1;
    Array.from($('hotbar').children).forEach((x, i) => x.classList.toggle('active', i + 1 === selected));
    if (mode === 'survival') {
      const s = inventory[selected - 1];
      $('selected').textContent = s ? `${bName(s.id)} × ${s.count}` : tr('emptyHand');
    } else {
      $('selected').textContent = `${bName(hotbar[selected - 1])} · ∞`;
    }
  }
  renderHotbar();
  syncModeUI();

  function openDialog(dlg) {
    lastDialogFocus = document.activeElement;
    dlg.showModal();
    const first = dlg.querySelector('button, input, select');
    first?.focus?.();
  }

  function renderInvModal() {
    const body = $('invBody');
    body.innerHTML = '';
    if (mode === 'creative') {
      $('invTitle').textContent = tr('blockPickerTitle');
      const grid = document.createElement('div');
      grid.className = 'inv-grid';
      for (const blk of BLOCKS.filter(b => b.placeable)) {
        const btn = document.createElement('button');
        btn.className = 'inv-slot';
        if (hotbar[selected - 1] === blk.id) btn.classList.add('pick');
        const nm = bName(blk.id);
        btn.title = nm;
        btn.setAttribute('aria-label', nm);
        btn.append(makeIcon(blk.id, 26));
        btn.onclick = () => {
          hotbar[selected - 1] = blk.id;
          renderHotbar();
          closeInventory(true);
          show(tr('pickedSlot', { slot: selected, name: nm }));
        };
        grid.append(btn);
      }
      body.append(grid);
      return;
    }

    $('invTitle').textContent = tr('invTitle');
    const tip = document.createElement('div');
    tip.className = 'inv-sep';
    tip.textContent = invSwapIdx >= 0 ? tr('invSwapTip') : tr('invTip');
    body.append(tip);

    const grid = document.createElement('div');
    grid.className = 'inv-grid';
    for (let i = 0; i < inventory.length; i++) {
      const s = inventory[i];
      const btn = document.createElement('button');
      btn.className = 'inv-slot';
      if (i < 9) btn.classList.add('hot');
      if (invSwapIdx === i) btn.classList.add('pick');
      btn.title = s ? `${bName(s.id)} × ${s.count}` : tr('emptySlot');
      btn.setAttribute('aria-label', btn.title);
      if (s) {
        btn.append(makeIcon(s.id, 24));
        const cnt = document.createElement('span');
        cnt.className = 'cnt';
        cnt.textContent = String(s.count);
        btn.append(cnt);
      }
      btn.onclick = () => {
        if (invSwapIdx < 0) {
          if (inventory[i]) invSwapIdx = i;
        } else if (invSwapIdx === i) {
          invSwapIdx = -1;
        } else {
          const aSlot = inventory[invSwapIdx], bSlot = inventory[i];
          if (aSlot && bSlot && aSlot.id === bSlot.id && bSlot.count < MAX_STACK) {
            const mv = Math.min(aSlot.count, MAX_STACK - bSlot.count);
            bSlot.count += mv;
            aSlot.count -= mv;
            if (aSlot.count <= 0) inventory[invSwapIdx] = null;
          } else {
            inventory[invSwapIdx] = bSlot;
            inventory[i] = aSlot;
          }
          invSwapIdx = -1;
        }
        renderHotbar();
        renderInvModal();
      };
      grid.append(btn);
    }
    body.append(grid);

    const cHead = document.createElement('div');
    cHead.className = 'inv-sep';
    cHead.textContent = tr('craftHead');
    body.append(cHead);

    const cList = document.createElement('div');
    cList.className = 'craft-list';
    for (const r of RECIPES) {
      const btn = document.createElement('button');
      btn.className = 'craft-btn';
      btn.disabled = !canCraft(inventory, r);
      const nameSpan = document.createElement('span');
      nameSpan.textContent = localizedRecipeName(r, settings.language);
      const costSpan = document.createElement('span');
      costSpan.className = 'craft-cost';
      costSpan.textContent = r.cost.map(([id, q]) => `${bName(id)} ${countItem(inventory, id)}/${q}`).join(' + ');
      btn.append(nameSpan, costSpan);
      btn.onclick = () => {
        if (craft(inventory, r)) {
          renderHotbar();
          renderInvModal();
        }
      };
      cList.append(btn);
    }
    body.append(cList);
  }

  function openInventory() {
    if (!playing || dead) return;
    modalMode = 'inventory';
    playing = false;
    keys.clear();
    mouseHeld = false;
    resetMining();
    invSwapIdx = -1;
    renderInvModal();
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    openDialog($('invDialog'));
  }

  function closeInventory(resume = true) {
    modalMode = null;
    if ($('invDialog').open) $('invDialog').close();
    if (resume && started && !dead) enterPlay(true);
  }

  $('invClose').onclick = () => closeInventory(true);
  $('invDialog').addEventListener('cancel', (e) => {
    e.preventDefault();
    closeInventory(true);
  });

  function renderWpColors() {
    const box = $('wpColors');
    box.innerHTML = '';
    for (const hex of WAYPOINT_COLORS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'wp-swatch' + (wpColor === hex ? ' active' : '');
      btn.style.backgroundColor = hex;
      btn.title = hex;
      btn.setAttribute('aria-label', hex);
      btn.setAttribute('aria-checked', String(wpColor === hex));
      btn.setAttribute('role', 'radio');
      btn.onclick = () => {
        wpColor = hex;
        renderWpColors();
      };
      box.append(btn);
    }
  }

  function renderWpModal() {
    renderWpColors();
    const list = $('wpList');
    list.innerHTML = '';
    if (!waypoints.length) {
      const empty = document.createElement('div');
      empty.className = 'wp-empty';
      empty.textContent = tr('wpEmpty');
      list.append(empty);
      return;
    }
    for (const wp of waypoints) {
      const row = document.createElement('div');
      row.className = 'wp-item';
      const dot = document.createElement('span');
      dot.className = 'wp-dot';
      dot.style.backgroundColor = wp.color;
      const meta = document.createElement('div');
      meta.className = 'wp-meta';
      const name = document.createElement('div');
      name.className = 'wp-name';
      name.textContent = wp.name;
      const { dist } = waypointBearing(player.pos.x, player.pos.z, player.yaw, wp);
      const coords = document.createElement('div');
      coords.className = 'wp-coords';
      coords.textContent = `X ${Math.round(wp.x)} · Y ${Math.round(wp.y)} · Z ${Math.round(wp.z)} · ${Math.round(dist)}m`;
      meta.append(name, coords);

      const btns = document.createElement('div');
      btns.className = 'wp-btns';

      const tp = document.createElement('button');
      tp.type = 'button';
      tp.textContent = tr('wpTpBtn');
      if (mode !== 'creative') {
        tp.disabled = true;
        tp.title = tr('wpTpCreativeOnly');
      }
      tp.onclick = () => {
        if (mode !== 'creative') return;
        player.pos = { x: wp.x, y: wp.y, z: wp.z };
        player.vy = 0;
        player.fallStartY = null;
        updateTargets();
        minimap.reset();
        closeWpDialog(true);
        show(tr('wpTeleported', { name: wp.name }));
      };

      const del = document.createElement('button');
      del.type = 'button';
      del.textContent = tr('wpDelBtn');
      del.onclick = () => {
        waypoints = removeWaypoint(waypoints, wp.id);
        minimap.reset();
        autosave(false);
        renderWpModal();
        show(tr('wpRemoved', { name: wp.name }));
      };

      btns.append(tp, del);
      row.append(dot, meta, btns);
      list.append(row);
    }
  }

  function openWpDialog() {
    if (!playing || dead) return;
    modalMode = 'waypoints';
    playing = false;
    keys.clear();
    mouseHeld = false;
    resetMining();
    $('wpName').value = '';
    renderWpModal();
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    openDialog($('wpDialog'));
  }

  function closeWpDialog(resume = true) {
    modalMode = null;
    if ($('wpDialog').open) $('wpDialog').close();
    if (resume && started && !dead) enterPlay(true);
  }

  $('wpClose').onclick = () => closeWpDialog(true);
  $('wpDialog').addEventListener('cancel', (e) => {
    e.preventDefault();
    closeWpDialog(true);
  });
  $('wpAdd').onclick = () => {
    if (waypoints.length >= MAX_WAYPOINTS) {
      show(tr('wpFull', { max: MAX_WAYPOINTS }));
      return;
    }
    const rawName = $('wpName').value.trim();
    const wpName = rawName || tr('wpDefaultName', { n: waypoints.length + 1 });
    waypoints = addWaypoint(waypoints, {
      name: wpName,
      x: Math.round(player.pos.x * 10) / 10,
      y: Math.round(player.pos.y * 10) / 10,
      z: Math.round(player.pos.z * 10) / 10,
      color: wpColor,
    });
    $('wpName').value = '';
    minimap.reset();
    autosave(false);
    renderWpModal();
    show(tr('wpAdded', { name: wpName }));
  };
  $('wpName').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      $('wpAdd').click();
    }
  });

  function applyDamage(amount, reason) {
    if (mode !== 'survival' || dead || amount <= 0) return;
    health = Math.max(0, health - amount);
    lastDamageAgo = 0;
    regenAcc = 0;
    renderVitals();
    if (health === 0) triggerDeath(reason);
  }

  function triggerDeath(reason) {
    dead = true;
    modalMode = 'dead';
    playing = false;
    keys.clear();
    mouseHeld = false;
    resetMining();
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    $('deathReason').textContent = tr('deathNote', { reason });
    $('deathOverlay').hidden = false;
    autosave(false);
  }

  $('respawn').onclick = () => {
    health = 20;
    oxygen = 10;
    lastDamageAgo = 99;
    drownAcc = 0;
    regenAcc = 0;
    wasInWater = false;
    dead = false;
    modalMode = null;
    particles.clear();
    wildlife.reset();
    minimap.reset();
    $('deathOverlay').hidden = true;
    player.pos = { ...spawn };
    player.vy = 0;
    player.fallStartY = null;
    updateTargets();
    renderVitals();
    autosave(false);
    enterPlay(true);
  };

  function loadSavedWorld(id) {
    if (!storageOk) return;
    const raw = localStorage.getItem(worldKey(id));
    if (!raw) {
      show('找不到該世界存檔');
      return;
    }
    const res = deserialize(raw);
    if (!res.ok) {
      show(res.error);
      return;
    }
    const data = res.data;
    if ((data.gen ?? 1) < 3 && !confirm(tr('oldGenConfirm'))) return;
    for (const k of world.chunks.keys()) renderer.remove(k);
    world = World.fromSave(data);
    player = new Player();
    player.pos = { x: data.player.x, y: data.player.y, z: data.player.z };
    player.yaw = data.player.yaw;
    player.pitch = data.player.pitch;
    currentWorldId = data.id;
    currentWorldName = data.name;
    currentSeedText = data.seedText;
    worldCreated = data.created;
    worldTime = data.time;
    mode = data.mode === 'survival' ? 'survival' : 'creative';
    inventory = normalizeInventory(data.inventory);
    health = data.health ?? 20;
    if (health <= 0) health = 20;
    oxygen = 10;
    lastDamageAgo = 99;
    drownAcc = 0;
    regenAcc = 0;
    wasInWater = false;
    dead = false;
    modalMode = null;
    waypoints = normalizeWaypoints(data.waypoints);
    particles.clear();
    wildlife.reset();
    minimap.reset();
    $('deathOverlay').hidden = true;
    spawn = data.spawn ?? { x: data.player.x, y: data.player.y, z: data.player.z };
    const savedBar = Array.isArray(data.hotbar) && data.hotbar.length === 9 && data.hotbar.every(bid => blockOf(bid).placeable)
      ? data.hotbar : DEFAULT_HOTBAR;
    hotbar.splice(0, 9, ...savedBar);
    modeSelect.value = mode;
    modeSelect.disabled = true;
    seed.value = data.seedText || String(data.seed);
    worldname.value = data.name;
    seed.disabled = true;
    $('random').disabled = true;
    worldname.disabled = true;
    newworld.hidden = false;
    $('menu-label').textContent = data.name;
    play.innerHTML = `${tr('resumeBtn')} <span>→</span>`;
    targetKey = '';
    lastCompassText = '';
    ready = false;
    acc = 0;
    hit = null;
    preview = true;
    started = true;
    syncModeUI();
    renderHotbar();
    syncWorkerReset();
    updateTargets();
    enterPlay();
  }

  function renderWorlds() {
    const box = $('worldsList');
    box.innerHTML = '';
    const list = readWorldsIndex();
    if (!list.length) {
      const p = document.createElement('div');
      p.className = 'world-empty';
      p.textContent = storageOk ? tr('noWorlds') : tr('noStorage');
      box.append(p);
      return;
    }
    for (const item of list) {
      const row = document.createElement('div');
      row.className = 'world-item';
      const meta = document.createElement('div');
      meta.className = 'world-meta';
      const title = document.createElement('div');
      title.className = 'world-name';
      title.textContent = item.name;
      const sub = document.createElement('div');
      sub.className = 'world-sub';
      const dt = item.updated ? new Date(item.updated).toLocaleString(settings.language, { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
      const mLabel = item.mode === 'survival' ? tr('modeSurvival') : tr('modeCreative');
      sub.textContent = `${mLabel} · ${item.seedText || '-'} · ${dt}`;
      meta.append(title, sub);

      const btns = document.createElement('div');
      btns.className = 'world-btns';

      const go = document.createElement('button');
      go.textContent = tr('contBtn');
      go.onclick = () => loadSavedWorld(item.id);

      const ren = document.createElement('button');
      ren.textContent = tr('renBtn');
      ren.onclick = () => {
        const next = prompt(tr('renPrompt'), item.name)?.trim();
        if (!next) return;
        const raw = localStorage.getItem(worldKey(item.id));
        if (raw) {
          const parsed = deserialize(raw);
          if (parsed.ok) {
            parsed.data.name = next.slice(0, 60);
            parsed.data.updated = Date.now();
            localStorage.setItem(worldKey(item.id), serialize(parsed.data));
          }
        }
        const updatedList = readWorldsIndex().map(w => w.id === item.id ? { ...w, name: next.slice(0, 60), updated: Date.now() } : w);
        writeWorldsIndex(updatedList);
        if (currentWorldId === item.id) {
          currentWorldName = next.slice(0, 60);
          $('menu-label').textContent = currentWorldName;
          worldname.value = currentWorldName;
        }
        renderWorlds();
      };

      const exp = document.createElement('button');
      exp.textContent = tr('expBtn');
      exp.onclick = () => {
        const raw = localStorage.getItem(worldKey(item.id));
        if (!raw) return;
        const blob = new Blob([raw], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `${item.name.replace(/[\\/:*?"<>|]/g, '_')}.horizon.json`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      };

      const del = document.createElement('button');
      del.textContent = tr('delBtn');
      del.onclick = () => {
        if (!confirm(tr('delConfirm', { name: item.name }))) return;
        localStorage.removeItem(worldKey(item.id));
        writeWorldsIndex(readWorldsIndex().filter(w => w.id !== item.id));
        if (currentWorldId === item.id) {
          started = false;
          currentWorldId = null;
          seed.disabled = false;
          $('random').disabled = false;
          worldname.disabled = false;
          modeSelect.disabled = false;
          newworld.hidden = true;
          play.innerHTML = `${tr('startBtn')} <span>→</span>`;
          $('menu-label').textContent = tr('startTitle');
        }
        renderWorlds();
      };

      btns.append(go, ren, exp, del);
      row.append(meta, btns);
      box.append(row);
    }
  }

  $('importWorld').onclick = () => $('importFile').click();
  input('importFile').onchange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const res = deserialize(text);
      if (!res.ok) {
        $('error').textContent = res.error;
        return;
      }
      const data = res.data;
      const newId = `w_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      data.id = newId;
      data.updated = Date.now();
      const json = serialize(data);
      localStorage.setItem(worldKey(newId), json);
      const list = readWorldsIndex();
      list.unshift(summaryOf(JSON.parse(json)));
      writeWorldsIndex(list);
      $('error').textContent = '';
      renderWorlds();
      show(`已匯入「${data.name}」`);
    } catch {
      $('error').textContent = '匯入失敗（檔案無法讀取或儲存空間不足）';
    }
  };

  function pause() {
    playing = false;
    keys.clear();
    mouseHeld = false;
    resetMining();
    autosave(false);
    renderWorlds();
    hud.hidden = true;
    menu.hidden = false;
    $('menu-label').textContent = currentWorldName || tr('pausedTitle');
    play.innerHTML = `${tr('resumeBtn')} <span>→</span>`;
    newworld.hidden = false;
    seed.disabled = true;
    $('random').disabled = true;
    worldname.disabled = true;
    modeSelect.disabled = true;
  }

  function lock(fallbackPause = false) {
    try {
      const p = canvas.requestPointerLock();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          $('error').textContent = '無法鎖定滑鼠，請再次點擊開始。';
          if (fallbackPause) pause();
        });
      }
    } catch {
      $('error').textContent = '瀏覽器不支援滑鼠鎖定。';
      if (fallbackPause) pause();
    }
  }

  function enterPlay(fallbackPause = false) {
    if (touch.enabled) {
      if ($('invDialog').open) $('invDialog').close();
      if ($('wpDialog').open) $('wpDialog').close();
      if (!dead) $('deathOverlay').hidden = true;
      modalMode = null;
      playing = true;
      preview = false;
      menu.hidden = true;
      hud.hidden = false;
      keys.clear();
      $('error').textContent = '';
      touch.setCreative(mode === 'creative');
      return;
    }
    lock(fallbackPause);
  }

  play.onclick = () => {
    audio.unlock();
    if (!started) {
      if (world.seed !== seedOf(seed.value)) reset(seed.value);
      mode = modeSelect.value === 'survival' ? 'survival' : 'creative';
      const idx = readWorldsIndex();
      currentWorldId = `w_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      currentWorldName = worldname.value.trim() || `世界 ${idx.length + 1}`;
      currentSeedText = seed.value;
      worldCreated = Date.now();
      worldTime = 0.22;
      health = 20;
      oxygen = 10;
      waypoints = [];
      inventory = createInventory();
      started = true;
      syncModeUI();
      renderHotbar();
      writeCurrentWorld();
      renderWorlds();
    }
    enterPlay();
  };

  newworld.onclick = () => {
    if (!confirm(tr('newWorldConfirm'))) return;
    autosave(false);
    started = false;
    currentWorldId = null;
    seed.disabled = false;
    $('random').disabled = false;
    worldname.disabled = false;
    modeSelect.disabled = false;
    newworld.hidden = true;
    play.innerHTML = `${tr('startBtn')} <span>→</span>`;
    $('menu-label').textContent = tr('startTitle');
    worldname.value = '';
    reset(seed.value);
    syncModeUI();
    renderHotbar();
    renderWorlds();
  };

  $('random').onclick = () => {
    seed.value = 'horizon-' + Math.random().toString(36).slice(2, 9);
    reset(seed.value);
  };
  seed.addEventListener('change', () => { if (!started) reset(seed.value); });
  $('pause').onclick = () => {
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    else pause();
  };

  document.addEventListener('pointerlockchange', () => {
    if (document.pointerLockElement === canvas) {
      if ($('invDialog').open) $('invDialog').close();
      if ($('wpDialog').open) $('wpDialog').close();
      if (!dead) $('deathOverlay').hidden = true;
      modalMode = null;
      playing = true;
      preview = false;
      menu.hidden = true;
      hud.hidden = false;
      keys.clear();
      $('error').textContent = '';
    } else if (started) {
      if (modalMode !== null) {
        playing = false;
        keys.clear();
        mouseHeld = false;
        resetMining();
      } else {
        pause();
      }
    }
  });
  document.addEventListener('pointerlockerror', () => {
    $('error').textContent = '滑鼠鎖定失敗；請再次點擊開始。';
    if (started && !playing && !modalMode) pause();
  });
  addEventListener('blur', () => {
    keys.clear();
    mouseHeld = false;
    resetMining();
    if (playing) document.exitPointerLock();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') autosave(false);
  });
  addEventListener('beforeunload', () => autosave(false));

  document.addEventListener('mousemove', e => {
    if (!playing) return;
    const sens = settings.sensitivity * .0024;
    player.yaw = (player.yaw - e.movementX * sens) % (Math.PI * 2);
    player.pitch = Math.max(-1.53, Math.min(1.53, player.pitch - e.movementY * sens * (settings.invertY ? -1 : 1)));
  });

  document.addEventListener('keydown', e => {
    audio.unlock();
    if ($('invDialog').open) {
      if (e.code === 'KeyE') {
        e.preventDefault();
        closeInventory(true);
      }
      return;
    }
    if ($('wpDialog').open) {
      if (e.code === 'KeyB' && document.activeElement !== $('wpName')) {
        e.preventDefault();
        closeWpDialog(true);
      }
      return;
    }
    const el = document.activeElement;
    const typing = el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT');
    if (typing || document.querySelector('dialog[open]') || dead) return;

    if (e.code === 'F1') {
      e.preventDefault();
      if (playing) {
        hud.classList.toggle('hud-min');
        if (!hud.classList.contains('hud-min')) minimap.reset();
      }
      return;
    }
    if (e.code === 'F2') {
      e.preventDefault();
      wantScreenshot = true;
      return;
    }
    if (e.code === 'F3') {
      e.preventDefault();
      settings.showStats = !settings.showStats;
      input('showstats').checked = settings.showStats;
      $('stats').hidden = !settings.showStats;
      saveSettings(settings);
      return;
    }
    if (!playing) return;

    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'ShiftLeft', 'ShiftRight', 'KeyC'].includes(e.code)) {
      e.preventDefault();
      keys.add(e.code);
    }
    if (e.code === 'KeyE') {
      e.preventDefault();
      openInventory();
      return;
    }
    if (e.code === 'KeyM') {
      e.preventDefault();
      const wrap = $('mapWrap');
      wrap.hidden = !wrap.hidden;
      if (!wrap.hidden) minimap.reset();
      show(tr(wrap.hidden ? 'mapHidden' : 'mapShown'));
      return;
    }
    if (e.code === 'KeyB') {
      e.preventDefault();
      openWpDialog();
      return;
    }
    if (e.code === 'KeyF' && mode === 'creative') {
      player.flying = !player.flying;
      player.vy = 0;
      show(tr(player.flying ? 'flyOn' : 'flyOff'));
    }
    if (/^Digit[1-9]$/.test(e.code)) choose(Number(e.code.slice(-1)));
  });
  document.addEventListener('keyup', e => keys.delete(e.code));
  document.addEventListener('wheel', e => {
    if (playing) {
      e.preventDefault();
      choose(selected + (e.deltaY > 0 ? 1 : -1));
    }
  }, { passive: false });
  document.addEventListener('contextmenu', e => { if (playing) e.preventDefault(); });

  function breakBlock(h) {
    if (!blockOf(h.block).breakable) {
      show(tr('unbreakable', { name: bName(h.block) }));
      return false;
    }
    const drop = blockOf(h.block).drop;
    const ok = world.set(h.x, h.y, h.z, B.Air);
    if (!ok) {
      show(tr('editLimit'));
      return false;
    }
    ready = false;
    worker?.postMessage({ type: 'edit', x: h.x, y: h.y, z: h.z, b: B.Air });
    audio.playBreak(h.block);
    particles.spawnBreak(h.x, h.y, h.z, h.block);
    minimap.reset();
    if (mode === 'survival' && drop > 0) {
      addItem(inventory, drop, 1);
      renderHotbar();
    }
    return true;
  }

  function placeBlock() {
    hit = ray(world, player.eye(), player.direction());
    if (!hit) return false;
    const p = hit.prev;
    if (overlaps(player.pos, p.x, p.y, p.z)) {
      show(tr('cantPlaceSelf'));
      return false;
    }
    const b = world.get(p.x, p.y, p.z);
    if (b !== B.Air && b !== B.Water) return false;

    const slot = mode === 'survival' ? inventory[selected - 1] : null;
    const blkId = mode === 'survival' ? (slot ? slot.id : 0) : hotbar[selected - 1];
    if (!blkId) return false;

    const ok = world.set(p.x, p.y, p.z, blkId);
    if (!ok) {
      show(tr('editLimit'));
      return false;
    }
    ready = false;
    worker?.postMessage({ type: 'edit', x: p.x, y: p.y, z: p.z, b: blkId });
    audio.playPlace(blkId);
    if (b === B.Water || blkId === B.Water) particles.spawnSplash(p.x + 0.5, p.y + 0.9, p.z + 0.5);
    minimap.reset();
    if (mode === 'survival') {
      removeItem(inventory, selected - 1, 1);
      renderHotbar();
    }
    return true;
  }

  canvas.addEventListener('mousedown', e => {
    audio.unlock();
    if (!playing) {
      if (started && !dead && !modalMode && menu.hidden) lock(true);
      return;
    }
    if (e.button === 0 || e.button === 1 || e.button === 2) e.preventDefault();
    if (e.button === 0) {
      if (mode === 'creative') {
        hit = ray(world, player.eye(), player.direction());
        if (hit) breakBlock(hit);
      } else {
        mouseHeld = true;
      }
    } else if (e.button === 2) {
      placeBlock();
    } else if (e.button === 1 && mode === 'creative') {
      hit = ray(world, player.eye(), player.direction());
      if (hit && blockOf(hit.block).placeable) {
        hotbar[selected - 1] = hit.block;
        renderHotbar();
        show(tr('pickedBlock', { name: bName(hit.block) }));
      }
    }
  });
  addEventListener('mouseup', e => {
    if (e.button === 0) {
      mouseHeld = false;
      resetMining();
    }
  });

  for (const [b, d] of [['settings', 'settingsDialog'], ['help', 'helpDialog']]) {
    $(b).onclick = () => openDialog($(d));
  }
  document.querySelectorAll('dialog .close').forEach(b => b.onclick = () => b.closest('dialog').close());
  for (const d of [$('settingsDialog'), $('helpDialog')]) {
    d.addEventListener('close', () => {
      if (!menu.hidden && lastDialogFocus?.isConnected) lastDialogFocus.focus();
    });
  }

  input('radius').value = String(settings.radius);
  $('radOut').textContent = String(settings.radius);
  $('fog').value = settings.fog;
  $('quality').value = String(settings.quality);
  input('showstats').checked = settings.showStats;
  $('stats').hidden = !settings.showStats;
  input('fov').value = String(settings.fov);
  $('fovOut').textContent = `${settings.fov}°`;
  input('sensitivity').value = String(settings.sensitivity);
  $('sensOut').textContent = `${settings.sensitivity.toFixed(1)}×`;
  input('volume').value = String(Math.round(settings.volume * 100));
  $('volOut').textContent = `${Math.round(settings.volume * 100)}%`;
  $('language').value = settings.language;
  input('invertY').checked = settings.invertY;
  input('reducedMotion').checked = settings.reducedMotion;

  input('radius').oninput = () => {
    settings.radius = Number(input('radius').value);
    $('radOut').textContent = String(settings.radius);
    saveSettings(settings);
    updateTargets();
  };
  $('quality').onchange = () => {
    settings.quality = Number($('quality').value);
    saveSettings(settings);
    resize();
  };
  $('fog').onchange = () => {
    const v = $('fog').value;
    settings.fog = v === 'normal' || v === 'off' ? v : 'far';
    saveSettings(settings);
  };
  input('fov').oninput = () => {
    settings.fov = Number(input('fov').value);
    $('fovOut').textContent = `${settings.fov}°`;
    saveSettings(settings);
  };
  input('sensitivity').oninput = () => {
    settings.sensitivity = Number(input('sensitivity').value);
    $('sensOut').textContent = `${settings.sensitivity.toFixed(1)}×`;
    saveSettings(settings);
  };
  input('volume').oninput = () => {
    settings.volume = Number(input('volume').value) / 100;
    $('volOut').textContent = `${Math.round(settings.volume * 100)}%`;
    audio.setVolume(settings.volume);
    saveSettings(settings);
  };
  $('language').onchange = () => {
    settings.language = $('language').value === 'en' ? 'en' : 'zh-Hant';
    saveSettings(settings);
    applyLanguage();
  };
  input('invertY').onchange = () => {
    settings.invertY = input('invertY').checked;
    saveSettings(settings);
  };
  input('showstats').onchange = () => {
    settings.showStats = input('showstats').checked;
    $('stats').hidden = !settings.showStats;
    saveSettings(settings);
  };
  input('reducedMotion').onchange = () => {
    settings.reducedMotion = input('reducedMotion').checked;
    saveSettings(settings);
  };

  applyLanguage();
  reset(seed.value);

  const debugMode = new URLSearchParams(location.search).has('debug');
  if (debugMode) debugpanel.hidden = false;

  const diag = () => ({
    fps, frameMs, playing, ready, mode, health, seed: world.seed, position: { ...player.pos }, grounded: player.grounded,
    biome: biomeAt(Math.floor(player.pos.x), Math.floor(player.pos.z), world.seed), height: HEIGHT, sea: SEA,
    loaded: world.chunks.size, dirty: world.dirty.size, workerQueue: inFlight.size, workerActive: Boolean(worker),
    edits: world.editCount, changes: world.changes,
    center: [chunkCoord(player.pos.x), chunkCoord(player.pos.z)], metrics: { ...metrics }, maxJob,
    renderer: renderer.name, selected, fog: settings.fog, waypoints: waypoints.length, hit: hit ? { ...hit } : null,
  });

  Object.defineProperty(window, 'horizonDiagnostics', { value: diag, configurable: false });

  if (debugMode) {
    Object.defineProperty(window, 'horizonDebug', {
      value: {
        teleport(x, y, z) {
          player.pos = { x: Number(x), y: Number(y), z: Number(z) };
          player.vy = 0;
          player.fallStartY = null;
          updateTargets();
          return { ...player.pos };
        },
        setBlock(x, y, z, b) {
          const bx = Math.floor(x), by = Math.floor(y), bz = Math.floor(z), bv = Number(b);
          const ok = world.set(bx, by, bz, bv);
          if (ok) {
            ready = false;
            worker?.postMessage({ type: 'edit', x: bx, y: by, z: bz, b: bv });
          }
          return ok;
        },
        setTime(t) {
          worldTime = ((Number(t) % 1) + 1) % 1;
          return worldTime;
        },
        save() {
          return autosave(true);
        },
        state() {
          return { ...diag(), worldId: currentWorldId, worldName: currentWorldName, time: worldTime };
        },
      },
      configurable: false,
    });
  }

  function frame(now) {
    const raw = (now - last) / 1000;
    last = now;
    const dt = Math.min(.05, Math.max(0, raw));
    if (playing && !dead) {
      worldTime = (worldTime + dt / 1200) % 1;
      const pxBefore = player.pos.x, pzBefore = player.pos.z;
      acc += dt;
      while (acc >= 1 / 120) {
        player.step(world, 1 / 120, keys);
        if (mode === 'survival' && !dead) {
          const dmg = fallDamage(player.lastFallDist);
          if (dmg > 0) applyDamage(dmg, tr('fallDeath'));
        }
        acc -= 1 / 120;
      }
      const inWater = world.get(Math.floor(player.pos.x), Math.floor(player.pos.y + 0.6), Math.floor(player.pos.z)) === B.Water;
      if (inWater && !wasInWater) {
        audio.playSplash();
        particles.spawnSplash(player.pos.x, Math.floor(player.pos.y + 0.6) + 0.9, player.pos.z);
      }
      wasInWater = inWater;
      if (player.grounded && !player.flying) {
        stepDist += Math.hypot(player.pos.x - pxBefore, player.pos.z - pzBefore);
        if (stepDist >= 1.8) {
          stepDist %= 1.8;
          const groundBlk = world.get(Math.floor(player.pos.x), Math.floor(player.pos.y - 0.1), Math.floor(player.pos.z));
          if (groundBlk) audio.playStep(groundBlk);
        }
      } else {
        stepDist = 0;
      }
      updateTargets();
      hit = ray(world, player.eye(), player.direction());

      if (mode === 'survival' && !dead) {
        // 長按挖掘進度
        if (mouseHeld && hit && blockOf(hit.block).breakable) {
          const tk = `${hit.x},${hit.y},${hit.z}`;
          if (tk !== mineTarget) {
            mineTarget = tk;
            mineProgress = 0;
          }
          mineProgress += dt / Math.max(0.05, blockOf(hit.block).hardness);
          $('mineRing').hidden = false;
          $('mineArc').setAttribute('stroke-dashoffset', (RING_C * (1 - Math.min(1, mineProgress))).toFixed(2));
          if (mineProgress >= 1) {
            breakBlock(hit);
            resetMining();
          }
        } else {
          resetMining();
        }

        // 氧氣、溺水與生命恢復
        if (player.submerged(world)) {
          oxygen = Math.max(0, oxygen - dt);
          if (oxygen === 0) {
            drownAcc += dt;
            if (drownAcc >= 1) {
              drownAcc -= 1;
              applyDamage(1, tr('drownDeath'));
            }
          }
        } else {
          oxygen = Math.min(10, oxygen + dt * 2.5);
          drownAcc = 0;
        }
        lastDamageAgo += dt;
        if (lastDamageAgo >= 5 && health > 0 && health < 20) {
          regenAcc += dt;
          if (regenAcc >= 4) {
            regenAcc -= 4;
            health = Math.min(20, health + 1);
          }
        } else {
          regenAcc = 0;
        }
        renderVitals();
      }

      if (now - lastAutoSave >= 30000) {
        lastAutoSave = now;
        autosave(true);
      }
      wildlife.step(world, dt, player.pos, worldTime);
      particles.step(dt);
    } else {
      acc = 0;
      hit = null;
      if (preview && !settings.reducedMotion) wildlife.step(world, dt * 0.7, player.pos, worldTime);
    }

    if (!ready || world.dirty.size || (worker && inFlight.size < 4 && targets.some(a => !streamed.has(key(a.cx, a.cz)) && !inFlight.has(key(a.cx, a.cz))))) {
      ready = false;
      scheduleChunkJob();
    }

    let eye = player.eye(), dir = player.direction();
    if (preview) {
      const angle = settings.reducedMotion ? 0.6 : now * .000025;
      eye = { x: player.pos.x + Math.sin(angle) * 5, y: player.pos.y + 11, z: player.pos.z + Math.cos(angle) * 5 };
      dir = { x: Math.sin(-player.yaw) * .82, y: -.42, z: -Math.cos(player.yaw) * .82 };
      const l = Math.hypot(dir.x, dir.y, dir.z);
      dir = { x: dir.x / l, y: dir.y / l, z: dir.z / l };
    }
    const { daylight } = skyState(worldTime);
    audio.updateAmbient(dt, playing && !dead, daylight);
    const underwater = !preview && player.submerged(world);
    const extraGeom = wildlife.buildGeometry(particles);
    metrics = renderer.draw(eye, dir, hit, settings.radius, settings.fov, worldTime, now / 1000, settings.fog, underwater, extraGeom);
    if (wantScreenshot) {
      wantScreenshot = false;
      canvas.toBlob((blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `beyond-the-horizon-${Date.now()}.png`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        show(tr('shotNotice'));
      });
    }
    frames++;
    if (now - lastStat >= 500) {
      fps = frames * 1000 / (now - lastStat);
      frameMs = (now - lastStat) / frames;
      frames = 0;
      lastStat = now;
      const pos = player.pos;
      const statBiome = localizedBiomeName(biomeAt(Math.floor(pos.x), Math.floor(pos.z), world.seed), settings.language);
      $('stats').textContent = `${fps.toFixed(0)} FPS  ·  ${frameMs.toFixed(1)} ms\nXYZ  ${pos.x.toFixed(1)} / ${pos.y.toFixed(1)} / ${pos.z.toFixed(1)} · ${statBiome}\n區塊  ${world.chunks.size}/${targets.length}  ·  待更新 ${world.dirty.size}${worker ? ` (W:${inFlight.size})` : ''}\nDraw  ${metrics.calls}  ·  Tri ${metrics.triangles.toLocaleString()}\nMesh  ${(metrics.bytes / 1048576).toFixed(1)} MiB\nJob   ${lastJob.toFixed(1)} / peak ${maxJob.toFixed(1)} ms\n${renderer.name}`;
      if (debugMode) debugpanel.textContent = JSON.stringify(diag());
    }
    if (playing) {
      const name = hit ? bName(hit.block) : '';
      if (name !== lastHitName) {
        $('target').textContent = name;
        lastHitName = name;
      }
      const curBiome = biomeAt(Math.floor(player.pos.x), Math.floor(player.pos.z), world.seed);
      const deg = (((-player.yaw * 180 / Math.PI) % 360) + 360) % 360;
      const dirs = COMPASS[settings.language] ?? COMPASS['zh-Hant'];
      const compassText = `${dirs[Math.round(deg / 45) % 8]} · ${localizedBiomeName(curBiome, settings.language)}`;
      if (compassText !== lastCompassText) {
        $('compass').textContent = compassText;
        lastCompassText = compassText;
      }
      if (!$('mapWrap').hidden && !hud.classList.contains('hud-min')) minimap.render(world, player, waypoints);
    }
    if (noticeUntil && now > noticeUntil) {
      $('notice').classList.remove('on');
      noticeUntil = 0;
    }
    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
  canvas.addEventListener('webglcontextlost', e => {
    e.preventDefault();
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    play.disabled = true;
    $('error').textContent = 'WebGL 裝置已中斷，正在等待恢復…';
  });
  canvas.addEventListener('webglcontextrestored', () => {
    renderer.restore();
    resize();
    for (const c of world.chunks.values()) world.mark(c.cx, c.cz);
    ready = false;
    play.disabled = false;
    $('error').textContent = '';
    show('WebGL 裝置已恢復');
  });
}
