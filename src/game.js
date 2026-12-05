// 遊戲主迴圈、輸入、存檔、設定與 UI。
import { SIZE, HEIGHT, SEA, B, key, chunkCoord, index } from './constants.js';
import { DEFAULT_HOTBAR, blockOf, blockName, blockTile } from './blocks.js';
import { elevation, generate } from './worldgen.js';
import { seedOf } from './noise.js';
import { World } from './world.js';
import { meshChunk, ATLAS_COLS } from './mesh.js';
import { atlas } from './textures.js';
import { Player, collides, overlaps, ray } from './physics.js';
import { loadSettings, saveSettings } from './settings.js';
import { WORLDS_KEY, worldKey, serialize, deserialize, summaryOf } from './save.js';

const $ = (id) => document.getElementById(id);
const input = (id) => $(id);

export function start(factory) {
  const canvas = $('view'), menu = $('menu'), hud = $('hud'), play = $('play'), seed = input('seed'),
    worldname = input('worldname'), newworld = $('newworld'), debugpanel = $('debugpanel');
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
    targets = world.target(0, 0, settings.radius), targetKey = '', lastHitName = '',
    currentWorldId = null, currentWorldName = '', currentSeedText = seed.value, worldCreated = 0, worldTime = 0.22;
  const hotbar = [...DEFAULT_HOTBAR];

  const keys = new Set();
  const show = (s) => {
    $('notice').textContent = s;
    $('notice').classList.add('on');
    noticeUntil = performance.now() + 2200;
  };
  if (!storageOk) show('無法使用本機儲存，進度不會保留');

  const resize = () => renderer.resize(innerWidth, innerHeight, Math.min(1, devicePixelRatio || 1) * settings.quality);
  addEventListener('resize', resize);
  resize();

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
    if (!started || !currentWorldId) return false;
    if (!storageOk) return false;
    const now = Date.now();
    const data = {
      id: currentWorldId,
      name: currentWorldName,
      seedText: currentSeedText,
      seed: world.seed,
      mode: 'creative',
      gen: 1,
      created: worldCreated || now,
      updated: now,
      player: { x: player.pos.x, y: player.pos.y, z: player.pos.z, yaw: player.yaw, pitch: player.pitch },
      time: worldTime,
      world,
      hotbar: [...hotbar],
      inventory: null,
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
    if (ok && notify) show('已儲存');
    return ok;
  }

  function reset(s) {
    for (const k of world.chunks.keys()) renderer.remove(k);
    world = new World(seedOf(s));
    player = new Player();
    const choices = [[0, 0]];
    for (let r = 4; r <= 32; r += 4)
      for (let dz = -r; dz <= r; dz += 4)
        for (let dx = -r; dx <= r; dx += 4)
          if (Math.max(Math.abs(dx), Math.abs(dz)) === r) choices.push([dx, dz]);
    const candidates = new Map();
    let loc = choices[0];
    for (const [x, z] of choices) {
      const h = elevation(x, z, world.seed);
      if (h <= SEA || h > HEIGHT - 4) continue;
      const cx = chunkCoord(x), cz = chunkCoord(z), k = key(cx, cz);
      let c = candidates.get(k);
      if (!c) {
        c = generate(cx, cz, world.seed);
        candidates.set(k, c);
      }
      const lx = x - cx * SIZE, lz = z - cz * SIZE;
      if (c.blocks[index(lx, h + 1, lz)] === B.Air && c.blocks[index(lx, h + 2, lz)] === B.Air) {
        loc = [x, z];
        break;
      }
    }
    const [x, z] = loc;
    world.load(chunkCoord(x), chunkCoord(z));
    player.pos = { x: x + .5, y: Math.max(SEA, elevation(x, z, world.seed)) + 1, z: z + .5 };
    while (collides(world, player.pos) && player.pos.y < HEIGHT + 1) player.pos.y++;
    player.pitch = -.08;
    let best = Infinity;
    player.yaw = .72;
    for (let j = 0; j < 16; j++) {
      const angle = j * Math.PI / 8, h = elevation(x - Math.round(22 * Math.sin(angle)), z - Math.round(22 * Math.cos(angle)), world.seed);
      if (h < best) {
        best = h;
        player.yaw = angle;
      }
    }
    targetKey = '';
    ready = false;
    acc = 0;
    hit = null;
    preview = true;
    updateTargets();
  }

  function updateTargets() {
    const cx = chunkCoord(player.pos.x), cz = chunkCoord(player.pos.z), k = `${cx},${cz},${settings.radius}`;
    if (k === targetKey) return;
    targetKey = k;
    ready = false;
    targets = world.target(player.pos.x, player.pos.z, settings.radius);
    const want = new Set(targets.map(t => key(t.cx, t.cz)));
    for (const [k, c] of world.chunks) {
      if (!want.has(k)) {
        renderer.remove(k);
        world.unload(c.cx, c.cz);
      }
    }
  }

  function scheduleChunkJob() {
    const t = performance.now();
    // 優先網格化四鄰皆已載入的髒區塊
    const neighborReady = targets.find(a =>
      world.dirty.has(key(a.cx, a.cz)) &&
      [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([x, z]) =>
        world.chunks.has(key(a.cx + x, a.cz + z)) || !targets.some(n => n.cx === a.cx + x && n.cz === a.cz + z)));
    if (neighborReady) {
      const k = key(neighborReady.cx, neighborReady.cz);
      world.dirty.delete(k);
      const c = world.chunks.get(k);
      if (c) renderer.put(k, meshChunk(world, c));
    } else {
      const missing = targets.find(a => !world.chunks.has(key(a.cx, a.cz)));
      if (missing) world.load(missing.cx, missing.cz);
      else if (world.dirty.size) {
        const k = targets.map(a => key(a.cx, a.cz)).find(k => world.dirty.has(k));
        if (k) {
          world.dirty.delete(k);
          const c = world.chunks.get(k);
          if (c) renderer.put(k, meshChunk(world, c));
        }
      }
    }
    lastJob = performance.now() - t;
    maxJob = Math.max(maxJob, lastJob);
    ready = targets.every(a => world.chunks.has(key(a.cx, a.cz))) && world.dirty.size === 0;
  }

  const a = atlas();
  function renderHotbar() {
    const bar = $('hotbar');
    bar.innerHTML = '';
    for (let i = 1; i <= 9; i++) {
      const b = document.createElement('button');
      b.className = 'slot';
      const blkId = hotbar[i - 1];
      b.title = blockName(blkId);
      b.setAttribute('aria-label', blockName(blkId));
      const n = document.createElement('b');
      n.textContent = String(i);
      const c = document.createElement('canvas');
      c.width = c.height = 16;
      const tIdx = blockTile(blkId, 2);
      c.getContext('2d').drawImage(a, (tIdx % ATLAS_COLS) * 16, Math.floor(tIdx / ATLAS_COLS) * 16, 16, 16, 0, 0, 16, 16);
      b.append(n, c);
      b.addEventListener('mousedown', e => e.stopPropagation());
      b.onclick = () => choose(i);
      bar.append(b);
    }
    choose(selected);
  }

  function choose(n) {
    selected = ((n - 1 + 9) % 9) + 1;
    Array.from($('hotbar').children).forEach((x, i) => x.classList.toggle('active', i + 1 === selected));
    $('selected').textContent = `${blockName(hotbar[selected - 1])} · ∞`;
  }
  renderHotbar();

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
    const savedBar = Array.isArray(data.hotbar) && data.hotbar.length === 9 && data.hotbar.every(id => blockOf(id).placeable)
      ? data.hotbar : DEFAULT_HOTBAR;
    hotbar.splice(0, 9, ...savedBar);
    renderHotbar();
    seed.value = data.seedText || String(data.seed);
    worldname.value = data.name;
    seed.disabled = true;
    $('random').disabled = true;
    worldname.disabled = true;
    newworld.hidden = false;
    $('menu-label').textContent = data.name;
    play.innerHTML = '繼續探索 <span>→</span>';
    targetKey = '';
    ready = false;
    acc = 0;
    hit = null;
    preview = true;
    started = true;
    updateTargets();
    lock();
  }

  function renderWorlds() {
    const box = $('worldsList');
    box.innerHTML = '';
    const list = readWorldsIndex();
    if (!list.length) {
      const p = document.createElement('div');
      p.className = 'world-empty';
      p.textContent = storageOk ? '尚無已儲存的世界' : '本機儲存不可用';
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
      const dt = item.updated ? new Date(item.updated).toLocaleString('zh-Hant', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
      sub.textContent = `${item.seedText || '無種子文字'} · ${dt}`;
      meta.append(title, sub);

      const btns = document.createElement('div');
      btns.className = 'world-btns';

      const go = document.createElement('button');
      go.textContent = '繼續';
      go.onclick = () => loadSavedWorld(item.id);

      const ren = document.createElement('button');
      ren.textContent = '改名';
      ren.onclick = () => {
        const next = prompt('輸入新的世界名稱', item.name)?.trim();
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
      exp.textContent = '匯出';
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
      del.textContent = '刪除';
      del.onclick = () => {
        if (!confirm(`確定要刪除「${item.name}」嗎？此動作無法復原。`)) return;
        localStorage.removeItem(worldKey(item.id));
        writeWorldsIndex(readWorldsIndex().filter(w => w.id !== item.id));
        if (currentWorldId === item.id) {
          started = false;
          currentWorldId = null;
          seed.disabled = false;
          $('random').disabled = false;
          worldname.disabled = false;
          newworld.hidden = true;
          play.innerHTML = '開始探索 <span>→</span>';
          $('menu-label').textContent = '開啟你的旅程';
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
    autosave(false);
    renderWorlds();
    hud.hidden = true;
    menu.hidden = false;
    $('menu-label').textContent = currentWorldName || '旅程暫停';
    play.innerHTML = '繼續探索 <span>→</span>';
    newworld.hidden = false;
    seed.disabled = true;
    $('random').disabled = true;
    worldname.disabled = true;
  }

  function lock() {
    try {
      const p = canvas.requestPointerLock();
      if (p && typeof p.catch === 'function') p.catch(() => { $('error').textContent = '無法鎖定滑鼠，請再次點擊開始。'; });
    } catch {
      $('error').textContent = '瀏覽器不支援滑鼠鎖定。';
    }
  }

  play.onclick = () => {
    if (!started) {
      if (world.seed !== seedOf(seed.value)) reset(seed.value);
      const idx = readWorldsIndex();
      currentWorldId = `w_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      currentWorldName = worldname.value.trim() || `世界 ${idx.length + 1}`;
      currentSeedText = seed.value;
      worldCreated = Date.now();
      worldTime = 0.22;
      started = true;
      writeCurrentWorld();
      renderWorlds();
    }
    lock();
  };

  newworld.onclick = () => {
    if (!confirm('要切換回建立新世界嗎？（目前世界已自動儲存）')) return;
    autosave(false);
    started = false;
    currentWorldId = null;
    seed.disabled = false;
    $('random').disabled = false;
    worldname.disabled = false;
    newworld.hidden = true;
    play.innerHTML = '開始探索 <span>→</span>';
    $('menu-label').textContent = '開啟你的旅程';
    worldname.value = '';
    reset(seed.value);
    renderWorlds();
  };

  $('random').onclick = () => {
    seed.value = 'horizon-' + Math.random().toString(36).slice(2, 9);
    reset(seed.value);
  };
  seed.addEventListener('change', () => { if (!started) reset(seed.value); });
  $('pause').onclick = () => document.exitPointerLock();

  document.addEventListener('pointerlockchange', () => {
    if (document.pointerLockElement === canvas) {
      playing = true;
      preview = false;
      menu.hidden = true;
      hud.hidden = false;
      keys.clear();
      $('error').textContent = '';
    } else if (started) pause();
  });
  document.addEventListener('pointerlockerror', () => { $('error').textContent = '滑鼠鎖定失敗；請再次點擊開始。'; });
  addEventListener('blur', () => {
    keys.clear();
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
    if (!playing) return;
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'ShiftLeft', 'ShiftRight'].includes(e.code)) {
      e.preventDefault();
      keys.add(e.code);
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

  function modify(button) {
    hit = ray(world, player.eye(), player.direction());
    if (!hit) return false;
    if (button === 0) {
      if (!blockOf(hit.block).breakable) {
        show(`${blockName(hit.block)}不可破壞`);
        return false;
      }
      const ok = world.set(hit.x, hit.y, hit.z, B.Air);
      if (!ok) show('修改失敗（可能已達上限）');
      else ready = false;
      return ok;
    }
    if (button === 2) {
      const p = hit.prev;
      if (overlaps(player.pos, p.x, p.y, p.z)) {
        show('不能將方塊放在自己身上');
        return false;
      }
      const b = world.get(p.x, p.y, p.z);
      if (b !== B.Air && b !== B.Water) return false;
      const ok = world.set(p.x, p.y, p.z, hotbar[selected - 1]);
      if (!ok) show('無法放置（世界邊界或修改上限）');
      else ready = false;
      return ok;
    }
    return false;
  }

  canvas.addEventListener('mousedown', e => {
    if (playing && (e.button === 0 || e.button === 2)) {
      e.preventDefault();
      modify(e.button);
    }
  });

  for (const [b, d] of [['settings', 'settingsDialog'], ['help', 'helpDialog']]) {
    $(b).onclick = () => $(d).showModal();
  }
  document.querySelectorAll('dialog .close').forEach(b => b.onclick = () => b.closest('dialog').close());

  // 套用設定到 UI
  input('radius').value = String(settings.radius);
  $('radOut').textContent = String(settings.radius);
  $('quality').value = String(settings.quality);
  input('showstats').checked = settings.showStats;
  $('stats').hidden = !settings.showStats;
  input('fov').value = String(settings.fov);
  $('fovOut').textContent = `${settings.fov}°`;
  input('sensitivity').value = String(settings.sensitivity);
  $('sensOut').textContent = `${settings.sensitivity.toFixed(1)}×`;
  input('invertY').checked = settings.invertY;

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
  input('invertY').onchange = () => {
    settings.invertY = input('invertY').checked;
    saveSettings(settings);
  };
  input('showstats').onchange = () => {
    settings.showStats = input('showstats').checked;
    $('stats').hidden = !settings.showStats;
    saveSettings(settings);
  };

  renderWorlds();
  reset(seed.value);

  const debugMode = new URLSearchParams(location.search).has('debug');
  if (debugMode) debugpanel.hidden = false;

  const diag = () => ({
    fps, frameMs, playing, ready, seed: world.seed, position: { ...player.pos }, grounded: player.grounded,
    loaded: world.chunks.size, dirty: world.dirty.size, edits: world.editCount, changes: world.changes,
    center: [chunkCoord(player.pos.x), chunkCoord(player.pos.z)], metrics: { ...metrics }, maxJob,
    renderer: renderer.name, selected, hit: hit ? { ...hit } : null,
  });

  Object.defineProperty(window, 'horizonDiagnostics', { value: diag, configurable: false });

  if (debugMode) {
    Object.defineProperty(window, 'horizonDebug', {
      value: {
        teleport(x, y, z) {
          player.pos = { x: Number(x), y: Number(y), z: Number(z) };
          player.vy = 0;
          updateTargets();
          return { ...player.pos };
        },
        setBlock(x, y, z, b) {
          const ok = world.set(Math.floor(x), Math.floor(y), Math.floor(z), Number(b));
          if (ok) ready = false;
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
    if (playing) {
      worldTime = (worldTime + dt / 1200) % 1;
      acc += dt;
      while (acc >= 1 / 120) {
        player.step(world, 1 / 120, keys);
        acc -= 1 / 120;
      }
      updateTargets();
      hit = ray(world, player.eye(), player.direction());
      if (now - lastAutoSave >= 30000) {
        lastAutoSave = now;
        autosave(true);
      }
    } else {
      acc = 0;
      hit = null;
    }

    if (!ready || world.dirty.size) {
      ready = false;
      scheduleChunkJob();
    }

    let eye = player.eye(), dir = player.direction();
    if (preview) {
      const angle = now * .000025;
      eye = { x: player.pos.x + Math.sin(angle) * 5, y: player.pos.y + 11, z: player.pos.z + Math.cos(angle) * 5 };
      dir = { x: Math.sin(-player.yaw) * .82, y: -.42, z: -Math.cos(player.yaw) * .82 };
      const l = Math.hypot(dir.x, dir.y, dir.z);
      dir = { x: dir.x / l, y: dir.y / l, z: dir.z / l };
    }
    metrics = renderer.draw(eye, dir, hit, settings.radius, settings.fov, worldTime);
    frames++;
    if (now - lastStat >= 500) {
      fps = frames * 1000 / (now - lastStat);
      frameMs = (now - lastStat) / frames;
      frames = 0;
      lastStat = now;
      const pos = player.pos;
      $('stats').textContent = `${fps.toFixed(0)} FPS  ·  ${frameMs.toFixed(1)} ms\nXYZ  ${pos.x.toFixed(1)} / ${pos.y.toFixed(1)} / ${pos.z.toFixed(1)}\n區塊  ${world.chunks.size}/${targets.length}  ·  待更新 ${world.dirty.size}\nDraw  ${metrics.calls}  ·  Tri ${metrics.triangles.toLocaleString()}\nMesh  ${(metrics.bytes / 1048576).toFixed(1)} MiB\nJob   ${lastJob.toFixed(1)} / peak ${maxJob.toFixed(1)} ms\n${renderer.name}`;
      if (debugMode) debugpanel.textContent = JSON.stringify(diag());
    }
    if (playing) {
      const name = hit ? blockName(hit.block) : '';
      if (name !== lastHitName) {
        $('target').textContent = name;
        lastHitName = name;
      }
      const deg = (((-player.yaw * 180 / Math.PI) % 360) + 360) % 360;
      $('compass').textContent = ['N · 北', 'NE · 東北', 'E · 東', 'SE · 東南', 'S · 南', 'SW · 西南', 'W · 西', 'NW · 西北'][Math.round(deg / 45) % 8];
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
