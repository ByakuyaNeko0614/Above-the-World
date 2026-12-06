// HUD、熱鍵列、背包、3×3 自由合成與配方書、五大工藝站視窗、生理條與地標管理（DOM 層）。
import { B } from './constants.js';
import { BLOCKS, blockTile } from './blocks.js';
import { biomeAt } from './worldgen.js';
import { DIMENSION_IDS, getDimension } from './dimensions.js';
import { createIconFactory, createTooltipController } from './icons.js';
import { ITEM_LIST, AFFIXES, itemOf } from './items.js';
import { addItem, countItem, MAX_STACK } from './inventory.js';
import {
  RECIPE_CATEGORIES,
  matchGrid,
  canCraftRecipe,
  craftBatch,
  autoFillGrid,
  filterRecipes,
} from './crafting.js';
import {
  SMELT_MAP,
  FUEL_BURN,
  BREW_RECIPES,
  ensureKilnEntity,
  ensureChestEntity,
  infuseToolWithAffix,
  brewAlchemyRecipe,
  quickTransferSlot,
  sortChestSlots,
  getSignLines,
  setSignLines,
  computeAstrolabeClue,
} from './stations.js';
import { t, COMPASS, localizedBlockName, localizedBiomeName } from './i18n.js';
import { MAX_WAYPOINTS, WAYPOINT_COLORS, addWaypoint, removeWaypoint, waypointBearing } from './waypoints.js';

const $ = (id) => document.getElementById(id);
const RING_C = 87.96;

export function createHud(state, settings, callbacks) {
  let atlasCanvas = null;
  const icons = createIconFactory();
  const tooltip = createTooltipController();

  const tr = (k, vars) => t(settings.language, k, vars);
  const bName = (id) => localizedBlockName(id, settings.language);

  function setAtlasCanvas(c) {
    atlasCanvas = c;
    icons.clearCache();
  }

  function show(s) {
    $('notice').textContent = s;
    $('notice').classList.add('on');
    state.noticeUntil = performance.now() + 2400;
  }

  function bindTooltip(el, entryId, slot = null) {
    if (!entryId) return;
    el.addEventListener('pointerenter', (e) => tooltip.show(el, entryId, slot, settings.language, bName(entryId), e.clientX, e.clientY));
    el.addEventListener('pointermove', (e) => tooltip.move(el, e.clientX, e.clientY));
    el.addEventListener('pointerleave', () => tooltip.hide());
    el.addEventListener('focus', () => tooltip.show(el, entryId, slot, settings.language, bName(entryId)));
    el.addEventListener('blur', () => tooltip.hide());
  }

  function makeIcon(entryId, size = 24) {
    return icons.makeIcon(entryId, atlasCanvas, size);
  }

  function decorateSlot(btn, s, size = 26) {
    btn.append(makeIcon(s.id, size));
    bindTooltip(btn, s.id, s);
    if (s.count > 1 || (s.id < 1000 && s.count > 0)) {
      const cnt = document.createElement('span');
      cnt.className = 'cnt';
      cnt.textContent = String(s.count);
      btn.append(cnt);
    }
    if (s.maxDur && s.dur < s.maxDur) {
      const bar = document.createElement('div');
      bar.className = 'dur-bar';
      const fill = document.createElement('div');
      fill.className = 'dur-fill';
      const pct = Math.max(0, Math.min(100, Math.round((s.dur / s.maxDur) * 100)));
      fill.style.width = `${pct}%`;
      if (pct < 25) fill.style.background = '#ff7b7b';
      bar.append(fill);
      btn.append(bar);
    }
    if (Array.isArray(s.affixes) && s.affixes.length > 0) {
      btn.style.boxShadow = 'inset 0 0 0 1px #86fae8aa';
    }
  }

  function choose(n) {
    state.selected = ((n - 1 + 9) % 9) + 1;
    Array.from($('hotbar').children).forEach((x, i) => x.classList.toggle('active', i + 1 === state.selected));
    if (state.mode === 'survival') {
      const s = state.inventory[state.selected - 1];
      $('selected').textContent = s ? `${bName(s.id)} × ${s.count}` : tr('emptyHand');
    } else {
      const id = state.hotbar[state.selected - 1];
      $('selected').textContent = `${bName(id)} · ∞`;
    }
  }

  function renderHotbar() {
    const bar = $('hotbar');
    bar.innerHTML = '';
    for (let i = 1; i <= 9; i++) {
      const b = document.createElement('button');
      b.className = 'slot';
      const slot = state.mode === 'survival' ? state.inventory[i - 1] : null;
      const entryId = state.mode === 'survival' ? (slot ? slot.id : 0) : state.hotbar[i - 1];
      const title = entryId ? bName(entryId) : tr('emptySlot');
      b.setAttribute('aria-label', title);
      const n = document.createElement('b');
      n.textContent = String(i);
      b.append(n);
      if (slot) decorateSlot(b, slot, 30);
      else if (entryId) {
        b.append(makeIcon(entryId, 30));
        bindTooltip(b, entryId, null);
      }
      b.addEventListener('mousedown', e => e.stopPropagation());
      b.onclick = () => choose(i);
      bar.append(b);
    }
    choose(state.selected);
  }

  function renderVitals() {
    if (state.mode !== 'survival') return;
    const full = settings.survivalDifficulty === 'full';
    const sub = state.oxygen < 9.95 || state.player.submerged(state.world);
    const oxBubbles = sub ? Math.max(0, Math.ceil(state.oxygen)) : -1;
    const sig = `${state.health}|${Math.round(state.hunger ?? 20)}|${Math.round(state.temperature ?? 50)}|${oxBubbles}|${full}|${settings.language}`;
    if (sig === state.lastVitalsSig) return;
    state.lastVitalsSig = sig;
    let hStr = '';
    for (let i = 0; i < 10; i++) {
      const hp = state.health - i * 2;
      hStr += hp >= 2 ? '♥' : hp === 1 ? '❥' : '♡';
    }
    $('hearts').textContent = `${hStr} ${state.health}/20`;
    $('hunger').hidden = !full;
    $('temp').hidden = !full;
    if (full) {
      $('hunger').textContent = `${tr('hungerLabel')} ${Math.round(state.hunger ?? 20)}/20`;
      $('temp').textContent = `${tr('tempLabel')} ${Math.round(state.temperature ?? 50)}°`;
    }
    if (oxBubbles >= 0) {
      $('oxygen').textContent = `${tr('oxygenLabel')} ${'●'.repeat(oxBubbles)}${'○'.repeat(10 - oxBubbles)}`;
    } else {
      $('oxygen').textContent = '';
    }
  }

  function syncModeUI() {
    state.survivalDifficulty = settings.survivalDifficulty;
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

  function renderStationSection(body, st) {
    const dim = state.world.activeDim;
    const box = document.createElement('div');
    box.className = 'station-box';
    if (st.kind === 'kiln') {
      const kiln = ensureKilnEntity(state.world.blockEntities, dim, st.x, st.y, st.z);
      const h = document.createElement('div');
      h.className = 'inv-sep';
      h.textContent = `${tr('kilnTitle')} · 🔥 ${Math.round(kiln.burnLeft)}s`;
      box.append(h);
      const row = document.createElement('div');
      row.className = 'equip-row';
      const mkBtn = (label, slot, onClick) => {
        const b = document.createElement('button');
        b.className = 'inv-slot';
        b.style.width = '54px';
        b.title = label;
        if (slot) decorateSlot(b, slot, 24);
        else b.textContent = label;
        b.onclick = onClick;
        return b;
      };
      row.append(mkBtn('原料', kiln.input, () => {
        if (kiln.input) {
          const rem = addItem(state.inventory, kiln.input.id, kiln.input.count, kiln.input);
          if (rem === kiln.input.count) { show(tr('invFull')); return; }
          if (rem > 0) { kiln.input.count = rem; show(tr('invFull')); }
          else kiln.input = null;
        } else if (state.invSwapIdx >= 0 && state.inventory[state.invSwapIdx] && SMELT_MAP[state.inventory[state.invSwapIdx].id]) {
          kiln.input = { id: state.inventory[state.invSwapIdx].id, count: state.inventory[state.invSwapIdx].count };
          state.inventory[state.invSwapIdx] = null;
          state.invSwapIdx = -1;
        }
        state.world.blockEntities.set(dim, st.x, st.y, st.z, kiln);
        renderHotbar();
        renderInvModal();
      }));
      row.append(mkBtn('燃料', kiln.fuel, () => {
        if (kiln.fuel) {
          const rem = addItem(state.inventory, kiln.fuel.id, kiln.fuel.count, kiln.fuel);
          if (rem === kiln.fuel.count) { show(tr('invFull')); return; }
          if (rem > 0) { kiln.fuel.count = rem; show(tr('invFull')); }
          else kiln.fuel = null;
        } else if (state.invSwapIdx >= 0 && state.inventory[state.invSwapIdx] && FUEL_BURN[state.inventory[state.invSwapIdx].id]) {
          kiln.fuel = { id: state.inventory[state.invSwapIdx].id, count: state.inventory[state.invSwapIdx].count };
          state.inventory[state.invSwapIdx] = null;
          state.invSwapIdx = -1;
        }
        state.world.blockEntities.set(dim, st.x, st.y, st.z, kiln);
        renderHotbar();
        renderInvModal();
      }));
      row.append(mkBtn('產出', kiln.output, () => {
        if (kiln.output) {
          const rem = addItem(state.inventory, kiln.output.id, kiln.output.count, kiln.output);
          if (rem === kiln.output.count) { show(tr('invFull')); return; }
          if (rem > 0) { kiln.output.count = rem; show(tr('invFull')); }
          else kiln.output = null;
          state.world.blockEntities.set(dim, st.x, st.y, st.z, kiln);
          renderHotbar();
          renderInvModal();
        }
      }));
      box.append(row);
    } else if (st.kind === 'altar') {
      const h = document.createElement('div');
      h.className = 'inv-sep';
      h.textContent = tr('altarTitle');
      box.append(h);
      const list = document.createElement('div');
      list.className = 'craft-list';
      for (const af of Object.values(AFFIXES)) {
        const b = document.createElement('button');
        b.className = 'craft-btn';
        const nm = settings.language === 'en' ? af.enName : af.name;
        b.textContent = `${nm} (${af.cost.map(([id, q]) => `${bName(id)}×${q}`).join('+')})`;
        b.disabled = state.invSwapIdx < 0 || !state.inventory[state.invSwapIdx];
        b.onclick = () => {
          const res = infuseToolWithAffix(state.inventory, state.invSwapIdx, af.id);
          if (res.ok) {
            state.invSwapIdx = -1;
            renderHotbar();
            renderInvModal();
            show(nm);
          } else {
            show(res.error);
          }
        };
        list.append(b);
      }
      box.append(list);
    } else if (st.kind === 'cauldron') {
      const h = document.createElement('div');
      h.className = 'inv-sep';
      h.textContent = tr('cauldronTitle');
      box.append(h);
      const list = document.createElement('div');
      list.className = 'craft-list';
      for (const r of BREW_RECIPES) {
        const b = document.createElement('button');
        b.className = 'craft-btn';
        b.disabled = !canCraftRecipe(state.inventory, r);
        b.textContent = `${bName(r.out[0])} ×${r.out[1]}`;
        b.onclick = () => {
          if (brewAlchemyRecipe(state.inventory, r.id)) {
            renderHotbar();
            renderInvModal();
          }
        };
        list.append(b);
      }
      box.append(list);
    } else if (st.kind === 'astrolabe' || st.kind === 'portal') {
      const renderDimTransit = (parent) => {
        const dh = document.createElement('div');
        dh.className = 'inv-sep';
        dh.textContent = tr('dimTravelHead');
        parent.append(dh);
        const grid = document.createElement('div');
        grid.className = 'dim-grid';
        for (const dimId of DIMENSION_IDS) {
          const btn = document.createElement('button');
          btn.className = 'craft-btn' + (state.world.activeDim === dimId ? ' active' : '');
          const cfg = getDimension(dimId);
          const gTag = cfg.gravityScale < 1 ? ` · ${cfg.gravityScale}g` : '';
          btn.textContent = `${tr(`dim_${dimId}`)}${gTag}`;
          btn.disabled = state.world.activeDim === dimId;
          btn.onclick = () => {
            if (typeof callbacks.travelToDimension === 'function') {
              callbacks.travelToDimension(dimId);
              closeInventory(true);
            }
          };
          grid.append(btn);
        }
        parent.append(grid);
      };

      if (st.kind === 'astrolabe') {
        const h = document.createElement('div');
        h.className = 'inv-sep';
        h.textContent = tr('astrolabeTitle');
        box.append(h);
        const clueBtn = document.createElement('button');
        clueBtn.className = 'primary';
        clueBtn.textContent = tr('wpAddBtn') + ' (星象推算)';
        clueBtn.onclick = () => {
          const clue = computeAstrolabeClue(state.player.pos, state.world.seed);
          state.waypoints = addWaypoint(state.waypoints, {
            name: clue.name,
            x: clue.x,
            y: clue.y,
            z: clue.z,
            color: WAYPOINT_COLORS[2] || '#8ad8ff',
            dim: state.world.activeDim,
          });
          callbacks.resetMinimap();
          show(clue.name);
        };
        box.append(clueBtn);
      } else {
        $('invTitle').textContent = tr('dimTravelHead');
      }
      renderDimTransit(box);
    } else if (st.kind === 'chest') {
      const chest = ensureChestEntity(state.world.blockEntities, dim, st.x, st.y, st.z);
      const head = document.createElement('div');
      head.className = 'inv-head';
      const h = document.createElement('div');
      h.className = 'inv-sep';
      h.textContent = tr('chestTitle');
      const sortBtn = document.createElement('button');
      sortBtn.className = 'mini';
      sortBtn.textContent = tr('chestSortBtn');
      sortBtn.onclick = () => {
        sortChestSlots(chest.slots);
        state.world.blockEntities.set(dim, st.x, st.y, st.z, chest);
        renderInvModal();
      };
      head.append(h, sortBtn);
      box.append(head);
      const grid = document.createElement('div');
      grid.className = 'inv-grid';
      for (let i = 0; i < chest.slots.length; i++) {
        const s = chest.slots[i];
        const btn = document.createElement('button');
        btn.className = 'inv-slot';
        if (s) decorateSlot(btn, s, 22);
        btn.onclick = () => {
          if (s && quickTransferSlot(chest.slots, i, state.inventory)) {
            state.world.blockEntities.set(dim, st.x, st.y, st.z, chest);
            renderHotbar();
            renderInvModal();
          } else if (!s && state.invSwapIdx >= 0 && quickTransferSlot(state.inventory, state.invSwapIdx, chest.slots)) {
            state.invSwapIdx = -1;
            state.world.blockEntities.set(dim, st.x, st.y, st.z, chest);
            renderHotbar();
            renderInvModal();
          }
        };
        grid.append(btn);
      }
      box.append(grid);
    } else if (st.kind === 'sign') {
      const h = document.createElement('div');
      h.className = 'inv-sep';
      h.textContent = tr('signTitle');
      box.append(h);
      const lines = getSignLines(state.world.blockEntities, dim, st.x, st.y, st.z);
      const inputs = [0, 1, 2].map((idx) => {
        const inp = document.createElement('input');
        inp.className = 'field';
        inp.maxLength = 24;
        inp.value = lines[idx] || '';
        inp.style.marginBottom = '6px';
        box.append(inp);
        return inp;
      });
      const saveBtn = document.createElement('button');
      saveBtn.className = 'primary';
      saveBtn.textContent = tr('signSaveBtn');
      saveBtn.onclick = () => {
        setSignLines(state.world.blockEntities, dim, st.x, st.y, st.z, inputs.map(x => x.value));
        callbacks.autosave(true);
        closeInventory(true);
      };
      box.append(saveBtn);
    }
    body.append(box);
  }

  function renderInvModal() {
    const body = $('invBody');
    body.innerHTML = '';

    if (state.activeStation) {
      renderStationSection(body, state.activeStation);
      if (state.activeStation.kind === 'sign' || state.activeStation.kind === 'portal') return;
    }

    tooltip.hide();
    if (state.mode === 'creative' && !state.activeStation) {
      $('invTitle').textContent = tr('blockPickerTitle');
      state.pickerCat = state.pickerCat || 'all';

      const tabs = document.createElement('div');
      tabs.className = 'craft-tabs';
      const tabBtns = [];
      for (const [cid, lbl] of [['all', tr('pickerAll')], ['blocks', tr('pickerBlocks')], ['stations', tr('pickerStations')], ['items', tr('pickerItems')]]) {
        const tb = document.createElement('button');
        tb.className = 'tab-btn' + (state.pickerCat === cid ? ' active' : '');
        tb.textContent = lbl;
        tb.onclick = () => {
          state.pickerCat = cid;
          for (const [id2, b2] of tabBtns) b2.classList.toggle('active', id2 === cid);
          populatePicker();
        };
        tabBtns.push([cid, tb]);
        tabs.append(tb);
      }
      const sInp = document.createElement('input');
      sInp.className = 'field';
      sInp.style.marginBottom = '10px';
      sInp.placeholder = tr('pickerSearchPlaceholder');
      sInp.value = state.pickerQuery || '';
      const grid = document.createElement('div');
      grid.className = 'inv-grid';

      const populatePicker = () => {
        tooltip.hide();
        grid.innerHTML = '';
        const pCat = state.pickerCat || 'all';
        const pQuery = (state.pickerQuery || '').trim().toLowerCase();
        const addPickerEntry = (id) => {
          const nm = bName(id);
          if (pQuery && !nm.toLowerCase().includes(pQuery)) return;
          const btn = document.createElement('button');
          btn.className = 'inv-slot';
          if (state.hotbar[state.selected - 1] === id) btn.classList.add('pick');
          btn.setAttribute('aria-label', nm);
          btn.append(makeIcon(id, 28));
          bindTooltip(btn, id, null);
          btn.onclick = () => {
            state.hotbar[state.selected - 1] = id;
            renderHotbar();
            closeInventory(true);
            show(tr('pickedSlot', { slot: state.selected, name: nm }));
          };
          grid.append(btn);
        };

        for (const blk of BLOCKS.filter(b => b.placeable)) {
          const isTech = Boolean(blk.station) || (blk.id >= 59 && blk.id <= 65) || blk.id === B.GlowCrystal || blk.id === B.Torch || blk.id === B.Lantern;
          if (pCat === 'items') continue;
          if (pCat === 'stations' && !isTech) continue;
          if (pCat === 'blocks' && isTech) continue;
          addPickerEntry(blk.id);
        }
        if (pCat === 'all' || pCat === 'items') {
          for (const it of ITEM_LIST) addPickerEntry(it.id);
        }
      };

      sInp.oninput = () => { state.pickerQuery = sInp.value; populatePicker(); };
      body.append(tabs, sInp, grid);
      populatePicker();
      return;
    }

    $('invTitle').textContent = state.activeStation?.kind === 'artisan' ? bName(B.ArtisanBench) : tr('invTitle');

    // 1. 護甲與飾品槽位
    const eqHead = document.createElement('div');
    eqHead.className = 'inv-sep';
    eqHead.textContent = tr('equipHead');
    body.append(eqHead);

    const EQUIP_NAMES = settings.language === 'en'
      ? { head: 'Head', chest: 'Chest', legs: 'Legs', feet: 'Feet', acc1: 'Acc 1', acc2: 'Acc 2' }
      : { head: '頭盔', chest: '胸甲', legs: '護腿', feet: '戰靴', acc1: '飾品', acc2: '飾品' };
    const eqRow = document.createElement('div');
    eqRow.className = 'equip-row';
    for (const keyName of ['head', 'chest', 'legs', 'feet', 'acc1', 'acc2']) {
      const slot = state.equipment[keyName];
      const b = document.createElement('button');
      b.className = 'inv-slot';
      b.style.width = '48px';
      b.setAttribute('aria-label', slot ? bName(slot.id) : EQUIP_NAMES[keyName]);
      if (slot) decorateSlot(b, slot, 26);
      else {
        const sp = document.createElement('span');
        sp.className = 'equip-empty';
        sp.textContent = EQUIP_NAMES[keyName];
        b.append(sp);
      }
      b.onclick = () => {
        const pick = state.invSwapIdx >= 0 ? state.inventory[state.invSwapIdx] : null;
        if (pick) {
          const it = itemOf(pick.id);
          const match = (it?.armorSlot === keyName) || (it?.accessorySlot && keyName.startsWith('acc'));
          if (match) {
            state.inventory[state.invSwapIdx] = slot;
            state.equipment[keyName] = pick;
            state.invSwapIdx = -1;
            renderHotbar();
            renderInvModal();
          }
        } else if (slot) {
          const rem = addItem(state.inventory, slot.id, 1, slot);
          if (rem === 0) {
            state.equipment[keyName] = null;
            renderHotbar();
            renderInvModal();
          } else {
            show(tr('invFull'));
          }
        }
      };
      eqRow.append(b);
    }
    body.append(eqRow);

    // 2. 背包 36 格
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
      btn.setAttribute('aria-label', s ? `${bName(s.id)} × ${s.count}` : tr('emptySlot'));
      if (s) decorateSlot(btn, s, 26);
      btn.onclick = () => {
        if (state.invSwapIdx < 0) {
          if (state.inventory[i]) state.invSwapIdx = i;
        } else if (state.invSwapIdx === i) {
          state.invSwapIdx = -1;
        } else {
          const aSlot = state.inventory[state.invSwapIdx], bSlot = state.inventory[i];
          if (aSlot && bSlot && aSlot.id === bSlot.id && !(aSlot.affixes?.length) && !(bSlot.affixes?.length) && bSlot.count < MAX_STACK) {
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

    // 3. 自由合成格（隨身 2×2 / 手藝台 3×3）與結果預覽
    const cHead = document.createElement('div');
    cHead.className = 'inv-sep';
    cHead.textContent = tr('craftHead');
    body.append(cHead);

    const gSize = state.activeStation?.kind === 'artisan' ? 3 : 2;
    const bench = document.createElement('div');
    bench.className = 'craft-bench';
    const cGrid = document.createElement('div');
    cGrid.className = gSize === 3 ? 'craft-grid-3' : 'craft-grid-2';

    const subGrid = [];
    for (let r = 0; r < gSize; r++) {
      for (let c = 0; c < gSize; c++) {
        const gIdx = r * gSize + c;
        subGrid.push(state.craftGrid[gIdx] || null);
        const slot = state.craftGrid[gIdx];
        const cellBtn = document.createElement('button');
        cellBtn.className = 'inv-slot';
        if (slot) decorateSlot(cellBtn, slot, 22);
        cellBtn.onclick = () => {
          if (slot) {
            const rem = addItem(state.inventory, slot.id, slot.count || 1, slot);
            if (rem > 0) {
              slot.count = rem;
              show(tr('invFull'));
              return;
            }
            state.craftGrid[gIdx] = null;
          } else if (state.invSwapIdx >= 0 && state.inventory[state.invSwapIdx]) {
            const src = state.inventory[state.invSwapIdx];
            const taken = { ...src, count: 1 };
            if (Array.isArray(src.affixes)) taken.affixes = [...src.affixes];
            state.craftGrid[gIdx] = taken;
            src.count--;
            if (src.count <= 0) {
              state.inventory[state.invSwapIdx] = null;
              state.invSwapIdx = -1;
            }
          }
          renderHotbar();
          renderInvModal();
        };
        cGrid.append(cellBtn);
      }
    }

    const matched = matchGrid(subGrid, gSize, gSize === 3);
    const outBtn = document.createElement('button');
    outBtn.className = 'inv-slot pick';
    outBtn.style.width = '50px';
    if (matched) {
      decorateSlot(outBtn, { id: matched.out[0], count: matched.out[1] }, 26);
      outBtn.onclick = () => {
        const sim = state.inventory.map(s => (s ? { ...s } : null));
        if (addItem(sim, matched.out[0], matched.out[1]) === 0) {
          addItem(state.inventory, matched.out[0], matched.out[1]);
          for (let i = 0; i < gSize * gSize; i++) state.craftGrid[i] = null;
          renderHotbar();
          renderInvModal();
        } else {
          show(tr('invFull'));
        }
      };
    } else {
      outBtn.textContent = '→';
    }
    bench.append(cGrid, outBtn);
    body.append(bench);

    // 4. 分類藍圖配方書（7 頁籤 + 搜尋 + 自動填入 + ×1/×5/全部）
    const tabs = document.createElement('div');
    tabs.className = 'craft-tabs';
    const tabMap = {
      all: tr('tabAll'), tools: tr('tabTools'), building: tr('tabBuilding'),
      smelting: tr('tabSmelting'), resonance: tr('tabResonance'), armor: tr('tabArmor'),
      alchemy: tr('tabAlchemy'), dimensional: tr('tabDimensional'),
    };
    const rTabBtns = [];
    for (const cat of ['all', ...RECIPE_CATEGORIES]) {
      const tb = document.createElement('button');
      tb.className = 'tab-btn' + (state.recipeCat === cat ? ' active' : '');
      tb.textContent = tabMap[cat] || cat;
      tb.onclick = () => {
        state.recipeCat = cat;
        for (const [c2, b2] of rTabBtns) b2.classList.toggle('active', c2 === cat);
        populateRecipes();
      };
      rTabBtns.push([cat, tb]);
      tabs.append(tb);
    }
    body.append(tabs);

    const toolsRow = document.createElement('div');
    toolsRow.className = 'craft-tools';
    const sInp = document.createElement('input');
    sInp.className = 'field';
    sInp.placeholder = tr('searchPlaceholder');
    sInp.value = state.recipeQuery || '';
    const fChkLabel = document.createElement('label');
    fChkLabel.style.margin = '0';
    fChkLabel.style.fontSize = '11px';
    const fChk = document.createElement('input');
    fChk.type = 'checkbox';
    fChk.checked = Boolean(state.recipeCraftableOnly);
    fChkLabel.append(fChk, ` ${tr('craftableOnly')}`);
    toolsRow.append(sInp, fChkLabel);
    body.append(toolsRow);

    const cList = document.createElement('div');
    cList.className = 'craft-list';
    const populateRecipes = () => {
      tooltip.hide();
      cList.innerHTML = '';
      const filtered = filterRecipes({
        category: state.recipeCat,
        query: state.recipeQuery,
        inv: state.inventory,
        discovered: state.discoveredRecipes,
        craftableOnly: state.recipeCraftableOnly,
        showAll: settings.showAllRecipes,
        lang: settings.language,
      });

      for (const r of filtered.slice(0, 40)) {
        const row = document.createElement('div');
        row.className = 'craft-item';
        const left = document.createElement('div');
        left.className = 'craft-row-main';
        left.append(makeIcon(r.out[0], 24));
        const textWrap = document.createElement('div');
        textWrap.style.minWidth = '0';
        const title = document.createElement('div');
        title.textContent = `${bName(r.out[0])} ×${r.out[1]}`;
        const costLine = document.createElement('div');
        costLine.className = 'craft-cost';
        costLine.textContent = r.cost.map(([id, q]) => `${bName(id)} ${countItem(state.inventory, id)}/${q}`).join(' + ');
        textWrap.append(title, costLine);
        left.append(textWrap);
        bindTooltip(left, r.out[0], null);

        const acts = document.createElement('div');
        acts.className = 'craft-item-acts';
        const can = canCraftRecipe(state.inventory, r);
        const fillBtn = document.createElement('button');
        fillBtn.textContent = tr('fillGridBtn');
        fillBtn.disabled = !can;
        fillBtn.onclick = () => {
          const filled = autoFillGrid(state.inventory, r, gSize);
          if (filled.some(Boolean)) {
            for (let i = 0; i < gSize * gSize; i++) {
              const old = state.craftGrid[i];
              if (old) {
                const rem = addItem(state.inventory, old.id, old.count || 1, old);
                if (rem > 0) callbacks.onOverflowDrop?.({ ...old, count: rem });
              }
              state.craftGrid[i] = filled[i];
              if (filled[i]) {
                for (let k = 0; k < state.inventory.length; k++) {
                  if (state.inventory[k] && state.inventory[k].id === filled[i].id) {
                    state.inventory[k].count--;
                    if (state.inventory[k].count <= 0) state.inventory[k] = null;
                    break;
                  }
                }
              }
            }
            renderHotbar();
            renderInvModal();
          }
        };
        acts.append(fillBtn);
        for (const [lbl, cnt] of [['×1', 1], ['×5', 5], ['Max', 64]]) {
          const cb = document.createElement('button');
          cb.textContent = lbl;
          cb.disabled = !can;
          cb.onclick = () => {
            if (craftBatch(state.inventory, r, cnt) > 0) {
              renderHotbar();
              renderInvModal();
            }
          };
          acts.append(cb);
        }
        row.append(left, acts);
        cList.append(row);
      }
    };

    sInp.oninput = () => { state.recipeQuery = sInp.value; populateRecipes(); };
    fChk.onchange = () => { state.recipeCraftableOnly = fChk.checked; populateRecipes(); };
    body.append(cList);
    populateRecipes();
  }

  function openInventory(station = null) {
    if (!state.playing || state.dead) return;
    state.activeStation = station;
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
    tooltip.hide();
    // 關閉時把未製作的合成格物品還回背包，滿格則掉落於玩家腳邊
    for (let i = 0; i < state.craftGrid.length; i++) {
      const s = state.craftGrid[i];
      if (s) {
        const rem = addItem(state.inventory, s.id, s.count || 1, s);
        if (rem > 0) callbacks.onOverflowDrop?.({ ...s, count: rem });
        state.craftGrid[i] = null;
      }
    }
    state.activeStation = null;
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
      const wpDim = wp.dim || 'overworld';
      const dimShort = tr(`dim_${wpDim}`).split(' · ')[0];
      const { dist } = waypointBearing(state.player.pos.x, state.player.pos.z, state.player.yaw, wp);
      const coords = document.createElement('div');
      coords.className = 'wp-coords';
      coords.textContent = `[${dimShort}] · X ${Math.round(wp.x)} · Y ${Math.round(wp.y)} · Z ${Math.round(wp.z)} · ${Math.round(dist)}m`;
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
        if (wpDim !== state.world.activeDim && typeof callbacks.travelToDimension === 'function') {
          callbacks.travelToDimension(wpDim, wp.x, wp.z);
        }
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

  function activePlaceLabel(x, z) {
    const dimId = state.world.activeDim || 'overworld';
    if (dimId !== 'overworld') return tr(`dim_${dimId}`).split(' · ')[0];
    return localizedBiomeName(biomeAt(Math.floor(x), Math.floor(z), state.world.seed), settings.language);
  }

  function updateStats(rendererName, workerCount) {
    const pos = state.player.pos;
    const statPlace = activePlaceLabel(pos.x, pos.z);
    const wTag = workerCount > 0 ? ` (W:${state.inFlight.size}/${workerCount})` : '';
    $('stats').textContent = `${state.fps.toFixed(0)} FPS  ·  ${state.frameMs.toFixed(1)} ms\nXYZ  ${pos.x.toFixed(1)} / ${pos.y.toFixed(1)} / ${pos.z.toFixed(1)} · ${statPlace}\n區塊  ${state.world.chunks.size}/${state.targets.length}  ·  待更新 ${state.world.dirty.size}${wTag}\nDraw  ${state.metrics.calls}  ·  Tri ${state.metrics.triangles.toLocaleString()}\nMesh  ${(state.metrics.bytes / 1048576).toFixed(1)} MiB\nJob   ${state.lastJob.toFixed(1)} / peak ${state.maxJob.toFixed(1)} ms\n${rendererName}`;
  }

  function updateCompassAndTarget() {
    const name = state.hit ? bName(state.hit.block) : '';
    if (name !== state.lastHitName) {
      $('target').textContent = name;
      state.lastHitName = name;
    }
    const deg = (((-state.player.yaw * 180 / Math.PI) % 360) + 360) % 360;
    const dirs = COMPASS[settings.language] ?? COMPASS['zh-Hant'];
    const compassText = `${dirs[Math.round(deg / 45) % 8]} · ${activePlaceLabel(state.player.pos.x, state.player.pos.z)}`;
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
