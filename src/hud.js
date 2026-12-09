// HUD、熱鍵列、背包、3×3 自由合成與配方書、五大工藝站視窗、生理條與地標管理（DOM 層）。
import { B } from './constants.js';
import { BLOCKS, blockTile } from './blocks.js';
import { biomeAt } from './worldgen.js';
import { DIMENSION_IDS, getDimension } from './dimensions.js';
import { createIconFactory, createTooltipController } from './icons.js';
import { ITEM_LIST, AFFIXES, itemOf, entryMaxStack } from './items.js';
import { addItem, countItem, MAX_STACK, canStackMerge, applyDragDistribute } from './inventory.js';
import { getCommandSuggestions } from './commands.js';
import {
  RECIPE_CATEGORIES,
  matchGrid,
  canCraftRecipe,
  craftBatch,
  autoFillGrid,
  filterRecipes,
  ingredientGroup,
  countRecipeIngredient,
  canCraftAtStation,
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
  let kilnRefs = null;
  let activeDrag = null;
  let slotEls = new Map();
  let craftOutBtnRef = null;
  let craftGridSizeRef = 2;
  let lastPtrX = 0;
  let lastPtrY = 0;
  let lastPickTime = 0;
  let lastPickKey = '';
  let cursorSig = '';
  let cmdHistIdx = 0;
  let cmdDraft = '';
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
    if (state.mode === 'spectator') {
      $('selected').textContent = '';
    } else if (state.mode === 'survival') {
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
    const isSpec = state.mode === 'spectator';
    const isSurv = state.mode === 'survival';
    $('modeTag').textContent = isSurv ? tr('modeSurvival') : isSpec ? tr('modeSpectator') : tr('modeCreative');
    $('hudMode').textContent = isSurv ? tr('hudSurvival') : isSpec ? tr('hudSpectator') : tr('hudCreative');
    $('vitals').hidden = !isSurv;
    $('hotbar').hidden = isSpec;
    $('selected').hidden = isSpec;
    if (isSpec) $('mineRing').hidden = true;
    callbacks.onSyncTouchCreative?.(state.mode === 'creative');
    renderVitals();
  }

  function resetMining() {
    state.mineTarget = '';
    state.mineProgress = 0;
    const ring = $('mineRing');
    ring.hidden = true;
    ring.classList.remove('finishing');
    $('mineArc').setAttribute('stroke-dashoffset', String(RING_C));
  }

  function cloneSlotObj(s) {
    if (!s) return null;
    const out = { ...s };
    if (Array.isArray(s.affixes)) out.affixes = [...s.affixes];
    return out;
  }

  function renderCursorItem(cx = null, cy = null) {
    if (typeof cx === 'number' && Number.isFinite(cx)) lastPtrX = cx;
    if (typeof cy === 'number' && Number.isFinite(cy)) lastPtrY = cy;
    const el = $('cursorItem');
    if (!el) return;
    const dlg = $('invDialog');
    if (dlg?.open && el.parentElement !== dlg) dlg.append(el);
    const cur = state.heldCursor;
    if (!cur || state.modalMode !== 'inventory' || cur.count <= 0) {
      el.hidden = true;
      if (cursorSig !== '') {
        el.innerHTML = '';
        cursorSig = '';
      }
      return;
    }
    const sig = `${cur.id}:${cur.count}:${cur.dur ?? ''}`;
    if (sig !== cursorSig) {
      cursorSig = sig;
      el.innerHTML = '';
      el.append(makeIcon(cur.id, 30));
      if (cur.count > 1 || (cur.id < 1000 && cur.count > 0)) {
        const cnt = document.createElement('span');
        cnt.className = 'cnt';
        cnt.textContent = String(cur.count);
        el.append(cnt);
      }
    }
    el.hidden = false;
    if (lastPtrX > 0 || lastPtrY > 0) {
      el.style.left = `${lastPtrX}px`;
      el.style.top = `${lastPtrY}px`;
    }
  }

  function activeStationChest() {
    const st = state.activeStation;
    if (st?.kind !== 'chest') return null;
    return ensureChestEntity(state.world.blockEntities, state.world.activeDim, st.x, st.y, st.z);
  }

  function activeStationKiln() {
    const st = state.activeStation;
    if (st?.kind !== 'kiln') return null;
    return ensureKilnEntity(state.world.blockEntities, state.world.activeDim, st.x, st.y, st.z);
  }

  function activeStationSaddlebag() {
    const st = state.activeStation;
    if (st?.kind !== 'saddlebag') return null;
    const mob = callbacks.getMobById?.(st.mobId);
    if (!mob) return null;
    if (!Array.isArray(mob.saddlebag)) mob.saddlebag = Array(18).fill(null);
    return mob.saddlebag;
  }

  function getSlotRef(group, idx) {
    if (group === 'inv') return state.inventory[Number(idx)] ?? null;
    if (group === 'craft') return state.craftGrid[Number(idx)] ?? null;
    if (group === 'equip') return state.equipment[idx] ?? null;
    if (group === 'altar') return state.altarItem ?? null;
    if (group === 'chest') return activeStationChest()?.slots?.[Number(idx)] ?? null;
    if (group === 'saddlebag') return activeStationSaddlebag()?.[Number(idx)] ?? null;
    if (group === 'kiln') {
      const k = activeStationKiln();
      return Number(idx) === 0 ? (k?.input ?? null) : (k?.fuel ?? null);
    }
    return null;
  }

  function setSlotRef(group, idx, val) {
    const dim = state.world.activeDim;
    const st = state.activeStation;
    if (group === 'inv') state.inventory[Number(idx)] = val;
    else if (group === 'craft') state.craftGrid[Number(idx)] = val;
    else if (group === 'equip') state.equipment[idx] = val;
    else if (group === 'altar') state.altarItem = val;
    else if (group === 'chest') {
      const ch = activeStationChest();
      if (ch) {
        ch.slots[Number(idx)] = val;
        state.world.blockEntities.set(dim, st.x, st.y, st.z, ch);
      }
    } else if (group === 'saddlebag') {
      const bag = activeStationSaddlebag();
      if (bag) bag[Number(idx)] = val;
    } else if (group === 'kiln') {
      const k = activeStationKiln();
      if (k) {
        if (Number(idx) === 0) k.input = val;
        else k.fuel = val;
        state.world.blockEntities.set(dim, st.x, st.y, st.z, k);
      }
    }
  }

  function canAcceptSlot(group, idx, item) {
    if (!item) return false;
    if (group === 'inv' || group === 'craft' || group === 'chest' || group === 'saddlebag') return true;
    if (group === 'kiln') return Number(idx) === 0 ? Boolean(SMELT_MAP[item.id]) : Boolean(FUEL_BURN[item.id]);
    if (group === 'equip') {
      const it = itemOf(item.id);
      return Boolean(it && (it.armorSlot === idx || (it.accessorySlot && String(idx).startsWith('acc'))));
    }
    if (group === 'altar') {
      const it = itemOf(item.id);
      return Boolean(it && (it.cat === 'tool' || it.cat === 'weapon' || it.cat === 'armor'));
    }
    return false;
  }

  function updateSlotDomInPlace(group, idx, slotObj, highlight = false) {
    const btn = slotEls.get(`${group}:${idx}`);
    if (!btn) return;
    btn.classList.toggle('drag-over', highlight);
    btn.innerHTML = '';
    if (slotObj) {
      decorateSlot(btn, slotObj, group === 'inv' ? 26 : 22);
    } else if (group === 'kiln') {
      btn.textContent = Number(idx) === 0 ? (settings.language === 'en' ? 'Input' : '原料') : (settings.language === 'en' ? 'Fuel' : '燃料');
    } else if (group === 'equip') {
      const sp = document.createElement('span');
      sp.className = 'equip-empty';
      sp.textContent = btn.dataset.emptyLabel || String(idx);
      btn.append(sp);
    }
    if (group === 'craft' && craftOutBtnRef) {
      const sub = [];
      for (let k = 0; k < craftGridSizeRef * craftGridSizeRef; k++) {
        const key = `craft:${k}`;
        if (activeDrag?.previewMap?.has(key)) sub.push(activeDrag.previewMap.get(key));
        else sub.push(state.craftGrid[k] || null);
      }
      const m = matchGrid(sub, craftGridSizeRef, craftGridSizeRef === 3);
      craftOutBtnRef.innerHTML = '';
      if (m) decorateSlot(craftOutBtnRef, { id: m.out[0], count: m.out[1] }, 26);
      else craftOutBtnRef.textContent = '→';
    }
  }

  function shiftTransferSlot(group, idx) {
    if (group === 'inv') return shiftTransferFromInv(Number(idx));
    const src = getSlotRef(group, idx);
    if (!src) return false;
    const rem = addItem(state.inventory, src.id, src.count || 1, src);
    if (rem === (src.count || 1)) {
      show(tr('invFull'));
      return false;
    }
    setSlotRef(group, idx, rem > 0 ? { ...src, count: rem } : null);
    return true;
  }

  function craftFromGridOutput(shiftKey) {
    const gSize = craftGridSizeRef;
    const slice = [];
    for (let i = 0; i < gSize * gSize; i++) slice.push(state.craftGrid[i] || null);
    const matched = matchGrid(slice, gSize, gSize === 3);
    if (!matched) return false;

    if (shiftKey) {
      let made = 0;
      for (let k = 0; k < 64; k++) {
        const curSlice = [];
        for (let i = 0; i < gSize * gSize; i++) curSlice.push(state.craftGrid[i] || null);
        const curMatch = matchGrid(curSlice, gSize, gSize === 3);
        if (!curMatch || curMatch.id !== matched.id) break;
        const sim = state.inventory.map(s => (s ? { ...s } : null));
        if (addItem(sim, curMatch.out[0], curMatch.out[1]) !== 0) {
          if (made === 0) show(tr('invFull'));
          break;
        }
        addItem(state.inventory, curMatch.out[0], curMatch.out[1]);
        for (let i = 0; i < gSize * gSize; i++) {
          const cSlot = state.craftGrid[i];
          if (!cSlot) continue;
          cSlot.count--;
          if (cSlot.count <= 0) state.craftGrid[i] = null;
        }
        made++;
      }
      return made > 0;
    }

    const outItem = { id: matched.out[0], count: matched.out[1] };
    const maxS = entryMaxStack(outItem.id);
    if (state.heldCursor) {
      if (!canStackMerge(state.heldCursor, outItem) || state.heldCursor.count + outItem.count > maxS) return false;
      state.heldCursor.count += outItem.count;
    } else {
      state.heldCursor = outItem;
    }
    for (let i = 0; i < gSize * gSize; i++) {
      const cSlot = state.craftGrid[i];
      if (!cSlot) continue;
      cSlot.count--;
      if (cSlot.count <= 0) state.craftGrid[i] = null;
    }
    return true;
  }

  function applySplitPreviewInPlace() {
    if (!activeDrag || activeDrag.mode !== 'split') return;
    const targetCopies = activeDrag.visited.map(v => cloneSlotObj(activeDrag.origSlots.get(v.key)));
    const res = applyDragDistribute(cloneSlotObj(activeDrag.origHeld), targetCopies, 'split');
    activeDrag.previewMap.clear();
    for (let i = 0; i < activeDrag.visited.length; i++) {
      const v = activeDrag.visited[i];
      activeDrag.previewMap.set(v.key, res.slots[i]);
      updateSlotDomInPlace(v.group, v.idx, res.slots[i], true);
    }
    state.heldCursor = res.remainder > 0 ? cloneSlotObj({ ...activeDrag.origHeld, count: res.remainder }) : null;
    renderCursorItem();
  }

  function finishActiveDrag(commit = true) {
    if (!activeDrag) return;
    const drag = activeDrag;
    activeDrag = null;
    if (!commit) {
      if (drag.mode === 'split') {
        state.heldCursor = drag.origHeld;
      }
      renderCursorItem();
      return;
    }
    if (drag.mode === 'split') {
      if (drag.visited.length === 1) {
        const { group, idx } = drag.visited[0];
        state.heldCursor = drag.origHeld;
        const dst = getSlotRef(group, idx);
        if (canAcceptSlot(group, idx, state.heldCursor)) {
          if (!dst) {
            setSlotRef(group, idx, state.heldCursor);
            state.heldCursor = null;
          } else if (canStackMerge(state.heldCursor, dst)) {
            const maxS = entryMaxStack(dst.id);
            const mv = Math.min(state.heldCursor.count, maxS - dst.count);
            if (mv > 0) {
              dst.count += mv;
              state.heldCursor.count -= mv;
              if (state.heldCursor.count <= 0) state.heldCursor = null;
            }
          } else {
            setSlotRef(group, idx, state.heldCursor);
            state.heldCursor = dst;
          }
        }
      } else {
        const targetCopies = drag.visited.map(v => cloneSlotObj(drag.origSlots.get(v.key)));
        const res = applyDragDistribute(cloneSlotObj(drag.origHeld), targetCopies, 'split');
        for (let i = 0; i < drag.visited.length; i++) {
          const v = drag.visited[i];
          setSlotRef(v.group, v.idx, res.slots[i]);
        }
        state.heldCursor = res.remainder > 0 ? cloneSlotObj({ ...drag.origHeld, count: res.remainder }) : null;
      }
    } else if (drag.mode === 'single') {
      if (state.heldCursor && state.heldCursor.count <= 0) state.heldCursor = null;
    }
    renderCursorItem();
    renderHotbar();
    renderInvModal();
  }

  function gatherMatchingToCursor() {
    const cur = state.heldCursor;
    if (!cur) return false;
    const maxS = entryMaxStack(cur.id);
    if (cur.count >= maxS) return false;
    let moved = false;
    for (let i = 0; i < state.inventory.length && cur.count < maxS; i++) {
      const s = state.inventory[i];
      if (!canStackMerge(cur, s)) continue;
      const take = Math.min(s.count, maxS - cur.count);
      cur.count += take;
      s.count -= take;
      if (s.count <= 0) state.inventory[i] = null;
      moved = true;
    }
    return moved;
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
      const progWrap = document.createElement('div');
      progWrap.className = 'kiln-prog';
      const progFill = document.createElement('div');
      const rule = kiln.input ? SMELT_MAP[kiln.input.id] : null;
      const pct = rule ? Math.max(0, Math.min(100, Math.round((kiln.progress / rule.time) * 100))) : 0;
      progFill.style.width = `${pct}%`;
      progWrap.append(progFill);
      box.append(h, progWrap);
      const row = document.createElement('div');
      row.className = 'equip-row';
      const mkBtn = (label, slot, group = null, idx = null) => {
        const b = document.createElement('button');
        b.className = 'inv-slot';
        b.style.width = '54px';
        b.title = label;
        b.dataset.sig = slot ? `${slot.id}:${slot.count}` : 'empty';
        if (group !== null) {
          b.dataset.slotGroup = group;
          b.dataset.slotIdx = String(idx);
          slotEls.set(`${group}:${idx}`, b);
        }
        if (slot) decorateSlot(b, slot, 24);
        else b.textContent = label;
        return b;
      };
      const inLbl = settings.language === 'en' ? 'Input' : '原料';
      const fuelLbl = settings.language === 'en' ? 'Fuel' : '燃料';
      const outLbl = settings.language === 'en' ? 'Output' : '產出';
      const inBtn = mkBtn(inLbl, kiln.input, 'kiln', 0);
      const fuelBtn = mkBtn(fuelLbl, kiln.fuel, 'kiln', 1);
      const outBtnK = mkBtn(outLbl, kiln.output, 'kilnOut', 0);
      outBtnK.dataset.slotGroup = 'kilnOut';
      outBtnK.dataset.slotIdx = '0';
      row.append(inBtn, fuelBtn, outBtnK);
      box.append(row);
      kilnRefs = { box, head: h, barFill: progFill, inBtn, fuelBtn, outBtn: outBtnK };
    } else if (st.kind === 'altar') {
      const h = document.createElement('div');
      h.className = 'inv-sep';
      h.textContent = tr('altarTitle');
      const targetRow = document.createElement('div');
      targetRow.className = 'equip-row';
      const aBtn = document.createElement('button');
      aBtn.className = 'inv-slot';
      aBtn.style.width = '54px';
      aBtn.dataset.slotGroup = 'altar';
      aBtn.dataset.slotIdx = '0';
      slotEls.set('altar:0', aBtn);
      if (state.altarItem) decorateSlot(aBtn, state.altarItem, 26);
      else {
        const sp = document.createElement('span');
        sp.className = 'equip-empty';
        sp.textContent = settings.language === 'en' ? 'Gear' : '裝備';
        aBtn.append(sp);
      }
      targetRow.append(aBtn);
      box.append(h, targetRow);
      const list = document.createElement('div');
      list.className = 'craft-list';
      for (const af of Object.values(AFFIXES)) {
        const b = document.createElement('button');
        b.className = 'craft-btn';
        const nm = settings.language === 'en' ? af.enName : af.name;
        b.textContent = `${nm} (${af.cost.map(([id, q]) => `${bName(id)}×${q}`).join('+')})`;
        b.disabled = !state.altarItem;
        b.onclick = () => {
          if (!state.altarItem) return;
          const tmp = [state.altarItem, ...state.inventory];
          const res = infuseToolWithAffix(tmp, 0, af.id);
          if (res.ok) {
            state.altarItem = tmp[0];
            for (let i = 0; i < state.inventory.length; i++) state.inventory[i] = tmp[i + 1];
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
        clueBtn.textContent = settings.language === 'en' ? `${tr('wpAddBtn')} (Scan Structure)` : `${tr('wpAddBtn')} (星象推算)`;
        clueBtn.onclick = () => {
          const clue = computeAstrolabeClue(state.player.pos, state.world.seed, settings.language);
          state.waypoints = addWaypoint(state.waypoints, {
            name: clue.name,
            x: clue.x,
            y: clue.y,
            z: clue.z,
            color: WAYPOINT_COLORS[2] || '#8ad8ff',
            dim: state.world.activeDim,
          });
          callbacks.resetMinimap();
          show(tr('astrolabePinned', { name: clue.name, x: clue.x, z: clue.z }));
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
        btn.dataset.slotGroup = 'chest';
        btn.dataset.slotIdx = String(i);
        slotEls.set(`chest:${i}`, btn);
        if (s) decorateSlot(btn, s, 22);
        grid.append(btn);
      }
      box.append(grid);
    } else if (st.kind === 'saddlebag') {
      const bag = activeStationSaddlebag();
      if (bag) {
        const head = document.createElement('div');
        head.className = 'inv-head';
        const h = document.createElement('div');
        h.className = 'inv-sep';
        h.textContent = tr('saddlebagTitle');
        const sortBtn = document.createElement('button');
        sortBtn.className = 'mini';
        sortBtn.textContent = tr('chestSortBtn');
        sortBtn.onclick = () => {
          sortChestSlots(bag);
          renderInvModal();
        };
        head.append(h, sortBtn);
        box.append(head);
        const grid = document.createElement('div');
        grid.className = 'saddlebag-grid';
        for (let i = 0; i < bag.length; i++) {
          const s = bag[i];
          const btn = document.createElement('button');
          btn.className = 'inv-slot';
          btn.dataset.slotGroup = 'saddlebag';
          btn.dataset.slotIdx = String(i);
          slotEls.set(`saddlebag:${i}`, btn);
          if (s) decorateSlot(btn, s, 22);
          grid.append(btn);
        }
        box.append(grid);
      }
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

  function refreshKilnUI() {
    if (state.modalMode !== 'inventory' || state.activeStation?.kind !== 'kiln' || !kilnRefs || !kilnRefs.box.isConnected) return;
    const st = state.activeStation;
    const kiln = ensureKilnEntity(state.world.blockEntities, state.world.activeDim, st.x, st.y, st.z);
    kilnRefs.head.textContent = `${tr('kilnTitle')} · 🔥 ${Math.round(kiln.burnLeft)}s`;
    const rule = kiln.input ? SMELT_MAP[kiln.input.id] : null;
    const pct = rule ? Math.max(0, Math.min(100, Math.round((kiln.progress / rule.time) * 100))) : 0;
    kilnRefs.barFill.style.width = `${pct}%`;
    const syncSlot = (btn, lbl, slot) => {
      const sig = slot ? `${slot.id}:${slot.count}` : 'empty';
      if (btn.dataset.sig === sig) return;
      btn.dataset.sig = sig;
      btn.innerHTML = '';
      if (slot) decorateSlot(btn, slot, 24);
      else btn.textContent = lbl;
    };
    syncSlot(kilnRefs.inBtn, settings.language === 'en' ? 'Input' : '原料', kiln.input);
    syncSlot(kilnRefs.fuelBtn, settings.language === 'en' ? 'Fuel' : '燃料', kiln.fuel);
    syncSlot(kilnRefs.outBtn, settings.language === 'en' ? 'Output' : '產出', kiln.output);
  }

  function returnCraftGridToInv() {
    for (let i = 0; i < state.craftGrid.length; i++) {
      const s = state.craftGrid[i];
      if (!s) continue;
      const rem = addItem(state.inventory, s.id, s.count || 1, s);
      if (rem > 0) callbacks.onOverflowDrop?.({ ...s, count: rem });
      state.craftGrid[i] = null;
    }
  }

  function shiftTransferFromInv(i) {
    const src = state.inventory[i];
    if (!src) return false;
    const st = state.activeStation;
    const dim = state.world.activeDim;
    if (st?.kind === 'chest') {
      const chest = ensureChestEntity(state.world.blockEntities, dim, st.x, st.y, st.z);
      if (quickTransferSlot(state.inventory, i, chest.slots)) {
        state.world.blockEntities.set(dim, st.x, st.y, st.z, chest);
        return true;
      }
      show(tr('invFull'));
      return false;
    }
    if (st?.kind === 'saddlebag') {
      const bag = activeStationSaddlebag();
      if (bag && quickTransferSlot(state.inventory, i, bag)) return true;
      show(tr('invFull'));
      return false;
    }
    if (st?.kind === 'kiln') {
      const kiln = ensureKilnEntity(state.world.blockEntities, dim, st.x, st.y, st.z);
      const mergeInto = (k) => {
        const cur = kiln[k];
        if (!cur) {
          kiln[k] = { ...src };
          state.inventory[i] = null;
          return true;
        }
        if (cur.id === src.id && cur.count < MAX_STACK && !(src.affixes?.length)) {
          const mv = Math.min(src.count, MAX_STACK - cur.count);
          cur.count += mv;
          src.count -= mv;
          if (src.count <= 0) state.inventory[i] = null;
          return mv > 0;
        }
        return false;
      };
      if (SMELT_MAP[src.id] && mergeInto('input')) {
        state.world.blockEntities.set(dim, st.x, st.y, st.z, kiln);
        return true;
      }
      if (FUEL_BURN[src.id] && mergeInto('fuel')) {
        state.world.blockEntities.set(dim, st.x, st.y, st.z, kiln);
        return true;
      }
    }
    const targetStart = i < 9 ? 9 : 0;
    const targetEnd = i < 9 ? state.inventory.length : 9;
    let moved = false;
    for (let j = targetStart; j < targetEnd && state.inventory[i]; j++) {
      const dst = state.inventory[j];
      if (dst && dst.id === src.id && !(src.affixes?.length) && !(dst.affixes?.length) && dst.count < MAX_STACK) {
        const mv = Math.min(src.count, MAX_STACK - dst.count);
        dst.count += mv;
        src.count -= mv;
        if (src.count <= 0) state.inventory[i] = null;
        moved = true;
      }
    }
    for (let j = targetStart; j < targetEnd && state.inventory[i]; j++) {
      if (!state.inventory[j]) {
        state.inventory[j] = state.inventory[i];
        state.inventory[i] = null;
        moved = true;
        break;
      }
    }
    return moved;
  }

  function splitInvSlot(i) {
    if (state.invSwapIdx >= 0 && state.invSwapIdx !== i && state.inventory[state.invSwapIdx]) {
      const src = state.inventory[state.invSwapIdx];
      const dst = state.inventory[i];
      if (!dst) {
        const one = { ...src, count: 1 };
        if (Array.isArray(src.affixes)) one.affixes = [...src.affixes];
        state.inventory[i] = one;
        src.count--;
        if (src.count <= 0) {
          state.inventory[state.invSwapIdx] = null;
          state.invSwapIdx = -1;
        }
        return true;
      }
      if (dst.id === src.id && !(src.affixes?.length) && !(dst.affixes?.length) && dst.count < MAX_STACK) {
        dst.count++;
        src.count--;
        if (src.count <= 0) {
          state.inventory[state.invSwapIdx] = null;
          state.invSwapIdx = -1;
        }
        return true;
      }
      return false;
    }
    const s = state.inventory[i];
    if (!s || s.count <= 1) return false;
    const emptyIdx = state.inventory.findIndex((x, idx) => !x && idx !== i);
    if (emptyIdx < 0) {
      show(tr('invFull'));
      return false;
    }
    const take = Math.floor(s.count / 2);
    s.count -= take;
    state.inventory[emptyIdx] = { ...s, count: take };
    state.invSwapIdx = emptyIdx;
    return true;
  }

  function renderInvModal() {
    const body = $('invBody');
    const prevFocus = document.activeElement;
    const focusRole = prevFocus?.dataset?.role || '';
    const selStart = typeof prevFocus?.selectionStart === 'number' ? prevFocus.selectionStart : null;
    const selEnd = typeof prevFocus?.selectionEnd === 'number' ? prevFocus.selectionEnd : null;
    const prevList = body.querySelector('[data-role="recipe-list"]');
    const savedScroll = prevList ? prevList.scrollTop : (state._recipeScrollTop || 0);
    kilnRefs = null;
    slotEls.clear();
    craftOutBtnRef = null;

    body.innerHTML = '';

    if (state.activeStation && (state.activeStation.kind === 'sign' || state.activeStation.kind === 'portal')) {
      renderStationSection(body, state.activeStation);
      return;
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
      sInp.dataset.role = 'picker-search';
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
      if (focusRole === 'picker-search') {
        sInp.focus({ preventScroll: true });
        if (selStart !== null) sInp.setSelectionRange(selStart, selEnd);
      }
      return;
    }

    $('invTitle').textContent = state.activeStation?.kind === 'artisan'
      ? bName(B.ArtisanBench)
      : (state.activeStation?.kind === 'saddlebag' ? tr('saddlebagTitle') : tr('invTitle'));

    const workspace = document.createElement('div');
    workspace.className = 'inv-workspace';
    const leftCol = document.createElement('div');
    leftCol.className = 'inv-col-left';
    const rightCol = document.createElement('div');
    rightCol.className = 'inv-col-right';
    workspace.append(leftCol, rightCol);
    body.append(workspace);

    if (state.activeStation) {
      renderStationSection(leftCol, state.activeStation);
    }

    // 1. 自由合成格（隨身 2×2 / 手藝台 3×3）與結果預覽 + 清空合成格
    const gSize = state.activeStation?.kind === 'artisan' ? 3 : 2;
    craftGridSizeRef = gSize;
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
        cellBtn.dataset.slotGroup = 'craft';
        cellBtn.dataset.slotIdx = String(gIdx);
        slotEls.set(`craft:${gIdx}`, cellBtn);
        if (slot) decorateSlot(cellBtn, slot, 22);
        cGrid.append(cellBtn);
      }
    }

    const matched = matchGrid(subGrid, gSize, gSize === 3);
    const outBtn = document.createElement('button');
    outBtn.className = 'inv-slot pick';
    outBtn.style.width = '50px';
    outBtn.dataset.slotGroup = 'craftOut';
    outBtn.dataset.slotIdx = '0';
    craftOutBtnRef = outBtn;
    if (matched) decorateSlot(outBtn, { id: matched.out[0], count: matched.out[1] }, 26);
    else outBtn.textContent = '→';
    const clearBtn = document.createElement('button');
    clearBtn.className = 'mini';
    clearBtn.textContent = tr('clearGridBtn');
    clearBtn.disabled = !state.craftGrid.some(Boolean);
    clearBtn.onclick = () => {
      returnCraftGridToInv();
      renderHotbar();
      renderInvModal();
    };
    bench.append(cGrid, outBtn, clearBtn);
    leftCol.append(bench);

    // 2. 背包 36 格（支援點擊交換、拖曳平分／單放、Shift+Click 快速轉移、右鍵半組拆分）
    const tip = document.createElement('div');
    tip.className = 'inv-sep';
    tip.textContent = state.heldCursor ? tr('invSwapTip') : tr('invTip');
    leftCol.append(tip);

    const grid = document.createElement('div');
    grid.className = 'inv-grid';
    for (let i = 0; i < state.inventory.length; i++) {
      const s = state.inventory[i];
      const btn = document.createElement('button');
      btn.className = 'inv-slot';
      if (i < 9) btn.classList.add('hot');
      btn.dataset.slotGroup = 'inv';
      btn.dataset.slotIdx = String(i);
      slotEls.set(`inv:${i}`, btn);
      btn.setAttribute('aria-label', s ? `${bName(s.id)} × ${s.count}` : tr('emptySlot'));
      if (s) decorateSlot(btn, s, 26);
      grid.append(btn);
    }
    leftCol.append(grid);

    // 3. 護甲與飾品槽位
    const eqHead = document.createElement('div');
    eqHead.className = 'inv-sep';
    eqHead.textContent = tr('equipHead');
    leftCol.append(eqHead);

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
      b.dataset.slotGroup = 'equip';
      b.dataset.slotIdx = keyName;
      b.dataset.emptyLabel = EQUIP_NAMES[keyName];
      slotEls.set(`equip:${keyName}`, b);
      b.setAttribute('aria-label', slot ? bName(slot.id) : EQUIP_NAMES[keyName]);
      if (slot) decorateSlot(b, slot, 26);
      else {
        const sp = document.createElement('span');
        sp.className = 'equip-empty';
        sp.textContent = EQUIP_NAMES[keyName];
        b.append(sp);
      }
      eqRow.append(b);
    }
    leftCol.append(eqRow);
    renderCursorItem();

    // 4. 右欄：完整可捲動藍圖配方書（7 頁籤 + 工作站標籤 + 搜尋 + 投入窯爐 / ×1 / ×5 / Max）
    const rHead = document.createElement('div');
    rHead.className = 'inv-sep';
    rHead.textContent = tr('craftHead');
    rightCol.append(rHead);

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
        state._recipeScrollTop = 0;
        populateRecipes();
      };
      rTabBtns.push([cat, tb]);
      tabs.append(tb);
    }
    rightCol.append(tabs);

    const toolsRow = document.createElement('div');
    toolsRow.className = 'craft-tools';
    const sInp = document.createElement('input');
    sInp.className = 'field';
    sInp.dataset.role = 'recipe-search';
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
    rightCol.append(toolsRow);

    const cList = document.createElement('div');
    cList.className = 'craft-list';
    cList.dataset.role = 'recipe-list';
    cList.addEventListener('scroll', () => { state._recipeScrollTop = cList.scrollTop; });

    const stKind = state.activeStation?.kind || null;
    const stationLabelFor = (req) => (
      req === 'artisan' ? tr('stationArtisan')
        : req === 'kiln' ? tr('stationKiln')
        : req === 'cauldron' ? tr('stationCauldron')
        : tr('stationHand')
    );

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

      for (const r of filtered) {
        const row = document.createElement('div');
        row.className = 'craft-item';
        const left = document.createElement('div');
        left.className = 'craft-row-main';
        left.append(makeIcon(r.out[0], 24));
        const textWrap = document.createElement('div');
        textWrap.style.minWidth = '0';
        const title = document.createElement('div');
        title.textContent = `${bName(r.out[0])} ×${r.out[1]}`;
        const stationOk = canCraftAtStation(r, stKind);
        const badge = document.createElement('span');
        badge.className = 'station-badge' + ((r.station !== 'pocket' && !stationOk) ? ' req' : '');
        badge.textContent = stationLabelFor(r.station);
        title.append(badge);
        const costLine = document.createElement('div');
        costLine.className = 'craft-cost';
        costLine.textContent = r.cost.map(([id, q]) => `${bName(id)} ${countRecipeIngredient(state.inventory, id, r)}/${q}`).join(' + ');
        textWrap.append(title, costLine);
        left.append(textWrap);
        bindTooltip(left, r.out[0], null);

        const acts = document.createElement('div');
        acts.className = 'craft-item-acts';
        const can = canCraftRecipe(state.inventory, r);

        if (r.station === 'kiln') {
          if (stKind === 'kiln') {
            const loadBtn = document.createElement('button');
            loadBtn.textContent = tr('loadKilnBtn');
            const [wantId] = r.cost[0];
            const kEnt = ensureKilnEntity(state.world.blockEntities, state.world.activeDim, state.activeStation.x, state.activeStation.y, state.activeStation.z);
            const grp = ingredientGroup(wantId, r) || [wantId];
            const availId = grp.find(gid => countItem(state.inventory, gid) > 0 && (!kEnt.input || (kEnt.input.id === gid && kEnt.input.count < MAX_STACK)));
            loadBtn.disabled = !availId;
            loadBtn.onclick = () => {
              const curK = ensureKilnEntity(state.world.blockEntities, state.world.activeDim, state.activeStation.x, state.activeStation.y, state.activeStation.z);
              for (const gid of grp) {
                if (curK.input && curK.input.id !== gid) continue;
                for (let idx = 0; idx < state.inventory.length; idx++) {
                  const slot = state.inventory[idx];
                  if (!slot || slot.id !== gid) continue;
                  const space = curK.input ? (MAX_STACK - curK.input.count) : MAX_STACK;
                  if (space <= 0) break;
                  const mv = Math.min(slot.count, space);
                  if (!curK.input) curK.input = { id: gid, count: mv };
                  else curK.input.count += mv;
                  slot.count -= mv;
                  if (slot.count <= 0) state.inventory[idx] = null;
                }
                if (curK.input?.id === gid) break;
              }
              state.world.blockEntities.set(state.world.activeDim, state.activeStation.x, state.activeStation.y, state.activeStation.z, curK);
              renderHotbar();
              renderInvModal();
              show(tr('kilnLoaded'));
            };
            acts.append(loadBtn);
          }
        } else {
          if (r.station === 'pocket' || (r.station === 'artisan' && gSize === 3)) {
            const fillBtn = document.createElement('button');
            fillBtn.textContent = tr('fillGridBtn');
            fillBtn.disabled = !can;
            fillBtn.onclick = () => {
              returnCraftGridToInv();
              const filled = autoFillGrid(state.inventory, r, gSize);
              if (filled.some(Boolean)) {
                for (let i = 0; i < gSize * gSize; i++) {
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
              }
              renderHotbar();
              renderInvModal();
            };
            acts.append(fillBtn);
          }
          for (const [lbl, cnt] of [['×1', 1], ['×5', 5], ['Max', 64]]) {
            const cb = document.createElement('button');
            cb.textContent = lbl;
            cb.disabled = !(can && stationOk);
            if (can && !stationOk) cb.title = tr('needStation', { station: stationLabelFor(r.station) });
            cb.onclick = () => {
              if (craftBatch(state.inventory, r, cnt) > 0) {
                renderHotbar();
                renderInvModal();
              }
            };
            acts.append(cb);
          }
        }
        row.append(left, acts);
        cList.append(row);
      }
    };

    sInp.oninput = () => { state.recipeQuery = sInp.value; state._recipeScrollTop = 0; populateRecipes(); };
    fChk.onchange = () => { state.recipeCraftableOnly = fChk.checked; state._recipeScrollTop = 0; populateRecipes(); };
    rightCol.append(cList);
    populateRecipes();
    cList.scrollTop = savedScroll;
    if (focusRole === 'recipe-search') {
      sInp.focus({ preventScroll: true });
      if (selStart !== null) sInp.setSelectionRange(selStart, selEnd);
    }
  }

  function openInventory(station = null) {
    if (!state.playing || state.dead || state.mode === 'spectator') return;
    state.activeStation = station;
    state.modalMode = 'inventory';
    state.playing = false;
    state.keys.clear();
    state.mouseHeld = false;
    resetMining();
    state.invSwapIdx = -1;
    state.heldCursor = null;
    activeDrag = null;
    renderInvModal();
    if (document.pointerLockElement === callbacks.canvas) document.exitPointerLock();
    callbacks.openDialog($('invDialog'));
    renderCursorItem();
  }

  function closeInventory(resume = true) {
    tooltip.hide();
    finishActiveDrag(false);
    if (state.heldCursor) {
      const rem = addItem(state.inventory, state.heldCursor.id, state.heldCursor.count || 1, state.heldCursor);
      if (rem > 0) callbacks.onOverflowDrop?.({ ...state.heldCursor, count: rem });
      state.heldCursor = null;
    }
    if (state.altarItem) {
      const rem = addItem(state.inventory, state.altarItem.id, state.altarItem.count || 1, state.altarItem);
      if (rem > 0) callbacks.onOverflowDrop?.({ ...state.altarItem, count: rem });
      state.altarItem = null;
    }
    renderCursorItem();
    // 關閉時把未製作的合成格物品還回背包，滿格則掉落於玩家腳邊
    returnCraftGridToInv();
    kilnRefs = null;
    slotEls.clear();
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
  $('invDialog').addEventListener('contextmenu', (e) => {
    e.preventDefault();
  });

  $('invDialog').addEventListener('pointerdown', (e) => {
    if (state.modalMode !== 'inventory') return;
    lastPtrX = e.clientX;
    lastPtrY = e.clientY;
    const btn = e.target.closest('[data-slot-group][data-slot-idx]');
    if (!btn) {
      if (state.heldCursor && !e.target.closest('#invBody, .inv-head')) {
        e.preventDefault();
        if (e.button === 0) {
          callbacks.onOverflowDrop?.(state.heldCursor);
          state.heldCursor = null;
        } else if (e.button === 2) {
          callbacks.onOverflowDrop?.({ ...cloneSlotObj(state.heldCursor), count: 1 });
          state.heldCursor.count -= 1;
          if (state.heldCursor.count <= 0) state.heldCursor = null;
        }
        renderCursorItem();
        renderHotbar();
      }
      return;
    }
    if (e.button !== 0 && e.button !== 2) return;
    e.preventDefault();
    tooltip.hide();

    const group = btn.dataset.slotGroup;
    const rawIdx = btn.dataset.slotIdx;
    const idx = group === 'equip' ? rawIdx : Number(rawIdx);
    const key = `${group}:${idx}`;

    if (group === 'craftOut') {
      if (e.button === 0 && craftFromGridOutput(e.shiftKey)) {
        renderCursorItem(e.clientX, e.clientY);
        renderHotbar();
        renderInvModal();
      }
      return;
    }

    if (group === 'kilnOut') {
      const k = activeStationKiln();
      if (!k?.output) return;
      if (e.shiftKey) {
        const rem = addItem(state.inventory, k.output.id, k.output.count, k.output);
        if (rem === k.output.count) { show(tr('invFull')); return; }
        k.output = rem > 0 ? { ...k.output, count: rem } : null;
      } else if (!state.heldCursor) {
        state.heldCursor = k.output;
        k.output = null;
      } else if (canStackMerge(state.heldCursor, k.output)) {
        const maxS = entryMaxStack(k.output.id);
        const mv = Math.min(k.output.count, maxS - state.heldCursor.count);
        if (mv > 0) {
          state.heldCursor.count += mv;
          k.output.count -= mv;
          if (k.output.count <= 0) k.output = null;
        }
      }
      state.world.blockEntities.set(state.world.activeDim, state.activeStation.x, state.activeStation.y, state.activeStation.z, k);
      renderCursorItem(e.clientX, e.clientY);
      renderHotbar();
      renderInvModal();
      return;
    }

    if (e.button === 0 && e.shiftKey) {
      if (shiftTransferSlot(group, idx)) {
        renderHotbar();
        renderInvModal();
      }
      return;
    }

    const nowMs = performance.now();
    if (e.button === 0 && state.heldCursor && lastPickKey === key && nowMs - lastPickTime < 320) {
      lastPickTime = 0;
      gatherMatchingToCursor();
      renderCursorItem(e.clientX, e.clientY);
      renderHotbar();
      renderInvModal();
      return;
    }

    if (!state.heldCursor) {
      const slot = getSlotRef(group, idx);
      if (!slot) return;
      if (e.button === 0) {
        state.heldCursor = cloneSlotObj(slot);
        setSlotRef(group, idx, null);
        lastPickTime = nowMs;
        lastPickKey = key;
      } else if (e.button === 2) {
        const take = Math.ceil(slot.count / 2);
        const left = slot.count - take;
        state.heldCursor = cloneSlotObj({ ...slot, count: take });
        setSlotRef(group, idx, left > 0 ? cloneSlotObj({ ...slot, count: left }) : null);
      }
      renderCursorItem(e.clientX, e.clientY);
      renderHotbar();
      renderInvModal();
      return;
    }

    if (group === 'equip' || group === 'altar') {
      if (e.button === 0 && canAcceptSlot(group, idx, state.heldCursor)) {
        const prev = getSlotRef(group, idx);
        setSlotRef(group, idx, state.heldCursor);
        state.heldCursor = prev;
        renderCursorItem(e.clientX, e.clientY);
        renderHotbar();
        renderInvModal();
      }
      return;
    }

    if (e.button === 0) {
      activeDrag = {
        mode: 'split',
        button: 0,
        visited: [{ group, idx, key }],
        visitedSet: new Set([key]),
        origHeld: cloneSlotObj(state.heldCursor),
        origSlots: new Map([[key, cloneSlotObj(getSlotRef(group, idx))]]),
        previewMap: new Map(),
      };
    } else if (e.button === 2) {
      activeDrag = {
        mode: 'single',
        button: 2,
        visited: [],
        visitedSet: new Set(),
      };
      if (canAcceptSlot(group, idx, state.heldCursor)) {
        const cur = getSlotRef(group, idx);
        const maxS = entryMaxStack(state.heldCursor.id);
        if (!cur || (canStackMerge(state.heldCursor, cur) && cur.count < maxS)) {
          if (!cur) setSlotRef(group, idx, cloneSlotObj({ ...state.heldCursor, count: 1 }));
          else { cur.count += 1; setSlotRef(group, idx, cur); }
          state.heldCursor.count -= 1;
          if (state.heldCursor.count <= 0) state.heldCursor = null;
          activeDrag.visitedSet.add(key);
          updateSlotDomInPlace(group, idx, getSlotRef(group, idx), true);
          renderCursorItem(e.clientX, e.clientY);
        }
      }
    }
  });

  addEventListener('pointermove', (e) => {
    if (state.modalMode !== 'inventory') return;
    lastPtrX = e.clientX;
    lastPtrY = e.clientY;
    if (state.heldCursor) renderCursorItem(e.clientX, e.clientY);
    if (!activeDrag) return;
    const hit = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('[data-slot-group][data-slot-idx]');
    if (!hit) return;
    const group = hit.dataset.slotGroup;
    if (group !== 'inv' && group !== 'craft' && group !== 'chest' && group !== 'saddlebag' && group !== 'kiln') return;
    const idx = Number(hit.dataset.slotIdx);
    const key = `${group}:${idx}`;
    if (activeDrag.visitedSet.has(key)) return;

    if (activeDrag.mode === 'split') {
      if (!canAcceptSlot(group, idx, activeDrag.origHeld)) return;
      const cur = getSlotRef(group, idx);
      const maxS = entryMaxStack(activeDrag.origHeld.id);
      if (cur && (!canStackMerge(activeDrag.origHeld, cur) || cur.count >= maxS)) return;
      activeDrag.visitedSet.add(key);
      activeDrag.visited.push({ group, idx, key });
      activeDrag.origSlots.set(key, cloneSlotObj(cur));
      applySplitPreviewInPlace();
    } else if (activeDrag.mode === 'single') {
      if (!state.heldCursor || state.heldCursor.count <= 0) return;
      if (!canAcceptSlot(group, idx, state.heldCursor)) return;
      const cur = getSlotRef(group, idx);
      const maxS = entryMaxStack(state.heldCursor.id);
      if (cur && (!canStackMerge(state.heldCursor, cur) || cur.count >= maxS)) return;
      if (!cur) setSlotRef(group, idx, cloneSlotObj({ ...state.heldCursor, count: 1 }));
      else { cur.count += 1; setSlotRef(group, idx, cur); }
      state.heldCursor.count -= 1;
      if (state.heldCursor.count <= 0) state.heldCursor = null;
      activeDrag.visitedSet.add(key);
      updateSlotDomInPlace(group, idx, getSlotRef(group, idx), true);
      renderCursorItem(e.clientX, e.clientY);
    }
  });

  addEventListener('pointerup', () => {
    if (activeDrag) finishActiveDrag(true);
  });
  addEventListener('pointercancel', () => {
    if (activeDrag) finishActiveDrag(false);
  });

  function renderCommandSuggestions() {
    const box = $('cmdSuggest');
    const inp = $('cmdInput');
    if (!box || !inp) return;
    const val = inp.value;
    if (!val.startsWith('/')) {
      box.hidden = true;
      box.innerHTML = '';
      return;
    }
    const list = getCommandSuggestions(val, {});
    box.innerHTML = '';
    if (!list.length) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    for (const s of list.slice(0, 10)) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'cmd-chip';
      b.textContent = s;
      b.onclick = () => {
        applyCommandSuggestion(s);
        inp.focus();
      };
      box.append(b);
    }
  }

  function applyCommandSuggestion(chosen) {
    const inp = $('cmdInput');
    if (!inp || !chosen) return;
    const val = inp.value;
    if (!/\s/.test(val)) {
      inp.value = `${chosen} `;
    } else {
      const endsWithSpace = /\s$/.test(val);
      if (endsWithSpace) {
        inp.value = `${val}${chosen} `;
      } else {
        const parts = val.split(/\s+/);
        parts[parts.length - 1] = chosen;
        inp.value = `${parts.join(' ')} `;
      }
    }
    renderCommandSuggestions();
  }

  function appendCmdLog(text, isOk = true) {
    const log = $('cmdLog');
    if (!log) return;
    const line = document.createElement('div');
    line.className = `cmd-entry ${isOk ? 'ok' : 'err'}`;
    line.textContent = text;
    log.append(line);
    while (log.children.length > 40) log.firstChild.remove();
    log.scrollTop = log.scrollHeight;
  }

  function openCommandPanel(prefill = '') {
    if (!state.playing || state.dead) return;
    const ov = $('cmdOverlay');
    const inp = $('cmdInput');
    if (!ov || !inp) return;
    state.modalMode = 'command';
    state.playing = false;
    state.keys.clear();
    state.mouseHeld = false;
    resetMining();
    if (document.pointerLockElement === callbacks.canvas) document.exitPointerLock();
    ov.hidden = false;
    inp.placeholder = tr('cmdPlaceholder');
    inp.value = prefill;
    cmdHistIdx = state.cmdHistory.length;
    cmdDraft = prefill;
    renderCommandSuggestions();
    inp.focus();
    inp.setSelectionRange(inp.value.length, inp.value.length);
  }

  function closeCommandPanel(resume = true) {
    const ov = $('cmdOverlay');
    if (ov) ov.hidden = true;
    state.modalMode = null;
    if (resume && state.started && !state.dead) callbacks.enterPlay(true);
  }

  const cmdInp = $('cmdInput');
  if (cmdInp) {
    cmdInp.addEventListener('input', () => {
      if (cmdHistIdx === state.cmdHistory.length) cmdDraft = cmdInp.value;
      renderCommandSuggestions();
    });
    cmdInp.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeCommandPanel(true);
      } else if (e.key === 'Tab') {
        e.preventDefault();
        const suggs = getCommandSuggestions(cmdInp.value, {});
        if (suggs.length > 0) applyCommandSuggestion(suggs[0]);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (!state.cmdHistory.length) return;
        if (cmdHistIdx === state.cmdHistory.length) cmdDraft = cmdInp.value;
        cmdHistIdx = Math.max(0, cmdHistIdx - 1);
        cmdInp.value = state.cmdHistory[cmdHistIdx];
        cmdInp.setSelectionRange(cmdInp.value.length, cmdInp.value.length);
        renderCommandSuggestions();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (cmdHistIdx < state.cmdHistory.length - 1) {
          cmdHistIdx++;
          cmdInp.value = state.cmdHistory[cmdHistIdx];
        } else {
          cmdHistIdx = state.cmdHistory.length;
          cmdInp.value = cmdDraft;
        }
        cmdInp.setSelectionRange(cmdInp.value.length, cmdInp.value.length);
        renderCommandSuggestions();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const raw = cmdInp.value.trim();
        if (!raw) {
          closeCommandPanel(true);
          return;
        }
        if (state.cmdHistory.at(-1) !== raw) {
          state.cmdHistory.push(raw);
          if (state.cmdHistory.length > 30) state.cmdHistory.shift();
        }
        const res = callbacks.executeCommand?.(raw);
        if (res) {
          appendCmdLog(`> ${raw}`, true);
          appendCmdLog(res.message, res.ok);
          show(res.message);
        }
        cmdInp.value = '';
        cmdDraft = '';
        cmdHistIdx = state.cmdHistory.length;
        renderCommandSuggestions();
      }
    });
  }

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
    $('stats').textContent = `${state.fps.toFixed(0)} FPS  ·  ${state.frameMs.toFixed(1)} ms\nXYZ  ${pos.x.toFixed(1)} / ${pos.y.toFixed(1)} / ${pos.z.toFixed(1)} · ${statPlace}\n${tr('statsChunks')}  ${state.world.chunks.size}/${state.targets.length}  ·  ${tr('statsDirty')} ${state.world.dirty.size}${wTag}\nDraw  ${state.metrics.calls}  ·  Tri ${state.metrics.triangles.toLocaleString()}\nMesh  ${(state.metrics.bytes / 1048576).toFixed(1)} MiB\nJob   ${state.lastJob.toFixed(1)} / peak ${state.maxJob.toFixed(1)} ms\n${rendererName}`;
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
    const ring = $('mineRing');
    ring.hidden = false;
    ring.classList.toggle('finishing', state.mineProgress > 0.85);
    $('mineArc').setAttribute('stroke-dashoffset', (RING_C * (1 - Math.min(1, state.mineProgress))).toFixed(2));
  }

  function updateBossBar(boss) {
    const bar = $('bossBar');
    if (!bar) return;
    if (!boss || boss.dead) {
      bar.hidden = true;
      return;
    }
    bar.hidden = false;
    $('bossName').textContent = tr(`boss_${boss.id}`);
    $('bossPhase').textContent = tr('bossPhase', { phase: boss.phase || 1, max: boss.maxPhases || 2 });
    const pct = Math.max(0, Math.min(100, (boss.hp / Math.max(1, boss.maxHp)) * 100));
    $('bossHpFill').style.width = `${pct.toFixed(1)}%`;
    const st = $('bossStatus');
    let cue = '';
    if (boss.overheated) cue = tr('bossOverheated');
    else if (boss.shielded && Array.isArray(boss.anchors)) {
      const left = boss.anchors.filter(a => a.alive).length;
      if (left > 0) cue = tr('bossShielded', { left });
    } else if (boss.stunTimer > 0) {
      cue = tr('bossStunned');
    }
    st.hidden = !cue;
    st.textContent = cue;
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
    refreshKilnUI,
    openInventory,
    closeInventory,
    renderWpModal,
    openWpDialog,
    closeWpDialog,
    updateStats,
    updateCompassAndTarget,
    updateMineRing,
    updateBossBar,
    openCommandPanel,
    closeCommandPanel,
  };
}
