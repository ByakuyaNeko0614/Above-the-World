// HUD、熱鍵列、背包與合成視窗、地標管理與狀態通知控制。
import { BLOCKS, blockTile } from './blocks.js';
import { biomeAt } from './worldgen.js';
import { ATLAS_COLS } from './mesh.js';
import { countItem, canCraft, craft, RECIPES, MAX_STACK } from './inventory.js';
import { t, COMPASS, localizedBlockName, localizedRecipeName, localizedBiomeName } from './i18n.js';
import { MAX_WAYPOINTS, WAYPOINT_COLORS, addWaypoint, removeWaypoint, waypointBearing } from './waypoints.js';

const $ = (id) => document.getElementById(id);
const RING_C = 87.96;

export function createHud(state, settings, callbacks) {
  let atlasCanvas = null;

  const tr = (k, vars) => t(settings.language, k, vars);
  const bName = (id) => localizedBlockName(id, settings.language);

  function setAtlasCanvas(c) {
    atlasCanvas = c;
  }

  function show(s) {
    $('notice').textContent = s;
    $('notice').classList.add('on');
    state.noticeUntil = performance.now() + 2200;
  }

  function makeIcon(blkId, size = 16) {
    const c = document.createElement('canvas');
    c.width = c.height = 16;
    c.style.width = `${size}px`;
    c.style.height = `${size}px`;
    if (blkId > 0 && atlasCanvas) {
      const tIdx = blockTile(blkId, 2);
      const tilePx = Math.max(16, Math.round(atlasCanvas.width / ATLAS_COLS));
      c.getContext('2d').drawImage(
        atlasCanvas,
        (tIdx % ATLAS_COLS) * tilePx,
        Math.floor(tIdx / ATLAS_COLS) * tilePx,
        tilePx,
        tilePx,
        0,
        0,
        16,
        16,
      );
    }
    return c;
  }

  function choose(n) {
    state.selected = ((n - 1 + 9) % 9) + 1;
    Array.from($('hotbar').children).forEach((x, i) => x.classList.toggle('active', i + 1 === state.selected));
    if (state.mode === 'survival') {
      const s = state.inventory[state.selected - 1];
      $('selected').textContent = s ? `${bName(s.id)} × ${s.count}` : tr('emptyHand');
    } else {
      $('selected').textContent = `${bName(state.hotbar[state.selected - 1])} · ∞`;
    }
  }

  function renderHotbar() {
    const bar = $('hotbar');
    bar.innerHTML = '';
    for (let i = 1; i <= 9; i++) {
      const b = document.createElement('button');
      b.className = 'slot';
      const slot = state.mode === 'survival' ? state.inventory[i - 1] : null;
      const blkId = state.mode === 'survival' ? (slot ? slot.id : 0) : state.hotbar[i - 1];
      const title = blkId ? bName(blkId) : tr('emptySlot');
      b.title = title;
      b.setAttribute('aria-label', title);
      const n = document.createElement('b');
      n.textContent = String(i);
      b.append(n);
      if (blkId) b.append(makeIcon(blkId, 28));
      if (state.mode === 'survival' && slot && slot.count > 0) {
        const cnt = document.createElement('span');
        cnt.className = 'cnt';
        cnt.textContent = String(slot.count);
        b.append(cnt);
      }
      b.addEventListener('mousedown', e => e.stopPropagation());
      b.onclick = () => choose(i);
      bar.append(b);
    }
    choose(state.selected);
  }

  function renderVitals() {
    if (state.mode !== 'survival') return;
    let hStr = '';
    for (let i = 0; i < 10; i++) {
      const hp = state.health - i * 2;
      hStr += hp >= 2 ? '♥' : hp === 1 ? '❥' : '♡';
    }
    $('hearts').textContent = `${hStr} ${state.health}/20`;
    if (state.oxygen < 9.95 || state.player.submerged(state.world)) {
      const bubbles = Math.max(0, Math.ceil(state.oxygen));
      $('oxygen').textContent = `${tr('oxygenLabel')} ${'●'.repeat(bubbles)}${'○'.repeat(10 - bubbles)}`;
    } else {
      $('oxygen').textContent = '';
    }
  }

  function syncModeUI() {
    $('modeTag').textContent = state.mode === 'survival' ? tr('modeSurvival') : tr('modeCreative');
    $('hudMode').textContent = state.mode === 'survival' ? tr('hudSurvival') : tr('hudCreative');
    $('vitals').hidden = state.mode !== 'survival';
    callbacks.onSyncTouchCreative?.(state.mode === 'creative');
    renderVitals();
  }

  function resetMining() {
    state.mineTarget = '';
    state.mineProgress = 0;
    $('mineRing').hidden = true;
    $('mineArc').setAttribute('stroke-dashoffset', String(RING_C));
  }

  function renderInvModal() {
    const body = $('invBody');
    body.innerHTML = '';
    if (state.mode === 'creative') {
      $('invTitle').textContent = tr('blockPickerTitle');
      const grid = document.createElement('div');
      grid.className = 'inv-grid';
      for (const blk of BLOCKS.filter(b => b.placeable)) {
        const btn = document.createElement('button');
        btn.className = 'inv-slot';
        if (state.hotbar[state.selected - 1] === blk.id) btn.classList.add('pick');
        const nm = bName(blk.id);
        btn.title = nm;
        btn.setAttribute('aria-label', nm);
        btn.append(makeIcon(blk.id, 26));
        btn.onclick = () => {
          state.hotbar[state.selected - 1] = blk.id;
          renderHotbar();
          closeInventory(true);
          show(tr('pickedSlot', { slot: state.selected, name: nm }));
        };
        grid.append(btn);
      }
      body.append(grid);
      return;
    }

    $('invTitle').textContent = tr('invTitle');
    const tip = document.createElement('div');
    tip.className = 'inv-sep';
    tip.textContent = state.invSwapIdx >= 0 ? tr('invSwapTip') : tr('invTip');
    body.append(tip);

    const grid = document.createElement('div');
    grid.className = 'inv-grid';
    for (let i = 0; i < state.inventory.length; i++) {
      const s = state.inventory[i];
      const btn = document.createElement('button');
      btn.className = 'inv-slot';
      if (i < 9) btn.classList.add('hot');
      if (state.invSwapIdx === i) btn.classList.add('pick');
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
        if (state.invSwapIdx < 0) {
          if (state.inventory[i]) state.invSwapIdx = i;
        } else if (state.invSwapIdx === i) {
          state.invSwapIdx = -1;
        } else {
          const aSlot = state.inventory[state.invSwapIdx], bSlot = state.inventory[i];
          if (aSlot && bSlot && aSlot.id === bSlot.id && bSlot.count < MAX_STACK) {
            const mv = Math.min(aSlot.count, MAX_STACK - bSlot.count);
            bSlot.count += mv;
            aSlot.count -= mv;
            if (aSlot.count <= 0) state.inventory[state.invSwapIdx] = null;
          } else {
            state.inventory[state.invSwapIdx] = bSlot;
            state.inventory[i] = aSlot;
          }
          state.invSwapIdx = -1;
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
      btn.disabled = !canCraft(state.inventory, r);
      const nameSpan = document.createElement('span');
      nameSpan.textContent = localizedRecipeName(r, settings.language);
      const costSpan = document.createElement('span');
      costSpan.className = 'craft-cost';
      costSpan.textContent = r.cost.map(([id, q]) => `${bName(id)} ${countItem(state.inventory, id)}/${q}`).join(' + ');
      btn.append(nameSpan, costSpan);
      btn.onclick = () => {
        if (craft(state.inventory, r)) {
          renderHotbar();
          renderInvModal();
        }
      };
      cList.append(btn);
    }
    body.append(cList);
  }

  function openInventory() {
    if (!state.playing || state.dead) return;
    state.modalMode = 'inventory';
    state.playing = false;
    state.keys.clear();
    state.mouseHeld = false;
    resetMining();
    state.invSwapIdx = -1;
    renderInvModal();
    if (document.pointerLockElement === callbacks.canvas) document.exitPointerLock();
    callbacks.openDialog($('invDialog'));
  }

  function closeInventory(resume = true) {
    state.modalMode = null;
    if ($('invDialog').open) $('invDialog').close();
    if (resume && state.started && !state.dead) callbacks.enterPlay(true);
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
      btn.className = 'wp-swatch' + (state.wpColor === hex ? ' active' : '');
      btn.style.backgroundColor = hex;
      btn.title = hex;
      btn.setAttribute('aria-label', hex);
      btn.setAttribute('aria-checked', String(state.wpColor === hex));
      btn.setAttribute('role', 'radio');
      btn.onclick = () => {
        state.wpColor = hex;
        renderWpColors();
      };
      box.append(btn);
    }
  }

  function renderWpModal() {
    renderWpColors();
    const list = $('wpList');
    list.innerHTML = '';
    if (!state.waypoints.length) {
      const empty = document.createElement('div');
      empty.className = 'wp-empty';
      empty.textContent = tr('wpEmpty');
      list.append(empty);
      return;
    }
    for (const wp of state.waypoints) {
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
      const { dist } = waypointBearing(state.player.pos.x, state.player.pos.z, state.player.yaw, wp);
      const coords = document.createElement('div');
      coords.className = 'wp-coords';
      coords.textContent = `X ${Math.round(wp.x)} · Y ${Math.round(wp.y)} · Z ${Math.round(wp.z)} · ${Math.round(dist)}m`;
      meta.append(name, coords);

      const btns = document.createElement('div');
      btns.className = 'wp-btns';

      const tp = document.createElement('button');
      tp.type = 'button';
      tp.textContent = tr('wpTpBtn');
      if (state.mode !== 'creative') {
        tp.disabled = true;
        tp.title = tr('wpTpCreativeOnly');
      }
      tp.onclick = () => {
        if (state.mode !== 'creative') return;
        state.player.pos = { x: wp.x, y: wp.y, z: wp.z };
        state.player.vy = 0;
        state.player.fallStartY = null;
        callbacks.updateTargets();
        callbacks.resetMinimap();
        closeWpDialog(true);
        show(tr('wpTeleported', { name: wp.name }));
      };

      const del = document.createElement('button');
      del.type = 'button';
      del.textContent = tr('wpDelBtn');
      del.onclick = () => {
        state.waypoints = removeWaypoint(state.waypoints, wp.id);
        callbacks.resetMinimap();
        callbacks.autosave(false);
        renderWpModal();
        show(tr('wpRemoved', { name: wp.name }));
      };

      btns.append(tp, del);
      row.append(dot, meta, btns);
      list.append(row);
    }
  }

  function openWpDialog() {
    if (!state.playing || state.dead) return;
    state.modalMode = 'waypoints';
    state.playing = false;
    state.keys.clear();
    state.mouseHeld = false;
    resetMining();
    $('wpName').value = '';
    renderWpModal();
    if (document.pointerLockElement === callbacks.canvas) document.exitPointerLock();
    callbacks.openDialog($('wpDialog'));
  }

  function closeWpDialog(resume = true) {
    state.modalMode = null;
    if ($('wpDialog').open) $('wpDialog').close();
    if (resume && state.started && !state.dead) callbacks.enterPlay(true);
  }

  $('wpClose').onclick = () => closeWpDialog(true);
  $('wpDialog').addEventListener('cancel', (e) => {
    e.preventDefault();
    closeWpDialog(true);
  });
  $('wpAdd').onclick = () => {
    if (state.waypoints.length >= MAX_WAYPOINTS) {
      show(tr('wpFull', { max: MAX_WAYPOINTS }));
      return;
    }
    const rawName = $('wpName').value.trim();
    const wpName = rawName || tr('wpDefaultName', { n: state.waypoints.length + 1 });
    state.waypoints = addWaypoint(state.waypoints, {
      name: wpName,
      x: Math.round(state.player.pos.x * 10) / 10,
      y: Math.round(state.player.pos.y * 10) / 10,
      z: Math.round(state.player.pos.z * 10) / 10,
      color: state.wpColor,
      dim: state.world.activeDim,
    });
    $('wpName').value = '';
    callbacks.resetMinimap();
    callbacks.autosave(false);
    renderWpModal();
    show(tr('wpAdded', { name: wpName }));
  };
  $('wpName').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      $('wpAdd').click();
    }
  });

  function updateStats(rendererName, workerCount) {
    const pos = state.player.pos;
    const statBiome = localizedBiomeName(biomeAt(Math.floor(pos.x), Math.floor(pos.z), state.world.seed), settings.language);
    const wTag = workerCount > 0 ? ` (W:${state.inFlight.size}/${workerCount})` : '';
    $('stats').textContent = `${state.fps.toFixed(0)} FPS  ·  ${state.frameMs.toFixed(1)} ms\nXYZ  ${pos.x.toFixed(1)} / ${pos.y.toFixed(1)} / ${pos.z.toFixed(1)} · ${statBiome}\n區塊  ${state.world.chunks.size}/${state.targets.length}  ·  待更新 ${state.world.dirty.size}${wTag}\nDraw  ${state.metrics.calls}  ·  Tri ${state.metrics.triangles.toLocaleString()}\nMesh  ${(state.metrics.bytes / 1048576).toFixed(1)} MiB\nJob   ${state.lastJob.toFixed(1)} / peak ${state.maxJob.toFixed(1)} ms\n${rendererName}`;
  }

  function updateCompassAndTarget() {
    const name = state.hit ? bName(state.hit.block) : '';
    if (name !== state.lastHitName) {
      $('target').textContent = name;
      state.lastHitName = name;
    }
    const curBiome = biomeAt(Math.floor(state.player.pos.x), Math.floor(state.player.pos.z), state.world.seed);
    const deg = (((-state.player.yaw * 180 / Math.PI) % 360) + 360) % 360;
    const dirs = COMPASS[settings.language] ?? COMPASS['zh-Hant'];
    const compassText = `${dirs[Math.round(deg / 45) % 8]} · ${localizedBiomeName(curBiome, settings.language)}`;
    if (compassText !== state.lastCompassText) {
      $('compass').textContent = compassText;
      state.lastCompassText = compassText;
    }
  }

  function updateMineRing() {
    $('mineRing').hidden = false;
    $('mineArc').setAttribute('stroke-dashoffset', (RING_C * (1 - Math.min(1, state.mineProgress))).toFixed(2));
  }

  return {
    setAtlasCanvas,
    show,
    choose,
    renderHotbar,
    renderVitals,
    syncModeUI,
    resetMining,
    renderInvModal,
    openInventory,
    closeInventory,
    renderWpModal,
    openWpDialog,
    closeWpDialog,
    updateStats,
    updateCompassAndTarget,
    updateMineRing,
  };
}
