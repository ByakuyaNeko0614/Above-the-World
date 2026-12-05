// 遊戲主迴圈、輸入與 UI。
import { SIZE, HEIGHT, SEA, B, NAMES, key, chunkCoord, index } from './constants.js';
import { elevation, generate } from './worldgen.js';
import { seedOf } from './noise.js';
import { World } from './world.js';
import { meshChunk } from './mesh.js';
import { atlas } from './textures.js';
import { Player, collides, overlaps, ray } from './physics.js';

const $ = (id) => document.getElementById(id);
const input = (id) => $(id);

export function start(factory) {
  const canvas = $('view'), menu = $('menu'), hud = $('hud'), play = $('play'), seed = input('seed'), newworld = $('newworld');
  let renderer;
  try {
    renderer = factory(canvas);
  } catch (e) {
    $('error').textContent = String(e);
    play.disabled = true;
    return;
  }
  let world = new World(seedOf(seed.value)), player = new Player(), radius = 2, ratio = 1, selected = 1,
    playing = false, started = false, ready = false, hit = null, metrics = { calls: 0, triangles: 0, bytes: 0 },
    acc = 0, noticeUntil = 0, frames = 0, fps = 0, frameMs = 0, lastStat = performance.now(), last = lastStat,
    lastJob = 0, maxJob = 0, preview = true, targets = world.target(0, 0, radius), targetKey = '', lastHitName = '';
  const keys = new Set();
  const show = (s) => {
    $('notice').textContent = s;
    $('notice').classList.add('on');
    noticeUntil = performance.now() + 2000;
  };
  const resize = () => renderer.resize(innerWidth, innerHeight, Math.min(1, devicePixelRatio || 1) * ratio);
  addEventListener('resize', resize);
  resize();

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
    const cx = chunkCoord(player.pos.x), cz = chunkCoord(player.pos.z), k = `${cx},${cz},${radius}`;
    if (k === targetKey) return;
    targetKey = k;
    ready = false;
    targets = world.target(player.pos.x, player.pos.z, radius);
    const want = new Set(targets.map(t => key(t.cx, t.cz)));
    for (const [k, c] of world.chunks) {
      if (!want.has(k)) {
        renderer.remove(k);
        world.unload(c.cx, c.cz);
      }
    }
  }

  function work() {
    const t = performance.now();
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
    lastJob = performance.now() - t;
    maxJob = Math.max(maxJob, lastJob);
    ready = targets.every(t => world.chunks.has(key(t.cx, t.cz))) && world.dirty.size === 0;
  }

  const tiles = [0, 2, 3, 4, 5, 7, 8], a = atlas();
  for (let i = 1; i <= 7; i++) {
    const b = document.createElement('button');
    b.className = 'slot';
    b.title = NAMES[i];
    b.setAttribute('aria-label', NAMES[i]);
    const n = document.createElement('b');
    n.textContent = String(i);
    const c = document.createElement('canvas');
    c.width = c.height = 16;
    c.getContext('2d').drawImage(a, tiles[i - 1] * 16, 0, 16, 16, 0, 0, 16, 16);
    b.append(n, c);
    b.addEventListener('mousedown', e => e.stopPropagation());
    b.onclick = () => choose(i);
    $('hotbar').append(b);
  }

  function choose(n) {
    selected = ((n - 1 + 7) % 7) + 1;
    Array.from($('hotbar').children).forEach((x, i) => x.classList.toggle('active', i + 1 === selected));
    $('selected').textContent = `${NAMES[selected]} · ∞`;
  }
  choose(1);

  function pause() {
    playing = false;
    keys.clear();
    hud.hidden = true;
    menu.hidden = false;
    $('menu-label').textContent = '旅程暫停';
    play.innerHTML = '繼續探索 <span>→</span>';
    newworld.hidden = false;
    seed.disabled = true;
    $('random').disabled = true;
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
      started = true;
    }
    lock();
  };
  newworld.onclick = () => {
    if (!confirm('開始新世界會清除目前的方塊修改，確定嗎？')) return;
    started = false;
    seed.disabled = false;
    $('random').disabled = false;
    newworld.hidden = true;
    play.innerHTML = '開始探索 <span>→</span>';
    $('menu-label').textContent = '開啟你的旅程';
    reset(seed.value);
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
  document.addEventListener('mousemove', e => {
    if (!playing) return;
    player.yaw = (player.yaw - e.movementX * .0024) % (Math.PI * 2);
    player.pitch = Math.max(-1.53, Math.min(1.53, player.pitch - e.movementY * .0024));
  });
  document.addEventListener('keydown', e => {
    if (!playing) return;
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'ShiftLeft', 'ShiftRight'].includes(e.code)) {
      e.preventDefault();
      keys.add(e.code);
    }
    if (/^Digit[1-7]$/.test(e.code)) choose(Number(e.code.slice(-1)));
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
      if (hit.y === 0) {
        show('基岩不可破壞');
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
      const ok = world.set(p.x, p.y, p.z, selected);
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
  input('radius').oninput = () => {
    radius = Number(input('radius').value);
    $('radOut').textContent = String(radius);
    updateTargets();
  };
  $('quality').onchange = () => {
    ratio = Number($('quality').value);
    resize();
  };
  input('showstats').onchange = () => { $('stats').hidden = !input('showstats').checked; };
  reset(seed.value);

  function frame(now) {
    const raw = (now - last) / 1000;
    last = now;
    const dt = Math.min(.05, Math.max(0, raw));
    if (playing) {
      acc += dt;
      while (acc >= 1 / 120) {
        player.step(world, 1 / 120, keys);
        acc -= 1 / 120;
      }
      updateTargets();
      hit = ray(world, player.eye(), player.direction());
    } else {
      acc = 0;
      hit = null;
    }
    // One chunk job per frame. Prioritize mesh near the player once its 4 neighbors exist.
    if (!ready) {
      const first = targets.find(t => world.dirty.has(key(t.cx, t.cz)) && [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([x, z]) => world.chunks.has(key(t.cx + x, t.cz + z)) || !targets.some(n => n.cx === t.cx + x && n.cz === t.cz + z)));
      if (first) {
        const t = performance.now(), k = key(first.cx, first.cz);
        world.dirty.delete(k);
        renderer.put(k, meshChunk(world, world.chunks.get(k)));
        lastJob = performance.now() - t;
        maxJob = Math.max(maxJob, lastJob);
        ready = targets.every(t => world.chunks.has(key(t.cx, t.cz))) && !world.dirty.size;
      } else work();
    } else if (world.dirty.size) {
      ready = false;
      work();
    }
    let eye = player.eye(), dir = player.direction();
    if (preview) {
      const angle = now * .000025;
      eye = { x: player.pos.x + Math.sin(angle) * 5, y: player.pos.y + 11, z: player.pos.z + Math.cos(angle) * 5 };
      dir = { x: Math.sin(-player.yaw) * .82, y: -.42, z: -Math.cos(player.yaw) * .82 };
      const l = Math.hypot(dir.x, dir.y, dir.z);
      dir = { x: dir.x / l, y: dir.y / l, z: dir.z / l };
    }
    metrics = renderer.draw(eye, dir, hit, radius);
    frames++;
    if (now - lastStat >= 500) {
      fps = frames * 1000 / (now - lastStat);
      frameMs = (now - lastStat) / frames;
      frames = 0;
      lastStat = now;
      const pos = player.pos;
      $('stats').textContent = `${fps.toFixed(0)} FPS  ·  ${frameMs.toFixed(1)} ms\nXYZ  ${pos.x.toFixed(1)} / ${pos.y.toFixed(1)} / ${pos.z.toFixed(1)}\n區塊  ${world.chunks.size}/${targets.length}  ·  待更新 ${world.dirty.size}\nDraw  ${metrics.calls}  ·  Tri ${metrics.triangles.toLocaleString()}\nMesh  ${(metrics.bytes / 1048576).toFixed(1)} MiB\nJob   ${lastJob.toFixed(1)} / peak ${maxJob.toFixed(1)} ms\n${renderer.name}`;
    }
    if (playing) {
      const name = hit ? NAMES[hit.block] : '';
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
  // Read-only diagnostics for acceptance tests; no gameplay mutation API.
  Object.defineProperty(window, 'horizonDiagnostics', {
    value: () => ({
      fps, frameMs, playing, ready, seed: world.seed, position: { ...player.pos }, grounded: player.grounded,
      loaded: world.chunks.size, dirty: world.dirty.size, edits: world.editCount, changes: world.changes,
      center: [chunkCoord(player.pos.x), chunkCoord(player.pos.z)], metrics: { ...metrics }, maxJob,
      renderer: renderer.name, selected, hit: hit ? { ...hit } : null,
    }),
    configurable: false,
  });
  requestAnimationFrame(frame);
  canvas.addEventListener('webglcontextlost', e => {
    e.preventDefault();
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    play.disabled = true;
    $('error').textContent = 'WebGL 裝置已中斷，請重新整理頁面。';
  });
}
