// HUD、熱鍵列、背包、3×3 自由合成與配方書、五大工藝站視窗、生理條與地標管理（DOM 層）。
import { B } from './constants.js';
import { BLOCKS, blockOf, blockTile } from './blocks.js';
import { biomeAt, sampleColumn } from './worldgen.js';
import { DIMENSION_IDS, getDimension, dimensionBiomeAt } from './dimensions.js';
import { createIconFactory, createTooltipController } from './icons.js';
import { ITEM_LIST, AFFIXES, itemOf, entryMaxStack, isValidEntryId } from './items.js';
import { addItem, removeItem, MAX_STACK, canStackMerge, applyDragDistribute, normalizeSlot } from './inventory.js';
import { getCommandSuggestions } from './commands.js';
import { RECIPE_CATEGORIES, matchGrid, canCraftRecipe, craftBatch, autoFillGrid, filterRecipes, ingredientGroup, countRecipeIngredient, canCraftAtStation } from './crafting.js';
import { SMELT_MAP, FUEL_BURN, BREW_RECIPES, ensureKilnEntity, ensureChestEntity, infuseToolWithAffix, brewAlchemyRecipe, quickTransferSlot, sortChestSlots, getSignLines, setSignLines, computeAstrolabeClue } from './stations.js';
import { SETTLEMENT_CULTURES } from './structures.js';
import { COMPANION_STANCES, TRADES_BY_ROLE, executeTrade, repairGear } from './npc.js';
import { DIALOGUE_TREES, QUEST_DEFS, QUEST_MAP, QUEST_STATUS, MAX_ACTIVE_QUESTS } from './quests.js';
import { t, COMPASS, localizedBlockName, localizedBiomeName } from './i18n.js';
import { MAX_WAYPOINTS, WAYPOINT_COLORS, addWaypoint, removeWaypoint, waypointBearing } from './waypoints.js';
import { MAP_ZOOM_SPANS, CORNER_MAP_MODES } from './minimap.js';
import { ENCHANTMENTS, toRoman, xpForNextLevel, countNearbyBookshelves, generateEnchantOffers, applyEnchantOffer, combineEnchantedItems } from './enchanting.js';
import { findEquippedRelic } from './relics.js';
import { ACHIEVEMENT_DEFS, ACHIEVEMENT_CATEGORIES, SEASONAL_FESTIVALS } from './codex.js';
import { FISH_SPECIES, FISH_RARITIES } from './fishing.js';
import { countItem } from './inventory.js';
import { JEI_CATEGORIES, getEntryDoc, getEntryGuide, searchEncyclopediaEntries } from './encyclopedia.js';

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
  let questTab = 'active';
  let questCultureFilter = null;
  let activeNpc = null;
  let npcNodeId = 'greet';
  let npcView = 'talk';
  let trackerSig = '';
  let hoveredEntryId = 0;
  let hoveredEl = null;
  const slotTipData = new WeakMap();
  const slotTipBound = new WeakSet();
  const nameplateEls = new Map();
  let lastPlaceKey = '';
  let lastPlaceVal = '';
  let lastStatsStr = '';
  let lastAtkHidden = true;
  let lastAtkPct = -1;
  let lastBossBarSig = '';
  let lastXpBuffSig = '';
  let lastRelicSig = '';
  let lastFestSig = '';
  let lastEventSig = '';
  const icons = createIconFactory();
  const tooltip = createTooltipController();

  const tr = (k, vars) => t(settings.language, k, vars);
  const bName = (id) => localizedBlockName(id, settings.language);

  function setAtlasCanvas(c) {
    atlasCanvas = c;
    icons.clearCache();
  }

  function show(s) {
    const notice = $('notice');
    if (!notice) return;
    const openDlgs = document.querySelectorAll('dialog[open]');
    const host = openDlgs.length ? openDlgs[openDlgs.length - 1] : document.body;
    if (notice.parentElement !== host) host.appendChild(notice);
    notice.textContent = s;
    notice.classList.add('on');
    state.noticeUntil = performance.now() + 2400;
  }

  function tooltipOptsFor(entryId) {
    return {
      overrideDesc: entryId > 0 && entryId < 1000 ? getEntryDoc(entryId, settings.language) : '',
      jeiHint: tr('jeiTooltipHint'),
    };
  }

  function bindTooltip(el, entryId, slot = null) {
    if (!entryId) {
      slotTipData.delete(el);
      delete el.dataset.jeiId;
      if (hoveredEl === el) {
        hoveredEl = null;
        hoveredEntryId = 0;
      }
      return;
    }
    slotTipData.set(el, { entryId, slot });
    el.dataset.jeiId = String(entryId);
    if (slotTipBound.has(el)) return;
    slotTipBound.add(el);
    el.addEventListener('pointerenter', (e) => {
      const d = slotTipData.get(el);
      if (d) {
        hoveredEl = el;
        hoveredEntryId = d.entryId;
        tooltip.show(el, d.entryId, d.slot, settings.language, bName(d.entryId), e.clientX, e.clientY, tooltipOptsFor(d.entryId));
      }
    });
    el.addEventListener('pointermove', (e) => {
      if (slotTipData.has(el)) tooltip.move(el, e.clientX, e.clientY);
    });
    el.addEventListener('pointerleave', () => {
      if (hoveredEl === el) {
        hoveredEl = null;
        hoveredEntryId = 0;
      }
      tooltip.hide();
    });
    el.addEventListener('focus', () => {
      const d = slotTipData.get(el);
      if (d) {
        hoveredEl = el;
        hoveredEntryId = d.entryId;
        tooltip.show(el, d.entryId, d.slot, settings.language, bName(d.entryId), 0, 0, tooltipOptsFor(d.entryId));
      }
    });
    el.addEventListener('blur', () => {
      if (hoveredEl === el) {
        hoveredEl = null;
        hoveredEntryId = 0;
      }
      tooltip.hide();
    });
  }

  function getHoveredEntryId() {
    const jeiOpen = Boolean($('jeiDialog')?.open);
    try {
      const scope = jeiOpen ? $('jeiDialog') : document;
      const hits = scope.querySelectorAll('[data-jei-id]:hover');
      for (let i = hits.length - 1; i >= 0; i--) {
        const h = hits[i];
        if (!h.isConnected) continue;
        const id = Number(h.dataset.jeiId);
        if (id > 0) return id;
      }
    } catch {}
    if (hoveredEntryId > 0 && hoveredEl?.isConnected) {
      if (!jeiOpen || $('jeiDialog').contains(hoveredEl)) return hoveredEntryId;
    }
    if (!jeiOpen && $('invDialog')?.open && state.heldCursor?.id) {
      return state.heldCursor.id;
    }
    return 0;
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
    const itInfo = itemOf(s.id);
    const maxDur = s.maxDur || itInfo?.maxDurability || 0;
    const curDur = typeof s.dur === 'number' ? s.dur : maxDur;
    if (maxDur > 0 && curDur < maxDur) {
      const bar = document.createElement('div');
      bar.className = 'dur-bar';
      const fill = document.createElement('div');
      fill.className = 'dur-fill';
      const pct = Math.max(0, Math.min(100, Math.round((curDur / maxDur) * 100)));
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
    const prevSelected = state.selected;
    state.selected = ((n - 1 + 9) % 9) + 1;
    if (state.selected !== prevSelected) {
      state.equipDip = 1.0;
      const nextSlot = state.mode === 'survival' ? state.inventory[state.selected - 1] : null;
      const nextId = state.mode === 'survival' ? (nextSlot ? nextSlot.id : 0) : state.hotbar[state.selected - 1];
      const nextIt = nextId >= 1000 ? itemOf(nextId) : null;
      state.attackCooldownMax = nextIt?.attackCooldown || 0.4;
      state.attackCooldown = 0;
    }
    Array.from($('hotbar').children).forEach((x, i) => x.classList.toggle('active', i + 1 === state.selected));
    if (state.mode === 'spectator') {
      $('selected').textContent = '';
    } else if (state.mode === 'survival') {
      const s = state.inventory[state.selected - 1];
      $('selected').textContent = s ? `${bName(s.id)} × ${s.count}` : tr('emptyHand');
    } else {
      const id = state.hotbar[state.selected - 1];
      $('selected').textContent = id ? `${bName(id)} · ∞` : tr('emptyHand');
    }
  }

  function renderHotbar() {
    tooltip.hide();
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
    const full = state.survivalDifficulty === 'full';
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
      const tempVal = Math.max(0, Math.min(100, Math.round(state.temperature ?? 50)));
      const tempEl = $('temp');
      $('hunger').textContent = `${tr('hungerLabel')} ${Math.round(state.hunger ?? 20)}/20`;
      tempEl.textContent = `${tr('tempLabel')} ${tempVal}°`;
      tempEl.classList.toggle('cold', tempVal < 20);
      tempEl.classList.toggle('hot', tempVal > 80);
    }
    if (oxBubbles >= 0) {
      $('oxygen').textContent = `${tr('oxygenLabel')} ${'●'.repeat(oxBubbles)}${'○'.repeat(10 - oxBubbles)}`;
    } else {
      $('oxygen').textContent = '';
    }
  }

  function syncModeUI() {
    if (!state.started) state.survivalDifficulty = settings.survivalDifficulty;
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
    const ring = $('mineRing');
    if (!state.mineTarget && state.mineProgress === 0 && ring.hidden) return;
    state.mineTarget = '';
    state.mineProgress = 0;
    state.mineTickAcc = 0;
    ring.hidden = true;
    ring.classList.remove('finishing');
    $('mineArc').setAttribute('stroke-dashoffset', String(RING_C));
  }

  function cloneSlotObj(s) {
    if (!s) return null;
    const out = { ...s };
    if (Array.isArray(s.affixes)) out.affixes = [...s.affixes];
    if (s.enchants && typeof s.enchants === 'object') out.enchants = { ...s.enchants };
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

  function activeStationVehicleCargo() {
    const st = state.activeStation;
    if (st?.kind !== 'vehicle_cargo') return null;
    const v = callbacks.getVehicleById?.(st.vehicleId);
    return v?.cargo || null;
  }

  function activeStationCartCargo() {
    const st = state.activeStation;
    if (st?.kind !== 'minecart_cargo') return null;
    const c = callbacks.getCartById?.(st.cartId);
    return c?.cargo || null;
  }

  function getSlotRef(group, idx) {
    if (group === 'inv') return state.inventory[Number(idx)] ?? null;
    if (group === 'craft') return state.craftGrid[Number(idx)] ?? null;
    if (group === 'equip') return state.equipment[idx] ?? null;
    if (group === 'altar') return state.altarItem ?? null;
    if (group === 'enchant') return state.enchantSlot ?? null;
    if (group === 'anvilBase') return state.anvilBase ?? null;
    if (group === 'anvilSac') return state.anvilSacrifice ?? null;
    if (group === 'vehicleCargo') return activeStationVehicleCargo()?.[Number(idx)] ?? null;
    if (group === 'cartCargo') return activeStationCartCargo()?.[Number(idx)] ?? null;
    if (group === 'creativeStore') {
      if (!Array.isArray(state.creativeStorage) || state.creativeStorage.length !== 27) state.creativeStorage = Array(27).fill(null);
      return state.creativeStorage[Number(idx)] ?? null;
    }
    if (group === 'creativeHotbar') {
      const id = state.hotbar[Number(idx)] || 0;
      return id ? { id, count: 1 } : null;
    }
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
    else if (group === 'enchant') state.enchantSlot = val;
    else if (group === 'anvilBase') state.anvilBase = val;
    else if (group === 'anvilSac') state.anvilSacrifice = val;
    else if (group === 'vehicleCargo') {
      const vc = activeStationVehicleCargo();
      if (vc) vc[Number(idx)] = val;
    } else if (group === 'cartCargo') {
      const cc = activeStationCartCargo();
      if (cc) cc[Number(idx)] = val;
    }
    else if (group === 'creativeStore') {
      if (!Array.isArray(state.creativeStorage) || state.creativeStorage.length !== 27) state.creativeStorage = Array(27).fill(null);
      state.creativeStorage[Number(idx)] = val;
    } else if (group === 'creativeHotbar') {
      state.hotbar[Number(idx)] = val?.id || 0;
    } else if (group === 'chest') {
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
    if (group === 'inv' || group === 'craft' || group === 'chest' || group === 'saddlebag' || group === 'vehicleCargo' || group === 'cartCargo' || group === 'creativeStore' || group === 'creativeHotbar') return true;
    if (group === 'enchant' || group === 'anvilBase' || group === 'anvilSac') {
      const it = itemOf(item.id);
      return Boolean(it && (it.cat === 'tool' || it.cat === 'weapon' || it.cat === 'armor' || it.key === 'EnchantedBook'));
    }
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
    } else {
      slotTipData.delete(btn);
      if (group === 'kiln') {
        btn.textContent = Number(idx) === 0 ? (settings.language === 'en' ? 'Input' : '原料') : (settings.language === 'en' ? 'Fuel' : '燃料');
      } else if (group === 'equip') {
        const sp = document.createElement('span');
        sp.className = 'equip-empty';
        sp.textContent = btn.dataset.emptyLabel || String(idx);
        btn.append(sp);
      }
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
    state.quests?.syncInventoryCounts?.(state.inventory);
    return true;
  }

  function inventoryWithCraftGrid() {
    const sim = state.inventory.map(s => (s ? { ...s } : null));
    for (const cSlot of (state.craftGrid || [])) {
      if (cSlot && cSlot.id && cSlot.count > 0) addItem(sim, cSlot.id, cSlot.count, cSlot);
    }
    return sim;
  }

  function craftFromGridOutput(shiftKey) {
    const gSize = craftGridSizeRef;
    const slice = [];
    for (let i = 0; i < gSize * gSize; i++) slice.push(state.craftGrid[i] || null);
    const matched = matchGrid(slice, gSize, gSize === 3);
    if (!matched || matched.station === 'kiln' || matched.station === 'cauldron') return false;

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
      if (made > 0) {
        callbacks.onCraftSound?.();
        state.quests?.syncInventoryCounts?.(state.inventory);
        callbacks.grantCodexAchievements?.(state.codex?.recordCraft?.(made));
      }
      return made > 0;
    }

    const outItem = normalizeSlot({ id: matched.out[0], count: matched.out[1] })
      || { id: matched.out[0], count: matched.out[1] };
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
    callbacks.onCraftSound?.();
    state.quests?.syncInventoryCounts?.(state.inventory);
    callbacks.grantCodexAchievements?.(state.codex?.recordCraft?.(1));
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
        for (const v of drag.visited) {
          if (drag.origSlots.has(v.key)) {
            setSlotRef(v.group, v.idx, cloneSlotObj(drag.origSlots.get(v.key)));
          }
        }
        state.heldCursor = drag.origHeld;
      }
      renderCursorItem();
      renderHotbar();
      renderInvModal();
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
    const arr = (state.mode === 'creative' && !state.activeStation) ? state.creativeStorage : state.inventory;
    if (!Array.isArray(arr)) return false;
    let moved = false;
    for (let i = 0; i < arr.length && cur.count < maxS; i++) {
      const s = arr[i];
      if (!canStackMerge(cur, s)) continue;
      const take = Math.min(s.count, maxS - cur.count);
      cur.count += take;
      s.count -= take;
      if (s.count <= 0) arr[i] = null;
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
        else {
          bindTooltip(b, 0);
          b.textContent = label;
        }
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
            callbacks.grantCodexAchievements?.(state.codex?.recordAffix?.());
            renderHotbar();
            renderInvModal();
            show(nm);
          } else {
            const errKey = res.error === 'cost' ? 'altarErrCost'
              : res.error === 'full' ? 'altarErrFull'
                : res.error === 'wrong_target' ? 'altarErrWrongTarget'
                  : 'altarErrInvalid';
            show(tr(errKey));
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
            callbacks.grantCodexAchievements?.(state.codex?.recordCook?.());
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
          if (state.waypoints.length >= MAX_WAYPOINTS) {
            show(tr('wpFull', { max: MAX_WAYPOINTS }));
            return;
          }
          const clue = computeAstrolabeClue(state.player.pos, state.world.seed, settings.language, state.world.activeDim);
          state.waypoints = addWaypoint(state.waypoints, {
            name: clue.name,
            x: clue.x,
            y: clue.y,
            z: clue.z,
            color: WAYPOINT_COLORS[2] || '#8ad8ff',
            dim: state.world.activeDim,
          });
          callbacks.resetMinimap();
          callbacks.grantCodexAchievements?.(state.codex?.recordWaypoint?.());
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
    } else if (st.kind === 'enchant_table') {
      const shelves = countNearbyBookshelves(state.world, st.x, st.y, st.z);
      const fest = callbacks.getActiveFestival?.() || null;
      const evDiscount = callbacks.getEventEnchantDiscount?.() || 0;
      const discount = Math.min(0.5, (fest?.enchantDiscount || 0) + evDiscount);
      const lapisCount = countItem(state.inventory, 1136) + Math.floor(countItem(state.inventory, 1006) / 2);

      const h = document.createElement('div');
      h.className = 'inv-sep';
      h.textContent = `${tr('enchantTitle')} · ${tr('enchantShelves', { n: shelves })} · Lv.${state.xpLevel || 0} · ✦${lapisCount}`;
      box.append(h);

      const targetRow = document.createElement('div');
      targetRow.className = 'equip-row';
      const eBtn = document.createElement('button');
      eBtn.className = 'inv-slot';
      eBtn.style.width = '54px';
      eBtn.dataset.slotGroup = 'enchant';
      eBtn.dataset.slotIdx = '0';
      slotEls.set('enchant:0', eBtn);
      if (state.enchantSlot) decorateSlot(eBtn, state.enchantSlot, 26);
      else {
        const sp = document.createElement('span');
        sp.className = 'equip-empty';
        sp.textContent = settings.language === 'en' ? 'Gear' : '裝備';
        eBtn.append(sp);
      }
      targetRow.append(eBtn);
      box.append(targetRow);

      const offersDiv = document.createElement('div');
      offersDiv.className = 'enchant-offers';
      const offers = state.enchantSlot ? generateEnchantOffers(state.enchantSlot, shelves, state.enchantSeed || 1337) : [];
      for (const off of offers) {
        const ob = document.createElement('button');
        ob.type = 'button';
        ob.className = 'enchant-btn';
        const pDef = ENCHANTMENTS[off.previewId];
        const pName = settings.language === 'en' ? pDef?.enName : pDef?.name;
        const reqLv = Math.max(1, Math.floor(off.minLevel * (1 - discount)));
        ob.textContent = `${tr('enchantTierLabel', { t: off.tier })} · ${pName} ${toRoman(off.previewLevel)}?  [Lv.${reqLv} · ${off.lapisCost}✦]`;
        ob.disabled = state.mode !== 'creative' && ((state.xpLevel || 0) < reqLv || lapisCount < off.lapisCost);
        ob.onclick = () => {
          const res = applyEnchantOffer(state.enchantSlot, off, state.inventory, state, discount);
          if (res.ok) {
            callbacks.onEnchantDone?.();
            renderHotbar();
            renderInvModal();
            show(tr('enchantSuccess'));
          } else {
            show(tr(res.reason === 'need_lapis' ? 'enchantNeedLapis' : 'enchantLowLevel'));
          }
        };
        offersDiv.append(ob);
      }
      box.append(offersDiv);

      const ah = document.createElement('div');
      ah.className = 'inv-sep';
      ah.textContent = tr('anvilTitle');
      const aRow = document.createElement('div');
      aRow.className = 'equip-row';
      for (const [grp, val, lbl] of [
        ['anvilBase', state.anvilBase, settings.language === 'en' ? 'Base' : '主裝'],
        ['anvilSac', state.anvilSacrifice, settings.language === 'en' ? 'Sac' : '副裝'],
      ]) {
        const sb = document.createElement('button');
        sb.className = 'inv-slot';
        sb.style.width = '54px';
        sb.dataset.slotGroup = grp;
        sb.dataset.slotIdx = '0';
        slotEls.set(`${grp}:0`, sb);
        if (val) decorateSlot(sb, val, 24);
        else {
          const sp = document.createElement('span');
          sp.className = 'equip-empty';
          sp.textContent = lbl;
          sb.append(sp);
        }
        aRow.append(sb);
      }
      const combBtn = document.createElement('button');
      combBtn.type = 'button';
      combBtn.className = 'mini';
      const previewComb = (state.anvilBase && state.anvilSacrifice) ? combineEnchantedItems(state.anvilBase, state.anvilSacrifice) : null;
      combBtn.textContent = previewComb?.ok ? `${tr('anvilCombineBtn')} (Lv.${previewComb.levelCost})` : tr('anvilCombineBtn');
      combBtn.disabled = !previewComb?.ok || (state.mode !== 'creative' && (state.xpLevel || 0) < previewComb.levelCost);
      combBtn.onclick = () => {
        if (!previewComb?.ok) return;
        if (state.mode !== 'creative') state.xpLevel = Math.max(0, (state.xpLevel || 0) - previewComb.levelCost);
        state.anvilBase = previewComb.result;
        if (state.anvilSacrifice && (state.anvilSacrifice.count || 1) > 1) {
          state.anvilSacrifice = { ...state.anvilSacrifice, count: state.anvilSacrifice.count - 1 };
        } else {
          state.anvilSacrifice = null;
        }
        callbacks.onEnchantDone?.();
        renderHotbar();
        renderInvModal();
        show(tr('anvilSuccess'));
      };
      aRow.append(combBtn);
      box.append(ah, aRow);
    } else if (st.kind === 'vehicle_cargo') {
      const vc = activeStationVehicleCargo();
      if (vc) {
        const h = document.createElement('div');
        h.className = 'inv-sep';
        h.textContent = tr('vehicleCargoTitle');
        const grid = document.createElement('div');
        grid.className = 'saddlebag-grid';
        for (let i = 0; i < vc.length; i++) {
          const sb = document.createElement('button');
          sb.className = 'inv-slot';
          sb.dataset.slotGroup = 'vehicleCargo';
          sb.dataset.slotIdx = String(i);
          slotEls.set(`vehicleCargo:${i}`, sb);
          if (vc[i]) decorateSlot(sb, vc[i], 24);
          grid.append(sb);
        }
        box.append(h, grid);
      }
    } else if (st.kind === 'minecart_cargo') {
      const cc = activeStationCartCargo();
      if (cc) {
        const head = document.createElement('div');
        head.className = 'inv-head';
        const h = document.createElement('div');
        h.className = 'inv-sep';
        h.textContent = tr('cartCargoTitle');
        const packBtn = document.createElement('button');
        packBtn.type = 'button';
        packBtn.className = 'mini';
        packBtn.textContent = tr('packCartBtn');
        packBtn.onclick = () => {
          const packed = callbacks.packCartById?.(st.cartId);
          if (packed) {
            if (state.mode === 'survival') {
              const rem = addItem(state.inventory, packed.itemId, 1);
              if (rem > 0) callbacks.onOverflowDrop?.({ id: packed.itemId, count: rem });
              for (const cs of packed.cargo) {
                const r2 = addItem(state.inventory, cs.id, cs.count || 1, cs);
                if (r2 > 0) callbacks.onOverflowDrop?.({ ...cs, count: r2 });
              }
            }
            renderHotbar();
            closeInventory(true);
            show(tr('cartPackedNotice'));
          }
        };
        head.append(h, packBtn);
        const grid = document.createElement('div');
        grid.className = 'saddlebag-grid';
        for (let i = 0; i < cc.length; i++) {
          const sb = document.createElement('button');
          sb.className = 'inv-slot';
          sb.dataset.slotGroup = 'cartCargo';
          sb.dataset.slotIdx = String(i);
          slotEls.set(`cartCargo:${i}`, sb);
          if (cc[i]) decorateSlot(sb, cc[i], 24);
          grid.append(sb);
        }
        box.append(head, grid);
      }
    }
    if (box.childElementCount > 0) body.append(box);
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

  function applyAutoFillToGrid(r, gSize) {
    const filled = autoFillGrid(state.inventory, r, gSize, state.craftGrid);
    if (!filled.some(Boolean)) return false;
    const takeOne = (id) => {
      for (const arr of [state.craftGrid, state.inventory]) {
        for (let k = 0; k < arr.length; k++) {
          if (arr[k] && arr[k].id === id) {
            const picked = { ...arr[k], count: 1 };
            if (Array.isArray(arr[k].affixes)) picked.affixes = [...arr[k].affixes];
            if (arr[k].enchants) picked.enchants = { ...arr[k].enchants };
            arr[k].count--;
            if (arr[k].count <= 0) arr[k] = null;
            return picked;
          }
        }
      }
      return null;
    };
    const nextGrid = Array(state.craftGrid.length).fill(null);
    for (let i = 0; i < gSize * gSize; i++) {
      if (filled[i]) nextGrid[i] = takeOne(filled[i].id) || filled[i];
    }
    returnCraftGridToInv();
    for (let i = 0; i < state.craftGrid.length; i++) state.craftGrid[i] = nextGrid[i];
    return true;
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
    if (st?.kind === 'vehicle_cargo') {
      const vc = activeStationVehicleCargo();
      if (vc && quickTransferSlot(state.inventory, i, vc)) return true;
      show(tr('invFull'));
      return false;
    }
    if (st?.kind === 'minecart_cargo') {
      const cc = activeStationCartCargo();
      if (cc && quickTransferSlot(state.inventory, i, cc)) return true;
      show(tr('invFull'));
      return false;
    }
    if (st?.kind === 'kiln') {
      const kiln = ensureKilnEntity(state.world.blockEntities, dim, st.x, st.y, st.z);
      const mergeInto = (k) => {
        const cur = kiln[k];
        const maxS = entryMaxStack(src.id);
        if (!cur) {
          kiln[k] = cloneSlotObj(src);
          state.inventory[i] = null;
          return true;
        }
        if (canStackMerge(src, cur) && cur.count < maxS) {
          const mv = Math.min(src.count, maxS - cur.count);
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
    const maxS = entryMaxStack(src.id);
    for (let j = targetStart; j < targetEnd && state.inventory[i]; j++) {
      const dst = state.inventory[j];
      if (dst && canStackMerge(src, dst) && dst.count < maxS) {
        const mv = Math.min(src.count, maxS - dst.count);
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
      if (!Array.isArray(state.creativeStorage) || state.creativeStorage.length !== 27) {
        state.creativeStorage = Array(27).fill(null);
      }
      $('invTitle').textContent = tr('creativeTitle');
      state.pickerCat = state.pickerCat || 'all';

      const wb = document.createElement('div');
      wb.className = 'creative-workbench';

      const catHead = document.createElement('div');
      catHead.className = 'inv-sep';
      catHead.textContent = tr('creativeCatalog');

      const tabs = document.createElement('div');
      tabs.className = 'craft-tabs';
      const tabBtns = [];
      for (const [cid, lbl] of [
        ['all', tr('pickerAll')],
        ['blocks', tr('pickerBlocks')],
        ['nature', tr('pickerNature')],
        ['stations', tr('pickerStations')],
        ['combat', tr('pickerCombat')],
        ['misc', tr('pickerMisc')],
      ]) {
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
      sInp.placeholder = tr('pickerSearchPlaceholder');
      sInp.value = state.pickerQuery || '';

      const catGrid = document.createElement('div');
      catGrid.className = 'creative-catalog-grid';

      const NATURE_IDS = new Set([
        B.Grass, B.Log, B.Leaves, B.Water, B.Snow, B.Cactus, B.Ice, B.SpruceLog, B.SpruceLeaves,
        B.JungleLog, B.JungleLeaves, B.BirchLog, B.BirchLeaves, B.CherryLog, B.CherryLeaves,
        B.SavannaGrass, B.WildFlower, B.Lava, B.HotSpring, B.MyceliumGrass, B.StarShroomStem,
        B.StarShroomCap, B.CrimsonBamboo, B.CrimsonLeaves, B.AmberLog, B.AmberBlock,
        B.AetherGrass, B.SkyBlossom,
      ]);
      const isStationOrLight = (blk) => Boolean(blk.station) || Boolean(blk.interact && blk.shape !== 'custom') || Boolean(blk.emit && blk.shape !== 'custom') || (blk.id >= 59 && blk.id <= 65) || (blk.id >= 97 && blk.id <= 103) || blk.id === B.GlowCrystal || blk.id === B.Torch || blk.id === B.Lantern || blk.id === B.Campfire || blk.id === B.StarMonument;

      const populatePicker = () => {
        tooltip.hide();
        catGrid.innerHTML = '';
        const pCat = state.pickerCat || 'all';
        const pQuery = (state.pickerQuery || '').trim().toLowerCase();
        const addCatalogEntry = (id) => {
          const nm = bName(id);
          const enNm = localizedBlockName(id, 'en');
          const keyStr = id >= 1000 ? (itemOf(id)?.key || '') : (blockOf(id).key || '');
          if (pQuery && !nm.toLowerCase().includes(pQuery) && !enNm.toLowerCase().includes(pQuery) && !keyStr.toLowerCase().includes(pQuery)) return;
          const btn = document.createElement('button');
          btn.className = 'inv-slot';
          if (state.hotbar[state.selected - 1] === id) btn.classList.add('pick');
          btn.setAttribute('aria-label', nm);
          btn.append(makeIcon(id, 28));
          bindTooltip(btn, id, null);
          btn.addEventListener('pointerdown', (e) => {
            if (e.button !== 0 && e.button !== 2) return;
            e.preventDefault();
            e.stopPropagation();
            if (e.shiftKey) {
              const emptyBar = state.hotbar.findIndex(x => !x);
              if (emptyBar >= 0) {
                state.hotbar[emptyBar] = id;
              } else {
                const emptySto = state.creativeStorage.findIndex(x => !x);
                if (emptySto >= 0) state.creativeStorage[emptySto] = { id, count: entryMaxStack(id) };
                else state.hotbar[state.selected - 1] = id;
              }
              renderHotbar();
              renderInvModal();
              show(tr('creativePickedStack', { name: nm }));
              return;
            }
            const qty = e.button === 2 ? 1 : entryMaxStack(id);
            state.heldCursor = { id, count: qty };
            renderCursorItem(e.clientX, e.clientY);
          });
          catGrid.append(btn);
        };

        for (const blk of BLOCKS.filter(b => b.placeable)) {
          const tech = isStationOrLight(blk);
          const nat = NATURE_IDS.has(blk.id);
          if (pCat === 'combat' || pCat === 'misc') continue;
          if (pCat === 'stations' && !tech) continue;
          if (pCat === 'nature' && !nat) continue;
          if (pCat === 'blocks' && (tech || nat)) continue;
          addCatalogEntry(blk.id);
        }
        for (const it of ITEM_LIST) {
          if (pCat === 'blocks' || pCat === 'nature') continue;
          if (pCat === 'stations' && it.id !== 1113) continue;
          if (pCat === 'combat' && it.cat !== 'tool' && it.cat !== 'weapon' && it.cat !== 'armor') continue;
          if (pCat === 'misc' && it.cat !== 'mat' && it.cat !== 'food' && it.cat !== 'alchemy' && it.cat !== 'scroll' && it.cat !== 'acc') continue;
          addCatalogEntry(it.id);
        }
      };

      sInp.oninput = () => { state.pickerQuery = sInp.value; populatePicker(); };

      const orgHead = document.createElement('div');
      orgHead.className = 'creative-org-head';
      const hotLbl = document.createElement('div');
      hotLbl.className = 'inv-sep';
      hotLbl.textContent = tr('creativeHotbar');
      const orgActs = document.createElement('div');
      orgActs.className = 'creative-org-acts';
      const clearBarBtn = document.createElement('button');
      clearBarBtn.type = 'button';
      clearBarBtn.className = 'mini';
      clearBarBtn.textContent = tr('clearHotbarBtn');
      clearBarBtn.onclick = () => {
        state.hotbar.fill(0);
        renderHotbar();
        renderInvModal();
        show(tr('creativeClearedHotbar'));
      };
      const trashBtn = document.createElement('button');
      trashBtn.type = 'button';
      trashBtn.className = 'creative-trash';
      trashBtn.dataset.slotGroup = 'creativeTrash';
      trashBtn.dataset.slotIdx = '0';
      trashBtn.textContent = tr('creativeTrash');
      orgActs.append(clearBarBtn, trashBtn);
      orgHead.append(hotLbl, orgActs);

      const hotRow = document.createElement('div');
      hotRow.className = 'inv-grid';
      for (let i = 0; i < 9; i++) {
        const bid = state.hotbar[i] || 0;
        const btn = document.createElement('button');
        btn.className = 'inv-slot hot' + (i === state.selected - 1 ? ' pick' : '');
        btn.dataset.slotGroup = 'creativeHotbar';
        btn.dataset.slotIdx = String(i);
        slotEls.set(`creativeHotbar:${i}`, btn);
        btn.setAttribute('aria-label', bid ? bName(bid) : tr('emptySlot'));
        if (bid) {
          btn.append(makeIcon(bid, 26));
          bindTooltip(btn, bid, null);
        }
        hotRow.append(btn);
      }

      const stoLbl = document.createElement('div');
      stoLbl.className = 'inv-sep';
      stoLbl.textContent = `${tr('creativeStorage')} — ${tr('creativeTip')}`;
      const stoGrid = document.createElement('div');
      stoGrid.className = 'inv-grid';
      for (let i = 0; i < 27; i++) {
        const s = state.creativeStorage[i];
        const btn = document.createElement('button');
        btn.className = 'inv-slot';
        btn.dataset.slotGroup = 'creativeStore';
        btn.dataset.slotIdx = String(i);
        slotEls.set(`creativeStore:${i}`, btn);
        btn.setAttribute('aria-label', s ? `${bName(s.id)} × ${s.count}` : tr('emptySlot'));
        if (s) decorateSlot(btn, s, 26);
        stoGrid.append(btn);
      }

      wb.append(catHead, tabs, sInp, catGrid, orgHead, hotRow, stoLbl, stoGrid);
      body.append(wb);
      populatePicker();
      renderCursorItem();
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
          } else {
            const kilnReqBtn = document.createElement('button');
            kilnReqBtn.textContent = tr('stationKiln');
            kilnReqBtn.onclick = () => show(tr('requiresKilnNotice'));
            acts.append(kilnReqBtn);
          }
        } else {
          if (r.station === 'pocket' || (r.station === 'artisan' && gSize === 3)) {
            const fillBtn = document.createElement('button');
            fillBtn.textContent = tr('fillGridBtn');
            const canFill = canCraftRecipe(inventoryWithCraftGrid(), r);
            fillBtn.disabled = !canFill;
            fillBtn.onclick = () => {
              applyAutoFillToGrid(r, gSize);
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
              const made = craftBatch(state.inventory, r, cnt);
              if (made > 0) {
                callbacks.onCraftSound?.();
                callbacks.grantCodexAchievements?.(state.codex?.recordCraft?.(made));
                if (r.station === 'cauldron') callbacks.grantCodexAchievements?.(state.codex?.recordCook?.());
                state.quests?.syncInventoryCounts?.(state.inventory);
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
    state.rmbHeld = false;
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
    if ($('jeiDialog')?.open) closeJeiModal(false);
    tooltip.hide();
    hoveredEl = null;
    hoveredEntryId = 0;
    finishActiveDrag(false);
    if (state.mode === 'creative' && !state.activeStation) {
      state.heldCursor = null;
    } else {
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
      for (const field of ['enchantSlot', 'anvilBase', 'anvilSacrifice']) {
        if (state[field]) {
          const rem = addItem(state.inventory, state[field].id, state[field].count || 1, state[field]);
          if (rem > 0) callbacks.onOverflowDrop?.({ ...state[field], count: rem });
          state[field] = null;
        }
      }
      returnCraftGridToInv();
      state.quests?.syncInventoryCounts?.(state.inventory);
    }
    renderCursorItem();
    kilnRefs = null;
    slotEls.clear();
    state.activeStation = null;
    state.modalMode = null;
    if ($('invDialog').open) $('invDialog').close();
    if (resume && state.started && !state.dead) callbacks.enterPlay(true);
  }

  function dropCursorItem(dropAll = false) {
    if (state.modalMode !== 'inventory' || !state.heldCursor || state.heldCursor.count <= 0) return false;
    const qty = dropAll ? state.heldCursor.count : 1;
    callbacks.onOverflowDrop?.({ ...cloneSlotObj(state.heldCursor), count: qty });
    state.heldCursor.count -= qty;
    if (state.heldCursor.count <= 0) state.heldCursor = null;
    renderCursorItem();
    renderHotbar();
    return true;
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

    if (group === 'creativeTrash') {
      state.heldCursor = null;
      renderCursorItem(e.clientX, e.clientY);
      return;
    }

    if (group === 'creativeHotbar') {
      const curBarId = state.hotbar[idx] || 0;
      if (e.button === 0 && e.shiftKey) {
        if (curBarId) {
          const emptySto = state.creativeStorage.findIndex(x => !x);
          if (emptySto >= 0) {
            state.creativeStorage[emptySto] = { id: curBarId, count: entryMaxStack(curBarId) };
            state.hotbar[idx] = 0;
            renderHotbar();
            renderInvModal();
          }
        }
        return;
      }
      if (!state.heldCursor) {
        if (curBarId) {
          state.heldCursor = { id: curBarId, count: e.button === 2 ? 1 : entryMaxStack(curBarId) };
          if (e.button === 0) state.hotbar[idx] = 0;
          renderCursorItem(e.clientX, e.clientY);
          renderHotbar();
          renderInvModal();
        }
      } else {
        const nextId = state.heldCursor.id;
        state.hotbar[idx] = nextId;
        state.heldCursor = (e.button === 0 && curBarId) ? { id: curBarId, count: entryMaxStack(curBarId) } : null;
        renderCursorItem(e.clientX, e.clientY);
        renderHotbar();
        renderInvModal();
      }
      return;
    }

    if (group === 'creativeStore' && e.button === 0 && e.shiftKey) {
      const s = getSlotRef('creativeStore', idx);
      if (s) {
        const emptyBar = state.hotbar.findIndex(x => !x);
        if (emptyBar >= 0) {
          state.hotbar[emptyBar] = s.id;
          setSlotRef('creativeStore', idx, null);
          renderHotbar();
          renderInvModal();
        }
      }
      return;
    }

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
      const prevCount = k.output.count;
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
      const taken = prevCount - (k.output ? k.output.count : 0);
      if (taken <= 0) return;
      state.world.blockEntities.set(state.world.activeDim, state.activeStation.x, state.activeStation.y, state.activeStation.z, k);
      callbacks.grantCodexAchievements?.(state.codex?.recordSmelt?.(taken));
      state.quests?.syncInventoryCounts?.(state.inventory);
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
    if (group !== 'inv' && group !== 'craft' && group !== 'chest' && group !== 'saddlebag' && group !== 'vehicleCargo' && group !== 'cartCargo' && group !== 'kiln' && group !== 'creativeStore') return;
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
    const list = getCommandSuggestions(val, { peerNames: callbacks.getPeerNames?.() || [] });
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

  function appendCmdLog(text, isOk = true, wpToPin = null) {
    const log = $('cmdLog');
    if (!log) return;
    const line = document.createElement('div');
    line.className = `cmd-entry ${isOk ? 'ok' : 'err'}`;
    line.textContent = text;
    if (wpToPin && Number.isFinite(wpToPin.x) && Number.isFinite(wpToPin.z)) {
      line.append(' ', makeSharedWpPinBtn(wpToPin));
    }
    log.append(line);
    while (log.children.length > 40) log.firstChild.remove();
    log.scrollTop = log.scrollHeight;
  }

  function makeSharedWpPinBtn(wp) {
    const pinBtn = document.createElement('button');
    pinBtn.type = 'button';
    pinBtn.className = 'mini';
    pinBtn.textContent = tr('mpPinSharedWp');
    pinBtn.onclick = () => {
      if (state.waypoints.length >= MAX_WAYPOINTS) {
        show(tr('wpFull', { max: MAX_WAYPOINTS }));
        return;
      }
      state.waypoints = addWaypoint(state.waypoints, {
        name: wp.name,
        x: wp.x,
        y: wp.y,
        z: wp.z,
        color: wp.color || '#86fae8',
        dim: wp.dim || state.world.activeDim,
      });
      callbacks.resetMinimap?.();
      show(tr('mpPinnedSharedWp', { name: wp.name }));
    };
    return pinBtn;
  }

  function appendChatMessage(pkt) {
    if (!pkt) return;
    const feed = $('chatFeed');
    const nameStr = pkt.name || 'System';
    const textStr = pkt.wp
      ? tr('mpSharedWpChat', {
          name: pkt.wp.name,
          x: Math.round(pkt.wp.x),
          y: Math.round(pkt.wp.y),
          z: Math.round(pkt.wp.z),
        })
      : (pkt.text || '');
    const wpObj = (pkt.wp && Number.isFinite(pkt.wp.x) && Number.isFinite(pkt.wp.z)) ? pkt.wp : null;
    appendCmdLog(pkt.system ? textStr : `${nameStr}: ${textStr}`, true, wpObj);
    if (!feed) return;
    const row = document.createElement('div');
    row.className = 'chat-msg';
    const body = document.createElement('span');
    if (pkt.system) {
      body.textContent = textStr;
    } else {
      const strong = document.createElement('strong');
      strong.textContent = `${nameStr}: `;
      if (pkt.color) strong.style.color = pkt.color;
      const msgTxt = document.createTextNode(textStr);
      body.append(strong, msgTxt);
    }
    row.append(body);
    if (wpObj) {
      row.append(makeSharedWpPinBtn(wpObj));
    }
    feed.append(row);
    while (feed.children.length > 6) feed.firstChild.remove();
    setTimeout(() => {
      if (row.parentElement === feed) row.remove();
    }, 9000);
  }

  function updateNameplates(projected = []) {
    const layer = $('nameplates');
    if (!layer) return;
    const list = state.playing && Array.isArray(projected) ? projected : [];
    const seen = new Set();
    for (const np of list) {
      seen.add(np.id);
      let el = nameplateEls.get(np.id);
      if (!el) {
        el = document.createElement('div');
        el.className = 'nameplate';
        el.dataset.peerId = np.id;
        el.style.left = '0';
        el.style.top = '0';
        const dot = document.createElement('span');
        dot.className = 'nameplate-dot';
        const txt = document.createElement('span');
        txt.className = 'nameplate-txt';
        el.append(dot, txt);
        layer.append(el);
        nameplateEls.set(np.id, el);
      }
      el.firstChild.style.backgroundColor = np.color || '#86fae8';
      el.lastChild.textContent = np.role === 'visitor' ? `${np.name} (V)` : np.name;
      el.style.transform = `translate3d(${np.x.toFixed(1)}px, ${np.y.toFixed(1)}px, 0) translate(-50%, -100%)`;
    }
    for (const [id, el] of nameplateEls) {
      if (!seen.has(id)) {
        el.remove();
        nameplateEls.delete(id);
      }
    }
  }

  function updateMpBadge(mpInfo = null) {
    const badge = $('mpHudBadge');
    if (!badge) return;
    if (!mpInfo || !mpInfo.online) {
      badge.hidden = true;
      return;
    }
    badge.hidden = false;
    badge.textContent = mpInfo.role === 'host'
      ? tr('mpHudHost', { n: (mpInfo.peers || 0) + 1 })
      : tr('mpHudClient', { ping: mpInfo.ping || 0 });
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
    const shareBtn = $('cmdShareWp');
    if (shareBtn) shareBtn.hidden = !callbacks.isMultiplayerOnline?.();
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
        const suggs = getCommandSuggestions(cmdInp.value, { peerNames: callbacks.getPeerNames?.() || [] });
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
        if (!raw.startsWith('/') && callbacks.isMultiplayerOnline?.()) {
          callbacks.sendChat?.(raw);
          cmdInp.value = '';
          cmdDraft = '';
          cmdHistIdx = state.cmdHistory.length;
          renderCommandSuggestions();
          return;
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

      if (callbacks.isMultiplayerOnline?.()) {
        const share = document.createElement('button');
        share.type = 'button';
        share.textContent = tr('mpShareWpBtn');
        share.onclick = () => {
          callbacks.shareWaypoint?.(wp);
          show(tr('mpSharedWpChat', { name: wp.name, x: Math.round(wp.x), y: Math.round(wp.y), z: Math.round(wp.z) }));
        };
        btns.append(tp, share, del);
      } else {
        btns.append(tp, del);
      }
      row.append(dot, meta, btns);
      list.append(row);
    }
  }

  function openWpDialog(fromModal = false) {
    if ((!fromModal && !state.playing) || state.dead) return;
    state.modalMode = 'waypoints';
    state.playing = false;
    state.keys.clear();
    state.mouseHeld = false;
    state.rmbHeld = false;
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
    callbacks.grantCodexAchievements?.(state.codex?.recordWaypoint?.());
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
    const bx = Math.floor(x);
    const bz = Math.floor(z);
    const k = `${dimId}|${bx}|${bz}|${settings.language}`;
    if (k === lastPlaceKey) return lastPlaceVal;
    lastPlaceKey = k;
    if (dimId !== 'overworld') {
      const dimShort = tr(`dim_${dimId}`).split(' · ')[0];
      const subName = localizedBiomeName(dimensionBiomeAt(dimId, bx, bz, state.world.seed), settings.language);
      lastPlaceVal = `${dimShort} · ${subName}`;
    } else {
      lastPlaceVal = localizedBiomeName(biomeAt(bx, bz, state.world.seed), settings.language);
    }
    return lastPlaceVal;
  }

  const cmdShareBtn = $('cmdShareWp');
  if (cmdShareBtn) {
    cmdShareBtn.onclick = () => {
      if (!callbacks.isMultiplayerOnline?.()) return;
      const wp = {
        id: `share_${Date.now()}`,
        name: state.currentWorldName ? `${settings.playerName || 'Player'} @ ${state.currentWorldName}` : (settings.playerName || 'Player'),
        x: Math.round(state.player.pos.x * 10) / 10,
        y: Math.round(state.player.pos.y * 10) / 10,
        z: Math.round(state.player.pos.z * 10) / 10,
        color: settings.playerSkin?.accentColor || '#86fae8',
        dim: state.world.activeDim || 'overworld',
      };
      callbacks.shareWaypoint?.(wp);
      closeCommandPanel(true);
    };
  }

  function updateStats(rendererName, workerCount, mpInfo = null) {
    const pos = state.player.pos;
    const statPlace = activePlaceLabel(pos.x, pos.z);
    const wTag = workerCount > 0 ? ` (W:${state.inFlight.size}/${workerCount})` : '';
    const rLabel = mpInfo?.online
      ? `${rendererName} · P2P (${mpInfo.role === 'host' ? `${(mpInfo.peers || 0) + 1}p` : `${mpInfo.ping || 0}ms`})`
      : `${rendererName} · ${tr('rendererLocalStatus')}`;
    const txt = `${state.fps.toFixed(0)} FPS  ·  ${state.frameMs.toFixed(1)} ms\nXYZ  ${pos.x.toFixed(1)} / ${pos.y.toFixed(1)} / ${pos.z.toFixed(1)} · ${statPlace}\n${tr('statsChunks')}  ${state.world.chunks.size}/${state.targets.length}  ·  ${tr('statsDirty')} ${state.world.dirty.size}${wTag}\nDraw  ${state.metrics.calls}  ·  Tri ${state.metrics.triangles.toLocaleString()}\nMesh  ${(state.metrics.bytes / 1048576).toFixed(1)} MiB\nJob   ${state.lastJob.toFixed(1)} / peak ${state.maxJob.toFixed(1)} ms\n${rLabel}`;
    if (txt !== lastStatsStr) {
      lastStatsStr = txt;
      $('stats').textContent = txt;
    }
  }

  function updateCompassAndTarget(interactHint = '') {
    const base = state.hit ? bName(state.hit.block) : '';
    const label = interactHint
      ? (base && !interactHint.includes(base) ? `${base} · ${interactHint}` : interactHint)
      : base;
    if (label !== state.lastHitName) {
      $('target').textContent = label;
      state.lastHitName = label;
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

  function updateAttackCharge() {
    const el = $('attackCharge');
    if (!el) return;
    const cd = state.attackCooldown || 0;
    const maxCd = Math.max(0.05, state.attackCooldownMax || 0.4);
    const hide = !state.playing || state.mode === 'spectator' || cd <= 0.001;
    if (hide) {
      if (!lastAtkHidden) {
        el.hidden = true;
        lastAtkHidden = true;
      }
      return;
    }
    if (lastAtkHidden) {
      el.hidden = false;
      lastAtkHidden = false;
    }
    const pct = Math.max(0, Math.min(100, Math.round((1 - cd / maxCd) * 100)));
    if (pct !== lastAtkPct) {
      lastAtkPct = pct;
      const fill = $('attackChargeFill');
      if (fill) fill.style.width = `${pct}%`;
    }
  }

  function updateQuestTracker(settlements = null) {
    const box = $('questTracker');
    const body = $('qtBody');
    if (!box || !body) return;
    const qs = state.quests;
    const activeList = qs?.getActiveList?.() || [];
    if (!state.playing || activeList.length === 0) {
      box.hidden = true;
      trackerSig = '';
      return;
    }
    box.hidden = false;
    const collapsed = box.classList.contains('collapsed');
    if (collapsed) {
      trackerSig = `collapsed|${settings.language}|${activeList.length}`;
      return;
    }
    const hasTarget = activeList.some((q) => q.target && Number.isFinite(q.target.x));
    const px = hasTarget ? Math.floor((state.player?.pos?.x || 0) / 4) : 0;
    const pz = hasTarget ? Math.floor((state.player?.pos?.z || 0) / 4) : 0;
    const sig = `${settings.language}|${px},${pz}|` + activeList.map(q => `${q.id}:${Math.floor(q.progress)}/${q.targetCount}`).join(';');
    if (sig === trackerSig) return;
    trackerSig = sig;
    body.innerHTML = '';
    for (const q of activeList) {
      const item = document.createElement('div');
      item.className = 'qt-item';
      const titleRow = document.createElement('div');
      titleRow.className = 'qt-title';
      const tSpan = document.createElement('span');
      tSpan.textContent = settings.language === 'en' ? q.enTitle : q.title;
      const ready = q.progress >= q.targetCount;
      const pSpan = document.createElement('span');
      pSpan.className = ready ? 'qt-ready' : '';
      pSpan.textContent = ready ? '✓' : `${Math.floor(q.progress)}/${q.targetCount}`;
      titleRow.append(tSpan, pSpan);
      item.append(titleRow);
      if (q.target && Number.isFinite(q.target.x)) {
        const dist = Math.round(Math.hypot(q.target.x - state.player.pos.x, q.target.z - state.player.pos.z));
        const sub = document.createElement('div');
        sub.className = 'qt-prog';
        sub.textContent = `◎ ${Math.round(q.target.x)}, ${Math.round(q.target.z)} (${dist}m)`;
        item.append(sub);
      } else if (Array.isArray(settlements) && settlements.length > 0 && ready) {
        const sub = document.createElement('div');
        sub.className = 'qt-prog qt-ready';
        sub.textContent = tr('questTurnInBtn');
        item.append(sub);
      }
      body.append(item);
    }
  }

  const qtToggle = $('qtToggle');
  if (qtToggle) {
    qtToggle.onclick = () => {
      const box = $('questTracker');
      if (!box) return;
      box.classList.toggle('collapsed');
      qtToggle.textContent = box.classList.contains('collapsed') ? '▸' : '▾';
      trackerSig = '';
      updateQuestTracker();
    };
  }

  function renderQuestModal() {
    const body = $('questBody');
    const qs = state.quests;
    if (!body || !qs) return;
    body.innerHTML = '';

    const repRow = document.createElement('div');
    repRow.className = 'quest-rep-row';
    for (const [cid, meta] of Object.entries(SETTLEMENT_CULTURES)) {
      const rep = qs.getReputation(cid);
      const tier = qs.getReputationTier(cid);
      const pill = document.createElement('span');
      pill.className = 'rep-pill';
      const cName = settings.language === 'en' ? meta.enName : meta.name;
      const tName = settings.language === 'en' ? tier.enName : tier.name;
      pill.textContent = `${cName}: ${rep} (${tName})`;
      repRow.append(pill);
    }
    body.append(repRow);

    const activeList = qs.getActiveList();
    const availList = qs.getAvailableQuests(null);
    if (questCultureFilter) {
      availList.sort((a, b) => (a.culture === questCultureFilter ? -1 : 0) - (b.culture === questCultureFilter ? -1 : 0));
    }
    const compList = [...qs.completed].map(id => QUEST_MAP[id]).filter(Boolean);

    const tabs = document.createElement('div');
    tabs.className = 'craft-tabs';
    for (const [tid, lbl] of [
      ['active', tr('questTabActive', { n: activeList.length, max: MAX_ACTIVE_QUESTS })],
      ['available', tr('questTabAvailable', { n: availList.length })],
      ['completed', tr('questTabCompleted', { n: compList.length })],
    ]) {
      const b = document.createElement('button');
      b.className = 'tab-btn' + (questTab === tid ? ' active' : '');
      b.textContent = lbl;
      b.onclick = () => { questTab = tid; renderQuestModal(); };
      tabs.append(b);
    }
    body.append(tabs);

    const list = document.createElement('div');
    list.className = 'quest-list';

    if (questTab === 'active') {
      if (activeList.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'wp-empty';
        empty.textContent = tr('questNoActive');
        list.append(empty);
      }
      for (const act of activeList) {
        const def = QUEST_MAP[act.id];
        const card = document.createElement('div');
        card.className = 'quest-card';
        const head = document.createElement('div');
        head.className = 'quest-card-head';
        const cMeta = SETTLEMENT_CULTURES[act.culture];
        head.innerHTML = '';
        const titleSp = document.createElement('span');
        titleSp.textContent = settings.language === 'en' ? act.enTitle : act.title;
        const badge = document.createElement('span');
        badge.className = 'station-badge';
        badge.textContent = cMeta ? (settings.language === 'en' ? cMeta.enName : cMeta.name) : act.culture;
        head.append(titleSp, badge);

        const desc = document.createElement('div');
        desc.className = 'craft-cost';
        desc.textContent = def ? (settings.language === 'en' ? def.enDesc : def.desc) : '';

        const bar = document.createElement('div');
        bar.className = 'quest-prog-bar';
        const fill = document.createElement('div');
        fill.className = 'quest-prog-fill';
        fill.style.width = `${Math.min(100, Math.round((act.progress / Math.max(1, act.targetCount)) * 100))}%`;
        bar.append(fill);

        const progTxt = document.createElement('div');
        progTxt.className = 'craft-cost';
        progTxt.textContent = `${Math.floor(act.progress)} / ${act.targetCount}` + (act.target ? ` · ◎ (${Math.round(act.target.x)}, ${Math.round(act.target.z)})` : '');

        const acts = document.createElement('div');
        acts.className = 'quest-acts';
        if (qs.isReadyToTurnIn(act.id)) {
          const turnBtn = document.createElement('button');
          turnBtn.className = 'primary mini';
          turnBtn.style.width = 'auto';
          turnBtn.style.marginTop = '0';
          turnBtn.textContent = tr('questTurnInBtn');
          turnBtn.onclick = () => {
            const res = qs.turnInQuest(act.id, state.mode === 'survival' ? state.inventory : state.inventory, addItem);
            if (!res.ok) {
              show(res.reason === 'inventory_full' ? tr('invFull') : res.reason);
              return;
            }
            renderHotbar();
            callbacks.grantCodexAchievements?.(state.codex?.recordQuest?.());
            callbacks.resetMinimap();
            updateQuestTracker();
            callbacks.autosave(false);
            show(tr('questCompletedNotice', { title: settings.language === 'en' ? act.enTitle : act.title }));
            renderQuestModal();
          };
          acts.append(turnBtn);
        }
        const abBtn = document.createElement('button');
        abBtn.className = 'mini';
        abBtn.textContent = tr('questAbandonBtn');
        abBtn.onclick = () => {
          qs.abandonQuest(act.id);
          callbacks.resetMinimap();
          updateQuestTracker();
          renderQuestModal();
        };
        acts.append(abBtn);
        card.append(head, desc, bar, progTxt, acts);
        list.append(card);
      }
    } else if (questTab === 'available') {
      if (availList.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'wp-empty';
        empty.textContent = tr('questNoAvailable');
        list.append(empty);
      }
      for (const q of availList) {
        const card = document.createElement('div');
        card.className = 'quest-card';
        const head = document.createElement('div');
        head.className = 'quest-card-head';
        const cMeta = SETTLEMENT_CULTURES[q.culture];
        const titleSp = document.createElement('span');
        titleSp.textContent = settings.language === 'en' ? q.enTitle : q.title;
        const badge = document.createElement('span');
        badge.className = 'station-badge';
        badge.textContent = cMeta ? (settings.language === 'en' ? cMeta.enName : cMeta.name) : q.culture;
        head.append(titleSp, badge);

        const desc = document.createElement('div');
        desc.className = 'craft-cost';
        desc.textContent = settings.language === 'en' ? q.enDesc : q.desc;

        const rewTxt = document.createElement('div');
        rewTxt.className = 'craft-cost';
        const itemsStr = (q.rewards?.items || []).map(([id, cnt]) => `${bName(id)} ×${cnt}`).join(' + ');
        rewTxt.textContent = `${tr('questRewardsLabel')}: ${itemsStr} · +${q.rewards?.reputation || 10} ${tr('questRepLabel')}`;

        const acts = document.createElement('div');
        acts.className = 'quest-acts';
        const accBtn = document.createElement('button');
        accBtn.className = 'mini';
        accBtn.textContent = tr('questAcceptBtn');
        accBtn.disabled = activeList.length >= MAX_ACTIVE_QUESTS;
        accBtn.onclick = () => {
          const res = qs.acceptQuest(q.id, null, state.player.pos, state.world.seed, sampleColumn);
          if (!res.ok) {
            show(tr('questMaxNotice', { max: MAX_ACTIVE_QUESTS }));
            return;
          }
          qs.syncInventoryCounts(state.inventory);
          callbacks.resetMinimap();
          updateQuestTracker();
          show(tr('questAcceptedNotice', { title: settings.language === 'en' ? q.enTitle : q.title }));
          questTab = 'active';
          renderQuestModal();
        };
        acts.append(accBtn);
        card.append(head, desc, rewTxt, acts);
        list.append(card);
      }
    } else {
      if (compList.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'wp-empty';
        empty.textContent = tr('questNoCompleted');
        list.append(empty);
      }
      for (const q of compList) {
        const card = document.createElement('div');
        card.className = 'quest-card';
        const head = document.createElement('div');
        head.className = 'quest-card-head';
        head.textContent = `✓ ${settings.language === 'en' ? q.enTitle : q.title}`;
        const desc = document.createElement('div');
        desc.className = 'craft-cost';
        desc.textContent = settings.language === 'en' ? q.enDesc : q.desc;
        card.append(head, desc);
        list.append(card);
      }
    }

    body.append(list);
  }

  function openQuestModal(cultureFilter = null, fromModal = false) {
    if ((!state.playing && !fromModal) || state.dead || !state.started) return;
    questCultureFilter = cultureFilter;
    state.modalMode = 'quests';
    state.playing = false;
    state.keys.clear();
    state.mouseHeld = false;
    state.rmbHeld = false;
    resetMining();
    state.quests?.syncInventoryCounts?.(state.inventory);
    renderQuestModal();
    if (document.pointerLockElement === callbacks.canvas) document.exitPointerLock();
    callbacks.openDialog($('questDialog'));
  }

  function closeQuestModal(resume = true) {
    state.modalMode = null;
    if ($('questDialog')?.open) $('questDialog').close();
    if (resume && state.started && !state.dead) callbacks.enterPlay(true);
  }

  if ($('questClose')) $('questClose').onclick = () => closeQuestModal(true);
  if ($('questDialog')) {
    $('questDialog').addEventListener('cancel', (e) => {
      e.preventDefault();
      closeQuestModal(true);
    });
  }

  function renderNpcModal() {
    const body = $('npcBody');
    const titleEl = $('npcTitle');
    const npcSys = callbacks.getNpcSystem?.();
    if (!body || !activeNpc || !npcSys) return;
    tooltip.hide();
    body.innerHTML = '';

    const isEn = settings.language === 'en';
    const langKey = isEn ? 'en' : 'zh-Hant';
    titleEl.textContent = isEn ? activeNpc.enName : activeNpc.name;
    const qs = state.quests;
    const rep = qs?.getReputation?.(activeNpc.culture) ?? 0;
    const tier = qs?.getReputationTier?.(activeNpc.culture);
    const tierLabel = tier ? (isEn ? tier.enName : tier.name) : '';
    const cMeta = SETTLEMENT_CULTURES[activeNpc.culture];

    const metaRow = document.createElement('div');
    metaRow.className = 'npc-meta';
    const cBadge = document.createElement('span');
    cBadge.className = 'station-badge';
    cBadge.textContent = cMeta ? (isEn ? cMeta.enName : cMeta.name) : activeNpc.culture;
    const rBadge = document.createElement('span');
    rBadge.className = 'rep-pill';
    rBadge.textContent = tr('npcReputation', { rep, tier: tierLabel });
    metaRow.append(cBadge, rBadge);
    body.append(metaRow);

    if (qs) {
      const readyQuests = qs.getActiveList().filter(q => q.culture === activeNpc.culture && qs.isReadyToTurnIn(q.id));
      for (const rq of readyQuests) {
        const rqBtn = document.createElement('button');
        rqBtn.className = 'primary';
        rqBtn.style.marginTop = '0';
        rqBtn.style.marginBottom = '10px';
        rqBtn.textContent = `${tr('questTurnInBtn')}: ${isEn ? rq.enTitle : rq.title}`;
        rqBtn.onclick = () => {
          const res = qs.turnInQuest(rq.id, state.inventory, addItem);
          if (!res.ok) {
            show(res.reason === 'inventory_full' ? tr('invFull') : res.reason);
            return;
          }
          renderHotbar();
          callbacks.grantCodexAchievements?.(state.codex?.recordQuest?.());
          callbacks.resetMinimap();
          updateQuestTracker();
          callbacks.autosave(false);
          show(tr('questCompletedNotice', { title: isEn ? rq.enTitle : rq.title }));
          renderNpcModal();
        };
        body.append(rqBtn);
      }
    }

    if (npcView === 'shop') {
      const backBtn = document.createElement('button');
      backBtn.className = 'mini';
      backBtn.textContent = `← ${tr('npcTalkTitle')}`;
      backBtn.onclick = () => { npcView = 'talk'; renderNpcModal(); };
      body.append(backBtn);

      const trades = TRADES_BY_ROLE[activeNpc.role] || [];
      const list = document.createElement('div');
      list.className = 'npc-shop-list';
      for (const trd of trades) {
        const row = document.createElement('div');
        row.className = 'npc-trade-row';
        const info = document.createElement('div');
        info.className = 'npc-trade-info';
        info.style.display = 'flex';
        info.style.alignItems = 'center';
        info.style.gap = '8px';
        info.append(makeIcon(trd.reward[0], 22));
        const textCol = document.createElement('div');
        const title = document.createElement('strong');
        title.textContent = `${bName(trd.reward[0])} ×${trd.reward[1]}`;
        const costTxt = document.createElement('span');
        costTxt.className = 'craft-cost';
        costTxt.textContent = trd.cost.map(([cid, q]) => `${bName(cid)} ×${q}`).join(' + ')
          + (trd.minRep > 0 ? ` · ${tr('npcRepReq', { rep: trd.minRep })}` : '');
        textCol.append(title, costTxt);
        info.append(textCol);
        bindTooltip(info, trd.reward[0], null);

        const acts = document.createElement('div');
        acts.className = 'npc-trade-acts';
        for (const qty of [1, 5]) {
          const btn = document.createElement('button');
          btn.className = 'mini';
          btn.textContent = tr('npcBuyBtn', { qty });
          btn.disabled = rep < (trd.minRep || 0);
          btn.onclick = () => {
            const res = executeTrade(trd, state.inventory, addItem, removeItem, qty, rep);
            if (!res.ok) {
              if (res.reason === 'reputation_too_low') show(tr('tradeRepLow', { rep: trd.minRep }));
              else if (res.reason === 'inventory_full') show(tr('invFull'));
              else show(tr('tradeMissingItems'));
              return;
            }
            qs?.syncInventoryCounts?.(state.inventory);
            callbacks.grantCodexAchievements?.(state.codex?.recordTrade?.());
            renderHotbar();
            show(tr('tradeSuccess'));
            callbacks.autosave(false);
            renderNpcModal();
          };
          acts.append(btn);
        }
        row.append(info, acts);
        list.append(row);
      }
      body.append(list);
      return;
    }

    const tree = DIALOGUE_TREES[activeNpc.role] || DIALOGUE_TREES.builder;
    const node = tree.nodes[npcNodeId] || tree.nodes[tree.root];

    const dBox = document.createElement('div');
    dBox.className = 'npc-dialogue-box';
    dBox.textContent = node.text[langKey] || node.text['zh-Hant'];
    body.append(dBox);

    const choices = document.createElement('div');
    choices.className = 'npc-choices';
    for (const ch of (node.choices || [])) {
      const btn = document.createElement('button');
      btn.textContent = ch.label[langKey] || ch.label['zh-Hant'];
      btn.onclick = () => {
        if (ch.next) {
          npcNodeId = ch.next;
          renderNpcModal();
          return;
        }
        if (ch.action === 'open_shop') {
          npcView = 'shop';
          renderNpcModal();
        } else if (ch.action === 'open_quests') {
          const cul = activeNpc.culture;
          closeNpcModal(false);
          openQuestModal(cul, true);
        } else if (ch.action === 'heal') {
          npcSys.healPlayer(state, state.inventory, 0);
          renderVitals();
          show(tr('npcHealedNotice'));
        } else if (ch.action === 'repair') {
          const heldSlot = state.inventory[state.selected - 1];
          let targetSlot = heldSlot;
          let targetRes = repairGear(targetSlot, state.inventory, removeItem, 4);
          if (!targetRes.ok && (targetRes.reason === 'no_gear' || targetRes.reason === 'already_full')) {
            for (const ek of ['head', 'chest', 'legs', 'feet']) {
              const eqSlot = state.equipment?.[ek];
              if (eqSlot) {
                const tryEq = repairGear(eqSlot, state.inventory, removeItem, 4);
                if (tryEq.ok) {
                  targetSlot = eqSlot;
                  targetRes = tryEq;
                  break;
                }
              }
            }
          }
          if (targetRes.ok) {
            renderHotbar();
            renderVitals();
            show(tr('npcRepairedNotice', { name: bName(targetSlot.id) }));
            callbacks.autosave(false);
          } else {
            show(tr('npcRepairFail'));
          }
        } else if (ch.action === 'recruit_companion') {
          if (npcSys.companion && npcSys.companion.recruited) {
            show(tr('recruitAlready'));
            return;
          }
          const hasSeal = countItem(state.inventory, 1115) > 0;
          const res = npcSys.recruitCompanion({
            inventory: state.inventory,
            useSeal: hasSeal,
            coinCost: 12,
            free: state.mode === 'creative',
            pos: { x: state.player.pos.x + 1.5, y: state.player.pos.y, z: state.player.pos.z + 1.5 },
            dim: state.world.activeDim,
          });
          if (!res.ok) {
            show(tr('recruitFailCoins'));
            return;
          }
          renderHotbar();
          callbacks.resetMinimap();
          callbacks.grantCodexAchievements?.(state.codex?.recordCompanion?.());
          callbacks.autosave(false);
          show(tr('recruitSuccess'));
          closeNpcModal(false);
          openCompanionModal(res.companion, true);
        } else if (ch.action === 'open_companion') {
          closeNpcModal(false);
          openCompanionModal(npcSys.companion, true);
        } else {
          closeNpcModal(true);
        }
      };
      choices.append(btn);
    }
    body.append(choices);
  }

  function openNpcModal(npc) {
    if (!state.playing || state.dead || !npc) return;
    activeNpc = npc;
    npcNodeId = DIALOGUE_TREES[npc.role]?.root || 'greet';
    npcView = 'talk';
    state.modalMode = 'npc';
    state.playing = false;
    state.keys.clear();
    state.mouseHeld = false;
    state.rmbHeld = false;
    resetMining();
    state.quests?.syncInventoryCounts?.(state.inventory);
    renderNpcModal();
    if (document.pointerLockElement === callbacks.canvas) document.exitPointerLock();
    callbacks.openDialog($('npcDialog'));
  }

  function closeNpcModal(resume = true) {
    activeNpc = null;
    state.modalMode = null;
    tooltip.hide();
    if ($('npcDialog')?.open) $('npcDialog').close();
    if (resume && state.started && !state.dead) callbacks.enterPlay(true);
  }

  if ($('npcClose')) $('npcClose').onclick = () => closeNpcModal(true);
  if ($('npcDialog')) {
    $('npcDialog').addEventListener('cancel', (e) => {
      e.preventDefault();
      closeNpcModal(true);
    });
  }

  function renderCompanionModal() {
    const body = $('companionBody');
    const npcSys = callbacks.getNpcSystem?.();
    const comp = npcSys?.companion;
    if (!body || !comp || !comp.recruited) return;
    tooltip.hide();
    body.innerHTML = '';

    const isEn = settings.language === 'en';
    const topMeta = document.createElement('div');
    topMeta.className = 'npc-meta';
    const nm = document.createElement('strong');
    nm.textContent = `${isEn ? comp.enName : comp.name} · ${tr('companionHp', { hp: Math.round(comp.hp), max: comp.maxHp })}`;
    const topActs = document.createElement('div');
    topActs.className = 'npc-trade-acts';
    const healBtn = document.createElement('button');
    healBtn.className = 'mini';
    healBtn.textContent = tr('companionHealBtn');
    healBtn.disabled = comp.hp >= comp.maxHp;
    healBtn.onclick = () => {
      comp.hp = Math.min(comp.maxHp, comp.hp + 8);
      show(tr('companionHealed'));
      renderCompanionModal();
    };
    const disBtn = document.createElement('button');
    disBtn.className = 'mini';
    disBtn.textContent = tr('companionDismissBtn');
    disBtn.onclick = () => {
      for (const sk of ['weapon', 'armor', 'lantern']) {
        const s = comp.equipment?.[sk];
        if (s && s.id) {
          const rem = addItem(state.inventory, s.id, s.count || 1, s);
          if (rem > 0) callbacks.onOverflowDrop?.({ ...s, count: rem });
        }
      }
      for (const bs of (comp.backpack || [])) {
        if (bs && bs.id && bs.count > 0) {
          const rem = addItem(state.inventory, bs.id, bs.count, bs);
          if (rem > 0) callbacks.onOverflowDrop?.({ ...bs, count: rem });
        }
      }
      npcSys.companion = null;
      renderHotbar();
      callbacks.resetMinimap();
      callbacks.autosave(false);
      show(tr('companionDismissed'));
      closeCompanionModal(true);
    };
    topActs.append(healBtn, disBtn);
    topMeta.append(nm, topActs);
    body.append(topMeta);

    const sLbl = document.createElement('div');
    sLbl.className = 'inv-sep';
    sLbl.textContent = tr('companionStances');
    body.append(sLbl);

    const stanceGrid = document.createElement('div');
    stanceGrid.className = 'stance-grid';
    for (const st of COMPANION_STANCES) {
      const sb = document.createElement('button');
      sb.className = 'stance-btn' + (comp.stance === st ? ' active' : '');
      sb.textContent = tr(`stance_${st}`);
      sb.onclick = () => {
        npcSys.setCompanionStance(st);
        callbacks.autosave(false);
        renderCompanionModal();
      };
      stanceGrid.append(sb);
    }
    body.append(stanceGrid);

    const eLbl = document.createElement('div');
    eLbl.className = 'inv-sep';
    eLbl.textContent = tr('companionEquip');
    body.append(eLbl);

    const eqRow = document.createElement('div');
    eqRow.className = 'comp-equip-row';
    const slotLabels = { weapon: tr('companionWeapon'), armor: tr('companionArmor'), lantern: tr('companionLantern') };
    for (const sk of ['weapon', 'armor', 'lantern']) {
      const cur = comp.equipment?.[sk];
      const b = document.createElement('button');
      b.className = 'inv-slot';
      b.style.width = '54px';
      b.setAttribute('aria-label', cur ? bName(cur.id) : slotLabels[sk]);
      if (cur) {
        decorateSlot(b, cur, 24);
        b.onclick = () => {
          const res = npcSys.equipCompanionSlot(sk, null);
          if (res.ok && res.prev) {
            const rem = addItem(state.inventory, res.prev.id, res.prev.count || 1, res.prev);
            if (rem > 0) callbacks.onOverflowDrop?.({ ...res.prev, count: rem });
            renderHotbar();
            renderCompanionModal();
          }
        };
      } else {
        const sp = document.createElement('span');
        sp.className = 'equip-empty';
        sp.textContent = slotLabels[sk];
        b.append(sp);
      }
      eqRow.append(b);
    }
    body.append(eqRow);

    const qLbl = document.createElement('div');
    qLbl.className = 'inv-sep';
    qLbl.textContent = tr('companionQuickEquip');
    body.append(qLbl);

    const qRow = document.createElement('div');
    qRow.className = 'comp-equip-row';
    for (let i = 0; i < state.inventory.length; i++) {
      const s = state.inventory[i];
      if (!s) continue;
      const it = itemOf(s.id);
      let targetSlot = null;
      if (it?.cat === 'weapon') targetSlot = 'weapon';
      else if (it?.cat === 'armor') targetSlot = 'armor';
      else if (s.id === 1113 || s.id === B.Lantern || s.id === B.Torch) targetSlot = 'lantern';
      if (!targetSlot) continue;
      const qb = document.createElement('button');
      qb.className = 'mini';
      qb.textContent = bName(s.id);
      qb.onclick = () => {
        const one = s.count > 1 ? { ...s, count: 1 } : s;
        const res = npcSys.equipCompanionSlot(targetSlot, one);
        if (res.ok) {
          if (s.count > 1) s.count -= 1;
          else state.inventory[i] = null;
          if (res.prev) {
            const rem = addItem(state.inventory, res.prev.id, res.prev.count || 1, res.prev);
            if (rem > 0) callbacks.onOverflowDrop?.({ ...res.prev, count: rem });
          }
          renderHotbar();
          renderCompanionModal();
        }
      };
      qRow.append(qb);
    }
    body.append(qRow);

    const bHead = document.createElement('div');
    bHead.className = 'creative-org-head';
    const bLbl = document.createElement('div');
    bLbl.className = 'inv-sep';
    bLbl.textContent = tr('companionBag');
    const storeBtn = document.createElement('button');
    storeBtn.className = 'mini';
    storeBtn.textContent = tr('companionStoreHeld');
    storeBtn.onclick = () => {
      const held = state.inventory[state.selected - 1];
      if (!held) return;
      const rem = addItem(comp.backpack, held.id, held.count, held);
      if (rem < held.count) {
        if (rem <= 0) state.inventory[state.selected - 1] = null;
        else held.count = rem;
        renderHotbar();
        renderCompanionModal();
      } else {
        show(tr('invFull'));
      }
    };
    bHead.append(bLbl, storeBtn);
    body.append(bHead);

    const bagGrid = document.createElement('div');
    bagGrid.className = 'comp-bag-grid';
    for (let i = 0; i < 9; i++) {
      const bs = comp.backpack[i];
      const b = document.createElement('button');
      b.className = 'inv-slot';
      if (bs) {
        decorateSlot(b, bs, 24);
        b.onclick = () => {
          const rem = addItem(state.inventory, bs.id, bs.count || 1, bs);
          if (rem < (bs.count || 1)) {
            comp.backpack[i] = rem > 0 ? { ...bs, count: rem } : null;
            state.quests?.syncInventoryCounts?.(state.inventory);
            renderHotbar();
            renderCompanionModal();
          } else {
            show(tr('invFull'));
          }
        };
      }
      bagGrid.append(b);
    }
    body.append(bagGrid);
  }

  function openCompanionModal(comp = null, fromModal = false) {
    const npcSys = callbacks.getNpcSystem?.();
    const target = comp || npcSys?.companion;
    if ((!state.playing && !fromModal) || state.dead || !state.started || !target || !target.recruited) return;
    state.modalMode = 'companion';
    state.playing = false;
    state.keys.clear();
    state.mouseHeld = false;
    state.rmbHeld = false;
    resetMining();
    renderCompanionModal();
    if (document.pointerLockElement === callbacks.canvas) document.exitPointerLock();
    callbacks.openDialog($('companionDialog'));
  }

  function closeCompanionModal(resume = true) {
    state.modalMode = null;
    tooltip.hide();
    if ($('companionDialog')?.open) $('companionDialog').close();
    if (resume && state.started && !state.dead) callbacks.enterPlay(true);
  }

  if ($('companionClose')) $('companionClose').onclick = () => closeCompanionModal(true);
  if ($('companionDialog')) {
    $('companionDialog').addEventListener('cancel', (e) => {
      e.preventDefault();
      closeCompanionModal(true);
    });
  }

  let hoverMapCoords = null;
  let bigMapDragging = false;
  let bigMapDragStart = null;

  function applyCornerMapMode() {
    const wrap = $('mapWrap');
    const c = $('minimap');
    if (!wrap || !c) return;
    const mode = CORNER_MAP_MODES.includes(state.mapCornerMode) ? state.mapCornerMode : 'normal';
    state.mapCornerMode = mode;
    wrap.hidden = mode === 'hidden';
    const enlarged = mode === 'large' || mode === 'wide';
    wrap.classList.toggle('map-large', enlarged);
    const targetRes = enlarged ? 224 : 128;
    if (c.width !== targetRes || c.height !== targetRes) {
      c.width = targetRes;
      c.height = targetRes;
    }
    callbacks.resetMinimap?.();
  }

  function cycleCornerMap() {
    const curIdx = CORNER_MAP_MODES.indexOf(state.mapCornerMode || 'normal');
    state.mapCornerMode = CORNER_MAP_MODES[(curIdx + 1) % CORNER_MAP_MODES.length];
    applyCornerMapMode();
    const msgKey = state.mapCornerMode === 'hidden'
      ? 'mapHidden'
      : state.mapCornerMode === 'large'
        ? 'mapModeLarge'
        : state.mapCornerMode === 'wide'
          ? 'mapModeWide'
          : 'mapModeNormal';
    show(tr(msgKey));
  }

  function updateMapCoordsText() {
    const info = $('mapCoordsInfo');
    if (!info) return;
    const px = Math.floor(state.player.pos.x);
    const py = Math.floor(state.player.pos.y);
    const pz = Math.floor(state.player.pos.z);
    const dimLabel = tr(`dim_${state.world.activeDim || 'overworld'}`);
    let text = `${dimLabel} · ${px}, ${py}, ${pz}`;
    if (hoverMapCoords) {
      text += `  (${tr('mapHoverCoords', { x: hoverMapCoords.x, z: hoverMapCoords.z })})`;
    }
    info.textContent = text;
  }

  function renderBigMap(force = false) {
    const dlg = $('mapDialog');
    if (!dlg?.open) return;
    const rawIdx = Number.isInteger(state.bigMapZoomIdx) ? state.bigMapZoomIdx : 3;
    const zIdx = Math.max(0, Math.min(MAP_ZOOM_SPANS.length - 1, rawIdx));
    state.bigMapZoomIdx = zIdx;
    const span = MAP_ZOOM_SPANS[zIdx];
    const lbl = $('mapZoomLabel');
    if (lbl) lbl.textContent = `${span}m`;
    callbacks.renderBigMapCanvas?.(span, state.bigMapPanX || 0, state.bigMapPanZ || 0, force);
    updateMapCoordsText();
  }

  function mapZoomIn() {
    const cur = Number.isInteger(state.bigMapZoomIdx) ? state.bigMapZoomIdx : 3;
    state.bigMapZoomIdx = Math.max(0, cur - 1);
    renderBigMap(true);
  }

  function mapZoomOut() {
    const cur = Number.isInteger(state.bigMapZoomIdx) ? state.bigMapZoomIdx : 3;
    state.bigMapZoomIdx = Math.min(MAP_ZOOM_SPANS.length - 1, cur + 1);
    renderBigMap(true);
  }

  function mapRecenter() {
    state.bigMapPanX = 0;
    state.bigMapPanZ = 0;
    renderBigMap(true);
  }

  function openMapModal() {
    const dlg = $('mapDialog');
    if (!dlg || !state.started || state.dead) return;
    state.modalMode = 'map';
    state.playing = false;
    state.keys.clear();
    state.mouseHeld = false;
    state.rmbHeld = false;
    resetMining();
    state.bigMapPanX = 0;
    state.bigMapPanZ = 0;
    hoverMapCoords = null;
    if (document.pointerLockElement === callbacks.canvas) document.exitPointerLock();
    callbacks.openDialog(dlg);
    renderBigMap(true);
  }

  function closeMapModal(resume = true) {
    const dlg = $('mapDialog');
    state.modalMode = null;
    bigMapDragging = false;
    bigMapDragStart = null;
    $('bigMapCanvas')?.classList?.remove('dragging');
    if (dlg?.open) dlg.close();
    if (resume && state.started && !state.dead) callbacks.enterPlay(true);
  }

  const mapWrapEl = $('mapWrap');
  if (mapWrapEl) {
    mapWrapEl.addEventListener('mousedown', e => e.stopPropagation());
    mapWrapEl.addEventListener('click', () => {
      if (state.playing && !state.dead) openMapModal();
    });
    mapWrapEl.addEventListener('keydown', (e) => {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        if (state.playing && !state.dead) openMapModal();
      }
    });
  }
  if ($('mapClose')) $('mapClose').onclick = () => closeMapModal(true);
  if ($('mapZoomIn')) $('mapZoomIn').onclick = () => mapZoomIn();
  if ($('mapZoomOut')) $('mapZoomOut').onclick = () => mapZoomOut();
  if ($('mapCenterBtn')) $('mapCenterBtn').onclick = () => mapRecenter();
  if ($('mapToggleCornerBtn')) $('mapToggleCornerBtn').onclick = () => cycleCornerMap();
  if ($('mapOpenWpBtn')) {
    $('mapOpenWpBtn').onclick = () => {
      closeMapModal(false);
      openWpDialog(true);
    };
  }
  if ($('mapBeaconBtn')) {
    $('mapBeaconBtn').onclick = () => callbacks.toggleBeacons?.();
  }
  const mapDlgEl = $('mapDialog');
  if (mapDlgEl) {
    mapDlgEl.addEventListener('cancel', (e) => {
      e.preventDefault();
      closeMapModal(true);
    });
  }
  const bigMapEl = $('bigMapCanvas');
  if (bigMapEl) {
    bigMapEl.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      bigMapDragging = true;
      bigMapDragStart = { x: e.clientX, y: e.clientY, panX: state.bigMapPanX || 0, panZ: state.bigMapPanZ || 0 };
      bigMapEl.classList.add('dragging');
      bigMapEl.setPointerCapture?.(e.pointerId);
    });
    bigMapEl.addEventListener('pointermove', (e) => {
      const rect = bigMapEl.getBoundingClientRect();
      const rawIdx = Number.isInteger(state.bigMapZoomIdx) ? state.bigMapZoomIdx : 3;
      const span = MAP_ZOOM_SPANS[Math.max(0, Math.min(MAP_ZOOM_SPANS.length - 1, rawIdx))];
      if (rect.width > 0 && rect.height > 0) {
        const cx = state.player.pos.x + (state.bigMapPanX || 0);
        const cz = state.player.pos.z + (state.bigMapPanZ || 0);
        hoverMapCoords = {
          x: Math.floor(cx + ((e.clientX - rect.left) / rect.width - 0.5) * span),
          z: Math.floor(cz + ((e.clientY - rect.top) / rect.height - 0.5) * span),
        };
      }
      if (bigMapDragging && bigMapDragStart && rect.width > 0) {
        const dx = (e.clientX - bigMapDragStart.x) * (span / rect.width);
        const dy = (e.clientY - bigMapDragStart.y) * (span / rect.height);
        state.bigMapPanX = bigMapDragStart.panX - dx;
        state.bigMapPanZ = bigMapDragStart.panZ - dy;
        renderBigMap(true);
      } else if ($('mapDialog')?.open) {
        updateMapCoordsText();
      }
    });
    const endDrag = () => {
      bigMapDragging = false;
      bigMapDragStart = null;
      bigMapEl.classList.remove('dragging');
    };
    bigMapEl.addEventListener('pointerup', endDrag);
    bigMapEl.addEventListener('pointercancel', endDrag);
    bigMapEl.addEventListener('pointerleave', () => {
      if (!bigMapDragging) {
        hoverMapCoords = null;
        if ($('mapDialog')?.open) updateMapCoordsText();
      }
    });
    bigMapEl.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (e.deltaY < 0) mapZoomIn();
      else mapZoomOut();
    }, { passive: false });
  }

  const BOSS_BAR_GRADIENTS = Object.freeze({
    sylvan_heartwarden: 'linear-gradient(90deg, #2d8a4e, #9de065)',
    abyssal_leviathan: 'linear-gradient(90deg, #1b5d8a, #48f0f8)',
    ignis_forge_lord: 'linear-gradient(90deg, #b82914, #ff9d2e)',
    astral_weaver: 'linear-gradient(90deg, #5e35b1, #48f8ff)',
    aether_archon: 'linear-gradient(90deg, #3b8ea5, #ffe27a)',
    crystal_monarch: 'linear-gradient(90deg, #268c9a, #b8fffc)',
    obsidian_colossus: 'linear-gradient(90deg, #3c1e4a, #e84b2c)',
  });

  function updateBossBar(boss) {
    const bar = $('bossBar');
    if (!bar) return;
    if (!boss || boss.dead) {
      if (lastBossBarSig !== 'hidden') {
        lastBossBarSig = 'hidden';
        bar.hidden = true;
      }
      return;
    }
    let cue = '';
    if (boss.overheated) cue = tr('bossOverheated');
    else if (boss.shielded && Array.isArray(boss.anchors)) {
      const left = boss.anchors.filter(a => a.alive).length;
      if (left > 0) cue = tr('bossShielded', { left });
    } else if (boss.stunTimer > 0) {
      cue = tr('bossStunned');
    } else if ((boss.telegraphTimer || 0) > 0 && boss.telegraphKind) {
      const atkKey = `bossAtk_${boss.telegraphKind}`;
      const atkTxt = tr(atkKey);
      if (atkTxt !== atkKey) cue = `⚠ ${atkTxt}`;
    }
    const hpCeil = Math.ceil(boss.hp);
    const phase = boss.phase || 1;
    const maxPh = boss.maxPhases || 2;
    const sig = `${boss.id}|${hpCeil}/${boss.maxHp}|${phase}/${maxPh}|${cue}|${settings.language}`;
    if (sig === lastBossBarSig) return;
    lastBossBarSig = sig;
    bar.hidden = false;
    $('bossName').textContent = tr(`boss_${boss.id}`);
    const hpTxt = $('bossHpText');
    if (hpTxt) hpTxt.textContent = `${hpCeil} / ${boss.maxHp}`;
    $('bossPhase').textContent = tr('bossPhase', { phase, max: maxPh });
    const pct = Math.max(0, Math.min(100, (boss.hp / Math.max(1, boss.maxHp)) * 100));
    const fill = $('bossHpFill');
    fill.style.width = `${pct.toFixed(1)}%`;
    fill.style.background = BOSS_BAR_GRADIENTS[boss.id] || 'linear-gradient(90deg,#c93b3b,#e88d4f)';
    const st = $('bossStatus');
    st.hidden = !cue;
    st.textContent = cue;
  }

  let codexTab = 'summary';
  let codexAchCat = 'all';

  function buildCodexGuideBox(cx, isEn) {
    const recs = cx.getNextRecommended ? cx.getNextRecommended(3) : [];
    if (!recs.length) return null;
    const box = document.createElement('div');
    box.className = 'codex-guide-box';
    const title = document.createElement('div');
    title.className = 'codex-guide-title';
    title.textContent = tr('codexGuideTitle');
    const list = document.createElement('div');
    list.className = 'codex-guide-list';
    for (const { def, prog } of recs) {
      const card = document.createElement('div');
      card.className = 'codex-guide-card';
      const top = document.createElement('div');
      top.className = 'codex-card-head';
      const st = document.createElement('strong');
      st.textContent = isEn ? def.enName : def.name;
      const stg = document.createElement('span');
      const sNum = def.stage || 1;
      stg.className = `codex-stage-tag s${sNum}`;
      stg.textContent = tr('codexStageLabel', { n: sNum });
      top.append(st, stg);
      const hint = document.createElement('div');
      hint.className = 'codex-hint';
      hint.textContent = `${isEn ? def.enHint : def.hint} (${prog.cur}/${prog.max})`;
      card.append(top, hint);
      list.append(card);
    }
    box.append(title, list);
    return box;
  }

  function renderCodexModal() {
    const body = $('codexBody');
    const cx = state.codex;
    if (!body || !cx) return;
    const isEn = settings.language === 'en';
    body.innerHTML = '';

    const tabs = document.createElement('div');
    tabs.className = 'craft-tabs';
    for (const [tid, lbl] of [
      ['summary', tr('codexTabSummary')],
      ['ach', tr('codexTabAch')],
      ['fish', tr('codexTabFish')],
      ['fest', tr('codexTabFest')],
    ]) {
      const tb = document.createElement('button');
      tb.type = 'button';
      tb.className = 'tab-btn' + (codexTab === tid ? ' active' : '');
      tb.textContent = lbl;
      tb.onclick = () => { codexTab = tid; renderCodexModal(); };
      tabs.append(tb);
    }
    body.append(tabs);

    const sum = cx.getSummary();
    if (codexTab === 'summary') {
      const stats = document.createElement('div');
      stats.className = 'codex-stats';
      for (const line of [
        `${tr('codexBiomes')}: ${sum.biomes}/${sum.biomesTotal}`,
        `${tr('codexDims')}: ${sum.dimensions}/${sum.dimensionsTotal}`,
        `${tr('codexBlocks')}: ${sum.blocks}/${sum.blocksTotal}`,
        `${tr('codexMobs')}: ${sum.mobs}/${sum.mobsTotal}`,
        `${tr('codexBosses')}: ${sum.bosses}/${sum.bossesTotal}`,
        `${tr('codexFishCount')}: ${sum.fish ?? 0}/${sum.fishTotal ?? FISH_SPECIES.length}`,
        `${tr('codexAchCount')}: ${sum.achievements}/${sum.achievementsTotal}`,
      ]) {
        const sp = document.createElement('span');
        sp.className = 'rep-pill';
        sp.textContent = line;
        stats.append(sp);
      }
      body.append(stats);
      const guideBox = buildCodexGuideBox(cx, isEn);
      if (guideBox) body.append(guideBox);
      const grid = document.createElement('div');
      grid.className = 'codex-grid';
      for (const [lbl, cnt] of [
        [tr('codexStatMined'), cx.counters.blocksBroken || 0],
        [tr('codexStatPlaced'), cx.counters.blocksPlaced || 0],
        [tr('codexStatTorches'), cx.counters.torchesPlaced || 0],
        [tr('codexStatCrafted'), cx.counters.itemsCrafted || 0],
        [tr('codexStatSmelts'), cx.counters.smeltsDone || 0],
        [tr('codexStatDefeated'), cx.counters.mobsDefeated || 0],
        [tr('codexStatHarvest'), cx.counters.cropsHarvested || 0],
        [tr('codexStatEnchants'), cx.counters.enchantsDone || 0],
        [tr('codexStatRelics'), cx.counters.relicUses || 0],
        [tr('codexStatVehicles'), cx.counters.vehiclesBuilt || 0],
        [tr('codexStatDishes'), cx.counters.dishesCooked || 0],
        [tr('codexStatTrades'), cx.counters.tradesDone || 0],
        [tr('codexStatQuests'), cx.counters.questsCompleted || 0],
        [tr('codexStatCasts'), cx.counters.fishCasts || 0],
        [tr('codexStatFish'), cx.counters.fishCaught || 0],
        [tr('codexStatTreasures'), cx.counters.treasuresFished || 0],
      ]) {
        const card = document.createElement('div');
        card.className = 'codex-card unlocked';
        const stEl = document.createElement('strong');
        stEl.textContent = lbl;
        const val = document.createElement('span');
        val.textContent = String(cnt);
        card.append(stEl, val);
        grid.append(card);
      }
      body.append(grid);
    } else if (codexTab === 'ach') {
      const totalXp = ACHIEVEMENT_DEFS.reduce((s, a) => s + (cx.unlocked.has(a.id) ? a.xpReward : 0), 0);
      const maxXp = ACHIEVEMENT_DEFS.reduce((s, a) => s + a.xpReward, 0);
      const pctAll = Math.round((sum.achievements / Math.max(1, sum.achievementsTotal)) * 100);

      const hero = document.createElement('div');
      hero.className = 'codex-ach-hero';
      const heroTop = document.createElement('div');
      heroTop.className = 'codex-ach-hero-top';
      const heroTitle = document.createElement('strong');
      heroTitle.textContent = `${tr('codexAchCount')}: ${sum.achievements} / ${sum.achievementsTotal} (${pctAll}%)`;
      const heroXp = document.createElement('span');
      heroXp.className = 'codex-xp-tag';
      heroXp.textContent = `${totalXp} / ${maxXp} XP`;
      heroTop.append(heroTitle, heroXp);
      const hBar = document.createElement('div');
      hBar.className = 'codex-prog-bar';
      const hFill = document.createElement('div');
      hFill.className = 'codex-prog-fill';
      hFill.style.width = `${pctAll}%`;
      hBar.append(hFill);
      hero.append(heroTop, hBar);
      body.append(hero);

      const guideBox = buildCodexGuideBox(cx, isEn);
      if (guideBox) body.append(guideBox);

      const catBar = document.createElement('div');
      catBar.className = 'codex-cat-bar';
      const cats = [{ id: 'all', name: tr('codexCatAll'), enName: 'All' }, ...ACHIEVEMENT_CATEGORIES];
      for (const cat of cats) {
        const subset = cat.id === 'all' ? ACHIEVEMENT_DEFS : ACHIEVEMENT_DEFS.filter(a => a.cat === cat.id);
        const doneCnt = subset.filter(a => cx.unlocked.has(a.id)).length;
        const cb = document.createElement('button');
        cb.type = 'button';
        cb.className = 'codex-cat-btn' + (codexAchCat === cat.id ? ' active' : '');
        cb.textContent = `${isEn ? cat.enName : cat.name} (${doneCnt}/${subset.length})`;
        cb.onclick = () => { codexAchCat = cat.id; renderCodexModal(); };
        catBar.append(cb);
      }
      body.append(catBar);

      const filtered = codexAchCat === 'all' ? ACHIEVEMENT_DEFS : ACHIEVEMENT_DEFS.filter(a => a.cat === codexAchCat);
      const grid = document.createElement('div');
      grid.className = 'codex-grid';
      for (const a of filtered) {
        const prog = cx.getAchievementProgress(a);
        const card = document.createElement('div');
        card.className = 'codex-card' + (prog.done ? ' unlocked' : '');

        const head = document.createElement('div');
        head.className = 'codex-card-head';
        const stEl = document.createElement('strong');
        stEl.textContent = `${prog.done ? '✓ ' : '○ '}${isEn ? a.enName : a.name}`;
        const tagWrap = document.createElement('span');
        tagWrap.style.display = 'inline-flex';
        tagWrap.style.gap = '4px';
        tagWrap.style.alignItems = 'center';
        const sNum = a.stage || 1;
        const stg = document.createElement('span');
        stg.className = `codex-stage-tag s${sNum}`;
        stg.textContent = tr('codexStageLabel', { n: sNum });
        const xpTag = document.createElement('span');
        xpTag.className = 'codex-xp-tag';
        xpTag.textContent = `+${a.xpReward} XP`;
        tagWrap.append(stg, xpTag);
        head.append(stEl, tagWrap);

        const dEl = document.createElement('div');
        dEl.className = 'codex-card-desc';
        dEl.textContent = isEn ? a.enDesc : a.desc;

        const pWrap = document.createElement('div');
        pWrap.className = 'codex-prog-wrap';
        const pBar = document.createElement('div');
        pBar.className = 'codex-prog-bar';
        const pFill = document.createElement('div');
        pFill.className = 'codex-prog-fill';
        pFill.style.width = `${prog.pct}%`;
        pBar.append(pFill);
        const pTxt = document.createElement('span');
        pTxt.className = 'codex-prog-txt';
        pTxt.textContent = prog.done ? tr('codexAchDone') : `${prog.cur} / ${prog.max}`;
        pWrap.append(pBar, pTxt);

        card.append(head, dEl, pWrap);
        const hintTxt = isEn ? a.enHint : a.hint;
        if (hintTxt) {
          const hEl = document.createElement('div');
          hEl.className = 'codex-hint';
          hEl.textContent = `💡 ${hintTxt}`;
          card.append(hEl);
        }
        grid.append(card);
      }
      body.append(grid);
    } else if (codexTab === 'fish') {
      const fCount = cx.fishSpecies?.size || 0;
      const fTotal = FISH_SPECIES.length;
      const fPct = Math.round((fCount / Math.max(1, fTotal)) * 100);
      const hero = document.createElement('div');
      hero.className = 'codex-ach-hero';
      const heroTop = document.createElement('div');
      heroTop.className = 'codex-ach-hero-top';
      const heroTitle = document.createElement('strong');
      heroTitle.textContent = `${tr('codexTabFish')}: ${fCount} / ${fTotal} (${fPct}%)`;
      const tTag = document.createElement('span');
      tTag.className = 'codex-xp-tag';
      tTag.textContent = `${tr('codexStatTreasures')}: ${cx.counters.treasuresFished || 0}`;
      heroTop.append(heroTitle, tTag);
      const hBar = document.createElement('div');
      hBar.className = 'codex-prog-bar';
      const hFill = document.createElement('div');
      hFill.className = 'codex-prog-fill';
      hFill.style.width = `${fPct}%`;
      hBar.append(hFill);
      hero.append(heroTop, hBar);
      body.append(hero);

      const grid = document.createElement('div');
      grid.className = 'fish-codex-grid';
      for (const sp of FISH_SPECIES) {
        const caught = Boolean(cx.fishSpecies?.has(sp.id));
        const rar = FISH_RARITIES[sp.rarity] || FISH_RARITIES.common;
        const card = document.createElement('div');
        card.className = 'fish-card ' + (caught ? 'caught' : 'locked');
        card.dataset.entryId = String(sp.itemId);
        card.append(makeIcon(sp.itemId, 34));
        const meta = document.createElement('div');
        meta.className = 'fish-meta';
        const nm = document.createElement('strong');
        nm.textContent = isEn ? sp.enName : sp.name;
        const rTag = document.createElement('span');
        rTag.className = 'fish-rarity';
        rTag.style.color = rar.color;
        rTag.textContent = isEn ? rar.enName : rar.name;
        nm.append(rTag);
        const hab = document.createElement('div');
        hab.textContent = isEn ? sp.enHabitat : sp.habitat;
        const rec = document.createElement('div');
        const best = cx.fishBestCm?.[sp.id];
        rec.textContent = caught && best ? tr('codexFishBest', { cm: best }) : tr('codexFishUndiscovered');
        meta.append(nm, hab, rec);
        card.append(meta);
        card.style.cursor = 'pointer';
        bindTooltip(card, sp.itemId, null);
        card.onclick = () => openJeiModal(sp.itemId, 'all', true);
        grid.append(card);
      }
      body.append(grid);
    } else {
      const grid = document.createElement('div');
      grid.className = 'codex-grid';
      const activeFest = callbacks.getActiveFestival?.() || null;
      for (const f of SEASONAL_FESTIVALS) {
        const isNow = activeFest?.id === f.id;
        const card = document.createElement('div');
        card.className = 'codex-card' + (isNow ? ' unlocked' : '');
        const stEl = document.createElement('strong');
        stEl.textContent = `${isNow ? '★ ' : ''}${isEn ? f.enName : f.name}`;
        const dEl = document.createElement('div');
        dEl.className = 'codex-card-desc';
        dEl.textContent = isEn ? f.enDesc : f.desc;
        card.append(stEl, dEl);
        grid.append(card);
      }
      body.append(grid);
    }
  }

  function openCodexModal(initialTab = null) {
    const dlg = $('codexDialog');
    if (!dlg) return;
    if (initialTab && ['summary', 'ach', 'fish', 'fest'].includes(initialTab)) {
      codexTab = initialTab;
    }
    state.modalMode = 'codex';
    state.playing = false;
    state.keys.clear();
    state.mouseHeld = false;
    state.rmbHeld = false;
    resetMining();
    renderCodexModal();
    if (document.pointerLockElement === callbacks.canvas) document.exitPointerLock();
    callbacks.openDialog(dlg);
  }

  function closeCodexModal(resume = true) {
    state.modalMode = null;
    tooltip.hide();
    if ($('codexDialog')?.open) $('codexDialog').close();
    if (resume && state.started && !state.dead) callbacks.enterPlay(true);
  }

  let _lastFishSig = '';
  function updateFishingHud(fState) {
    const el = $('fishingHud');
    if (!el) return;
    if (!fState || (fState.state === 'idle' && !fState.banner)) {
      if (!el.hidden) el.hidden = true;
      _lastFishSig = '';
      return;
    }
    const isEn = settings.language === 'en';
    el.hidden = false;
    el.classList.toggle('bite', fState.state === 'bite');
    if (fState.state === 'reeling' && fState.reeling) {
      const r = fState.reeling;
      const sig = `reel:${r.speciesId}:${r.hasTreasure}:${r.treasureGot}`;
      if (_lastFishSig !== sig) {
        _lastFishSig = sig;
        el.innerHTML = '';
        const title = document.createElement('div');
        title.className = 'fishing-title';
        const dot = document.createElement('span');
        dot.className = 'rarity-dot';
        dot.style.background = r.rarityColor || '#72e8ff';
        const txt = document.createElement('span');
        txt.textContent = isEn ? r.enName : r.name;
        title.append(dot, txt);
        const row = document.createElement('div');
        row.className = 'fishing-track-row';
        const track = document.createElement('div');
        track.className = 'fishing-track';
        const bar = document.createElement('div');
        bar.className = 'fishing-bar';
        bar.dataset.role = 'bar';
        const fish = document.createElement('div');
        fish.className = 'fishing-fish';
        fish.dataset.role = 'fish';
        track.append(bar, fish);
        if (r.hasTreasure) {
          const chest = document.createElement('div');
          chest.className = 'fishing-treasure';
          chest.dataset.role = 'treasure';
          chest.style.bottom = `${Math.round(r.treasurePos * 100)}%`;
          track.append(chest);
        }
        const progCol = document.createElement('div');
        progCol.className = 'fishing-prog-col';
        const progFill = document.createElement('div');
        progFill.className = 'fishing-prog-fill';
        progFill.dataset.role = 'prog';
        progCol.append(progFill);
        row.append(track, progCol);
        const sub = document.createElement('div');
        sub.className = 'fishing-sub';
        sub.textContent = tr('fishReelHint');
        el.append(title, row, sub);
      }
      const bar = el.querySelector('[data-role="bar"]');
      const fish = el.querySelector('[data-role="fish"]');
      const prog = el.querySelector('[data-role="prog"]');
      const chest = el.querySelector('[data-role="treasure"]');
      if (bar) {
        bar.style.bottom = `${(r.barPos * 100).toFixed(1)}%`;
        bar.style.height = `${(r.barSize * 100).toFixed(1)}%`;
      }
      if (fish) fish.style.bottom = `${(r.fishPos * 100).toFixed(1)}%`;
      if (prog) prog.style.height = `${Math.round(r.progress * 100)}%`;
      if (chest) chest.style.opacity = r.treasureGot ? '0.2' : '1';
      return;
    }
    if (fState.state === 'bite') {
      const sig = 'bite';
      if (_lastFishSig !== sig) {
        _lastFishSig = sig;
        el.innerHTML = '';
        const title = document.createElement('div');
        title.className = 'fishing-title';
        title.textContent = `❗ ${tr('fishBitePrompt')}`;
        el.append(title);
      }
      return;
    }
    if (fState.state === 'waiting' || fState.state === 'casting') {
      const sig = `wait:${fState.usedBait}`;
      if (_lastFishSig !== sig) {
        _lastFishSig = sig;
        el.innerHTML = '';
        const sub = document.createElement('div');
        sub.className = 'fishing-sub';
        sub.textContent = tr(fState.usedBait ? 'fishCastWaitingBait' : 'fishCastWaiting');
        el.append(sub);
      }
      return;
    }
    if (fState.banner) {
      const b = fState.banner;
      const sig = `ban:${b.speciesId}:${b.sizeCm}`;
      if (_lastFishSig !== sig) {
        _lastFishSig = sig;
        el.innerHTML = '';
        const ban = document.createElement('div');
        ban.className = 'fishing-banner';
        ban.append(makeIcon(b.itemId, 28));
        const info = document.createElement('div');
        info.textContent = tr('fishCaughtMsg', { name: isEn ? b.enName : b.name, cm: b.sizeCm });
        ban.append(info);
        el.append(ban);
      }
    }
  }

  if ($('codexClose')) $('codexClose').onclick = () => closeCodexModal(true);
  if ($('codexDialog')) {
    $('codexDialog').addEventListener('cancel', (e) => {
      e.preventDefault();
      closeCodexModal(true);
    });
  }

  function updateXpAndBuffs() {
    const isSurv = state.mode === 'survival';
    const lv = isSurv ? Math.max(0, Math.floor(Number(state.xpLevel) || 0)) : 0;
    const pctStr = isSurv
      ? Math.max(0, Math.min(100, ((state.xp || 0) / Math.max(1, xpForNextLevel(lv))) * 100)).toFixed(1)
      : '0';
    const items = [];
    if (state.buffs) {
      const nowSec = performance.now() / 1000;
      for (const [k, lbl] of [
        ['hasteUntil', tr('buffHaste')],
        ['swiftUntil', tr('buffSwift')],
        ['strengthUntil', tr('buffStrength')],
        ['regenUntil', tr('buffRegen')],
        ['lotusUntil', tr('buffLotus')],
      ]) {
        const left = Math.ceil((state.buffs[k] || 0) - nowSec);
        if (left > 0) items.push(`${lbl} ${left}s`);
      }
      if ((state.prismAegisUntil || 0) > nowSec) {
        items.push(`${tr('buffAegis')} ${Math.ceil(state.prismAegisUntil - nowSec)}s`);
      }
    }
    const sig = `${state.mode}|${lv}|${pctStr}|${items.join('|')}`;
    if (sig === lastXpBuffSig) return;
    lastXpBuffSig = sig;
    const xb = $('xpBar');
    if (xb) {
      xb.hidden = !isSurv;
      if (isSurv) {
        const lvEl = $('xpLevelText');
        const fillEl = $('xpFill');
        if (lvEl) lvEl.textContent = String(lv);
        if (fillEl) fillEl.style.width = `${pctStr}%`;
      }
    }
    const bb = $('buffBar');
    if (bb && state.buffs) {
      bb.hidden = items.length === 0;
      bb.innerHTML = '';
      for (const txt of items) {
        const ch = document.createElement('div');
        ch.className = 'buff-chip';
        ch.textContent = txt;
        bb.append(ch);
      }
    }
  }

  let hitMarkerTimer = null;
  let hurtFlashTimer = null;

  function flashHitMarker(kind = 'hit') {
    const el = $('hitMarker');
    if (!el) return;
    el.dataset.kind = kind || 'hit';
    el.classList.remove('on');
    // Force reflow so rapid hits restart the scale pop cleanly.
    void el.offsetWidth;
    el.classList.add('on');
    if (hitMarkerTimer) clearTimeout(hitMarkerTimer);
    hitMarkerTimer = setTimeout(() => {
      el.classList.remove('on');
      hitMarkerTimer = null;
    }, kind === 'kill' || kind === 'crit' ? 160 : 120);
  }

  function flashHurt(intensity = 0.7) {
    const el = $('hurtFlash');
    if (!el) return;
    const alpha = Math.max(0.28, Math.min(0.88, Number(intensity) || 0.6));
    el.style.setProperty('--hurt-alpha', alpha.toFixed(2));
    el.classList.add('on');
    if (hurtFlashTimer) clearTimeout(hurtFlashTimer);
    hurtFlashTimer = setTimeout(() => {
      el.classList.remove('on');
      hurtFlashTimer = null;
    }, 240);
  }

  function updateRelicHud() {
    const el = $('relicSkillHud');
    if (!el) return;
    const found = findEquippedRelic(state);
    if (!found || !state.playing) {
      if (lastRelicSig !== 'hidden') {
        lastRelicSig = 'hidden';
        el.hidden = true;
      }
      return;
    }
    const selSlot = state.mode === 'survival' ? state.inventory?.[Math.max(0, (state.selected || 1) - 1)] : null;
    const selId = state.mode === 'survival' ? (selSlot?.id || 0) : (state.hotbar?.[Math.max(0, (state.selected || 1) - 1)] || 0);
    const isHeld = selId === found.itemId;
    const cd = Math.ceil(state.relics?.getCooldown?.(found.skill.id) || 0);
    const sig = `${found.skill.id}|${cd}|${isHeld ? 1 : 0}|${settings.language}`;
    if (sig === lastRelicSig) return;
    lastRelicSig = sig;
    el.hidden = false;
    const nm = settings.language === 'en' ? found.skill.enName : found.skill.name;
    const tag = isHeld ? (settings.language === 'en' ? '[RMB/X]' : '[右鍵/X]') : '[X]';
    el.textContent = cd > 0 ? `${tag} ${nm} (${cd}s)` : `${tag} ${nm}`;
  }

  function updateFestivalBadge(fest) {
    const el = $('festivalBadge');
    if (!el) return;
    const sig = !fest ? 'hidden' : `${fest.id}|${settings.language}`;
    if (sig === lastFestSig) return;
    lastFestSig = sig;
    if (!fest) {
      el.hidden = true;
      return;
    }
    el.hidden = false;
    el.textContent = `★ ${settings.language === 'en' ? fest.enName : fest.name}`;
  }

  function updateEventBanner(evInfo) {
    const el = $('eventBanner');
    if (!el) return;
    const sig = (!evInfo || !state.playing)
      ? 'hidden'
      : `${evInfo.id || evInfo.name}|${evInfo.remaining}|${evInfo.color || ''}|${settings.language}`;
    if (sig === lastEventSig) return;
    lastEventSig = sig;
    if (!evInfo || !state.playing) {
      el.hidden = true;
      return;
    }
    el.hidden = false;
    el.style.borderColor = `${evInfo.color || '#ffd26b'}88`;
    const mins = Math.floor(evInfo.remaining / 60);
    const secs = String(evInfo.remaining % 60).padStart(2, '0');
    const nm = settings.language === 'en' ? evInfo.enName : evInfo.name;
    const ds = settings.language === 'en' ? evInfo.enDesc : evInfo.desc;
    el.innerHTML = '';
    const dot = document.createElement('span');
    dot.className = 'event-banner-dot';
    dot.style.background = evInfo.color || '#ffd26b';
    const title = document.createElement('strong');
    title.textContent = nm;
    const desc = document.createElement('span');
    desc.textContent = ds;
    const tm = document.createElement('span');
    tm.className = 'event-banner-time';
    tm.textContent = `${mins}:${secs}`;
    el.append(dot, title, desc, tm);
  }

  function showAchievementToast(ach) {
    if (!ach) return;
    const nm = settings.language === 'en' ? ach.enName : ach.name;
    show(tr('achievementUnlocked', { name: nm, xp: ach.xpReward || 0 }));
  }

  // ---- v3.4 遊戲內 JEI 配方與用途查詢系統 ----
  const JEI_BOOKMARK_KEY = 'atw.jei.bookmarks.v1';
  let jeiHistory = [];
  let jeiHistIdx = -1;
  let jeiOpenedStandalone = false;
  let jeiCurId = 0;
  let jeiCurMode = 'all';
  let jeiSideCat = 'all';
  let jeiSideQuery = '';
  let jeiShowAllUses = false;
  let jeiBookmarks = (() => {
    try {
      const raw = globalThis.localStorage?.getItem(JEI_BOOKMARK_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter(n => Number.isInteger(n) && n > 0).slice(0, 48) : [];
    } catch {
      return [];
    }
  })();

  function saveJeiBookmarks() {
    try {
      globalThis.localStorage?.setItem(JEI_BOOKMARK_KEY, JSON.stringify(jeiBookmarks));
    } catch {}
  }

  function toggleJeiBookmark(id) {
    const numId = Number(id);
    if (!numId || numId <= 0) return false;
    const idx = jeiBookmarks.indexOf(numId);
    if (idx >= 0) {
      jeiBookmarks.splice(idx, 1);
      show(tr('jeiUnbookmarkedNotice', { name: bName(numId) }));
    } else {
      jeiBookmarks.unshift(numId);
      if (jeiBookmarks.length > 48) jeiBookmarks.pop();
      show(tr('jeiBookmarkedNotice', { name: bName(numId) }));
    }
    saveJeiBookmarks();
    if ($('jeiDialog')?.open) {
      renderJeiBookmarks();
      if (jeiCurId === numId) {
        const bmBtn = $('jeiHero')?.querySelector('[data-jei-bm-btn="1"]');
        if (bmBtn) {
          const active = jeiBookmarks.includes(numId);
          bmBtn.classList.toggle('bookmarked', active);
          bmBtn.textContent = tr(active ? 'jeiBookmarkedBtn' : 'jeiBookmarkBtn');
        }
      }
    }
    return true;
  }

  function jeiStationLabel(st) {
    if (st === 'artisan') return tr('stationArtisan');
    if (st === 'kiln') return tr('stationKiln');
    if (st === 'cauldron') return tr('stationCauldron');
    return tr('stationHand');
  }

  function makeJeiSlot(entryId, qty = 1, isOut = false) {
    const slot = document.createElement('div');
    slot.className = 'jei-slot' + (isOut ? ' out' : '') + (entryId ? ' clickable' : '');
    if (!entryId) return slot;
    slot.append(makeIcon(entryId, isOut ? 32 : 28));
    if (qty > 1) {
      const cnt = document.createElement('span');
      cnt.className = 'cnt';
      cnt.textContent = String(qty);
      slot.append(cnt);
    }
    bindTooltip(slot, entryId, null);
    slot.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      openJeiModal(entryId, 'all', true);
    });
    slot.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();
      openJeiModal(entryId, 'uses', true);
    });
    return slot;
  }

  function makeJeiChip(entryId, suffix = '', extraCls = '') {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'jei-chip' + (extraCls ? ` ${extraCls}` : '');
    chip.append(makeIcon(entryId, 16));
    const lbl = document.createElement('span');
    lbl.textContent = `${bName(entryId)}${suffix}`;
    chip.append(lbl);
    bindTooltip(chip, entryId, null);
    chip.addEventListener('click', (e) => {
      e.preventDefault();
      openJeiModal(entryId, 'all', true);
    });
    chip.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      openJeiModal(entryId, 'uses', true);
    });
    return chip;
  }

  function makeStaticTag(text) {
    const sp = document.createElement('span');
    sp.className = 'jei-chip tag-only';
    sp.textContent = text;
    return sp;
  }

  function makeJeiKilnCard(inId, outId, qty, timeSec) {
    const card = document.createElement('div');
    card.className = 'jei-rcard';
    const head = document.createElement('div');
    head.className = 'jei-rc-head';
    const title = document.createElement('div');
    title.className = 'jei-rc-title';
    title.append(makeIcon(outId, 20));
    const tSpan = document.createElement('span');
    tSpan.textContent = `${bName(outId)} ×${qty}`;
    title.append(tSpan);
    bindTooltip(title, outId, null);
    title.addEventListener('click', () => openJeiModal(outId, 'all', true));
    const badge = document.createElement('span');
    badge.className = 'station-badge req';
    badge.textContent = tr('stationKiln');
    head.append(title, badge);

    const body = document.createElement('div');
    body.className = 'jei-rc-body';
    const arrow = document.createElement('span');
    arrow.className = 'jei-arrow';
    arrow.textContent = `🔥 ${timeSec}s →`;
    body.append(makeJeiSlot(inId, 1, false), arrow, makeJeiSlot(outId, qty, true));

    const ings = document.createElement('div');
    ings.className = 'jei-rc-ings';
    const have = state.mode === 'survival' ? ` (${countItem(state.inventory, inId)}/1)` : '';
    const cls = state.mode === 'survival' ? (countItem(state.inventory, inId) >= 1 ? 'ok' : 'miss') : '';
    ings.append(makeJeiChip(inId, `${have}`, cls));
    card.append(head, body, ings);
    return card;
  }

  function makeJeiRecipeCard(r) {
    const outId = r.out[0];
    const outQty = r.out[1];
    const card = document.createElement('div');
    card.className = 'jei-rcard';

    const head = document.createElement('div');
    head.className = 'jei-rc-head';
    const title = document.createElement('div');
    title.className = 'jei-rc-title';
    title.append(makeIcon(outId, 20));
    const tSpan = document.createElement('span');
    tSpan.textContent = `${bName(outId)} ×${outQty}`;
    title.append(tSpan);
    bindTooltip(title, outId, null);
    title.addEventListener('click', () => openJeiModal(outId, 'all', true));

    const right = document.createElement('div');
    right.className = 'jei-rc-right';
    const stKind = state.activeStation?.kind || null;
    const compat = r.station === 'pocket' || (r.station === 'artisan' && stKind === 'artisan');
    if ($('invDialog')?.open && state.mode === 'survival' && compat) {
      const fillBtn = document.createElement('button');
      fillBtn.type = 'button';
      fillBtn.className = 'jei-fill-btn';
      fillBtn.textContent = tr('jeiFillBtn');
      const can = canCraftRecipe(inventoryWithCraftGrid(), r);
      fillBtn.disabled = !can;
      fillBtn.onclick = () => {
        const gSize = stKind === 'artisan' ? 3 : 2;
        if (applyAutoFillToGrid(r, gSize)) {
          renderHotbar();
          renderInvModal();
          closeJeiModal(false);
        }
      };
      right.append(fillBtn);
    }
    const badge = document.createElement('span');
    badge.className = 'station-badge' + ((r.station !== 'pocket' && r.station !== stKind) ? ' req' : '');
    badge.textContent = jeiStationLabel(r.station);
    right.append(badge);
    head.append(title, right);

    const body = document.createElement('div');
    body.className = 'jei-rc-body';
    if (r.grid && (r.gridSize === 2 || r.gridSize === 3)) {
      const grid = document.createElement('div');
      grid.className = r.gridSize === 3 ? 'jei-grid-3' : 'jei-grid-2';
      for (const gid of r.grid) grid.append(makeJeiSlot(gid, 1, false));
      body.append(grid);
    } else {
      const row = document.createElement('div');
      row.className = 'jei-row-slots';
      for (const [cid, cq] of (r.cost || [])) row.append(makeJeiSlot(cid, cq, false));
      body.append(row);
    }
    const arrow = document.createElement('span');
    arrow.className = 'jei-arrow';
    arrow.textContent = '→';
    body.append(arrow, makeJeiSlot(outId, outQty, true));

    const ings = document.createElement('div');
    ings.className = 'jei-rc-ings';
    if (r.anyLog) ings.append(makeStaticTag(tr('jeiAnyLog')));
    if (r.anyLeaf) ings.append(makeStaticTag(tr('jeiAnyLeaf')));
    for (const [cid, cq] of (r.cost || [])) {
      if (state.mode === 'survival') {
        const have = countRecipeIngredient(state.inventory, cid, r);
        ings.append(makeJeiChip(cid, ` ${have}/${cq}`, have >= cq ? 'ok' : 'miss'));
      } else {
        ings.append(makeJeiChip(cid, ` ×${cq}`));
      }
    }
    card.append(head, body, ings);
    return card;
  }

  function renderJeiBookmarks() {
    const wrap = $('jeiBookmarkWrap');
    const grid = $('jeiBookmarkGrid');
    if (!wrap || !grid) return;
    grid.innerHTML = '';
    if (!jeiBookmarks.length) {
      wrap.hidden = true;
      return;
    }
    wrap.hidden = false;
    for (const bid of jeiBookmarks) {
      const tile = document.createElement('button');
      tile.type = 'button';
      tile.className = 'jei-tile' + (bid === jeiCurId ? ' active' : '');
      tile.setAttribute('aria-label', bName(bid));
      tile.append(makeIcon(bid, 24));
      bindTooltip(tile, bid, null);
      tile.addEventListener('click', () => openJeiModal(bid, 'all', true));
      tile.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        openJeiModal(bid, 'uses', true);
      });
      grid.append(tile);
    }
  }

  function populateJeiItemGrid() {
    const grid = $('jeiItemGrid');
    const cntEl = $('jeiSideCount');
    if (!grid || !cntEl) return;
    grid.innerHTML = '';
    const ids = searchEncyclopediaEntries(jeiSideQuery, settings.language, jeiSideCat);
    const total = searchEncyclopediaEntries('', settings.language, jeiSideCat).length;
    cntEl.textContent = tr('jeiSideCount', { shown: ids.length, total });
    if (!ids.length) {
      const empty = document.createElement('div');
      empty.className = 'jei-empty';
      empty.style.gridColumn = '1 / -1';
      empty.textContent = tr('jeiNoMatch');
      grid.append(empty);
      return;
    }
    for (const id of ids) {
      const tile = document.createElement('button');
      tile.type = 'button';
      tile.className = 'jei-tile' + (id === jeiCurId ? ' active' : '');
      tile.setAttribute('aria-label', bName(id));
      tile.append(makeIcon(id, 26));
      bindTooltip(tile, id, null);
      tile.addEventListener('click', () => openJeiModal(id, 'all', true));
      tile.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        openJeiModal(id, 'uses', true);
      });
      grid.append(tile);
    }
  }

  function renderJeiSidebar() {
    const sInp = $('jeiSearch');
    if (sInp) {
      sInp.placeholder = tr('jeiSearchPlaceholder');
      if (sInp.value !== jeiSideQuery) sInp.value = jeiSideQuery;
    }
    const catsEl = $('jeiCats');
    if (catsEl) {
      catsEl.innerHTML = '';
      for (const cat of JEI_CATEGORIES) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'tab-btn' + (jeiSideCat === cat ? ' active' : '');
        btn.textContent = tr(`jeiCat_${cat}`);
        btn.onclick = () => {
          jeiSideCat = cat;
          renderJeiSidebar();
        };
        catsEl.append(btn);
      }
    }
    renderJeiBookmarks();
    populateJeiItemGrid();
  }

  function renderJeiNav() {
    const backBtn = $('jeiBackBtn');
    const fwdBtn = $('jeiFwdBtn');
    const trailEl = $('jeiTrail');
    if (backBtn) {
      backBtn.disabled = jeiHistIdx <= 0;
      backBtn.title = tr('jeiBackTitle');
    }
    if (fwdBtn) {
      fwdBtn.disabled = jeiHistIdx < 0 || jeiHistIdx >= jeiHistory.length - 1;
      fwdBtn.title = tr('jeiFwdTitle');
    }
    if (trailEl) {
      const start = Math.max(0, jeiHistIdx - 3);
      trailEl.textContent = jeiHistory
        .slice(start, jeiHistIdx + 1)
        .map(h => bName(h.id))
        .join(' › ');
    }
  }

  function renderJeiModal() {
    const guide = getEntryGuide(jeiCurId);
    if (!guide) return;
    const isEn = settings.language === 'en';
    const { id, isItem, block, item, rel } = guide;
    renderJeiNav();

    // Hero
    const hero = $('jeiHero');
    hero.innerHTML = '';
    const icoWrap = document.createElement('div');
    icoWrap.className = 'jei-hero-ico';
    icoWrap.append(makeIcon(id, 44));
    bindTooltip(icoWrap, id, null);

    const meta = document.createElement('div');
    meta.className = 'jei-hero-meta';
    const titleRow = document.createElement('div');
    titleRow.className = 'jei-hero-title';
    const nameEl = document.createElement('strong');
    nameEl.textContent = bName(id);
    const idEl = document.createElement('span');
    idEl.className = 'jei-hero-id';
    idEl.textContent = `#${id}`;
    const subEl = document.createElement('span');
    subEl.className = 'jei-hero-sub';
    subEl.textContent = localizedBlockName(id, isEn ? 'zh-Hant' : 'en');
    titleRow.append(nameEl, idEl, subEl);

    const pills = document.createElement('div');
    pills.className = 'jei-hero-pills';
    const addPill = (txt, accent = false) => {
      const sp = document.createElement('span');
      sp.className = 'jei-pill' + (accent ? ' accent' : '');
      sp.textContent = txt;
      pills.append(sp);
    };
    if (isItem && item) {
      if (item.tier) addPill(`T${item.tier}`, true);
      if (item.damage) addPill(`${isEn ? 'DMG' : '傷害'} ${item.damage}`);
      if (item.defense) addPill(`${isEn ? 'DEF' : '防禦'} +${item.defense}`);
      if (item.speed) addPill(`${isEn ? 'Speed' : '效率'} ${item.speed}×`);
      if (item.maxDurability) addPill(`${isEn ? 'Dur' : '耐久'} ${item.maxDurability}`);
      if (item.coldResist) addPill(tr('jeiColdResist', { val: item.coldResist }));
      if (item.heatResist) addPill(tr('jeiHeatResist', { val: item.heatResist }));
      if (item.food) addPill(`${isEn ? 'Food' : '飽食'} +${item.food}`);
      if (item.heal) addPill(`${isEn ? 'Heal' : '回血'} +${item.heal}`);
      if (item.buff) addPill(`${item.buff} ${item.buffSec || 0}s`, true);
    } else if (block) {
      addPill(tr('jeiHardness', { val: block.hardness ?? 0 }));
      if (block.minTier) addPill(`T${block.minTier}+`, true);
      if (block.tool && block.tool !== 'any') addPill(block.tool);
      if (block.emit) addPill(tr('jeiLightEmit', { val: block.emit.join(',') }), true);
    }

    const desc = document.createElement('p');
    desc.className = 'jei-hero-desc';
    desc.textContent = getEntryDoc(id, settings.language);
    meta.append(titleRow, pills, desc);

    const acts = document.createElement('div');
    acts.className = 'jei-hero-acts';
    const bmBtn = document.createElement('button');
    bmBtn.type = 'button';
    bmBtn.className = 'mini' + (jeiBookmarks.includes(id) ? ' bookmarked' : '');
    bmBtn.dataset.jeiBmBtn = '1';
    bmBtn.textContent = tr(jeiBookmarks.includes(id) ? 'jeiBookmarkedBtn' : 'jeiBookmarkBtn');
    bmBtn.onclick = () => toggleJeiBookmark(id);
    acts.append(bmBtn);

    if (state.mode === 'creative') {
      const giveBtn = document.createElement('button');
      giveBtn.type = 'button';
      giveBtn.className = 'mini';
      giveBtn.textContent = tr('jeiGiveStackBtn');
      giveBtn.onclick = () => {
        if (!isValidEntryId(id)) return;
        const count = entryMaxStack(id);
        const emptyBar = state.hotbar.findIndex(x => !x);
        if (emptyBar >= 0) {
          state.hotbar[emptyBar] = id;
        } else {
          if (!Array.isArray(state.creativeStorage) || state.creativeStorage.length !== 27) {
            state.creativeStorage = Array(27).fill(null);
          }
          const emptySto = state.creativeStorage.findIndex(x => !x);
          if (emptySto >= 0) state.creativeStorage[emptySto] = { id, count };
          else state.hotbar[state.selected - 1] = id;
        }
        renderHotbar();
        if ($('invDialog')?.open) renderInvModal();
        show(tr('jeiGaveStack', { name: bName(id), count }));
      };
      acts.append(giveBtn);
    }
    hero.append(icoWrap, meta, acts);

    // Tabs
    const tabsEl = $('jeiTabs');
    tabsEl.innerHTML = '';
    for (const [mode, lbl] of [
      ['all', tr('jeiTabAll')],
      ['recipes', tr('jeiTabRecipes', { n: guide.obtainCount })],
      ['uses', tr('jeiTabUses', { n: guide.usesCount })],
    ]) {
      const tb = document.createElement('button');
      tb.type = 'button';
      tb.className = 'tab-btn' + (jeiCurMode === mode ? ' active' : '');
      tb.textContent = lbl;
      tb.onclick = () => {
        jeiCurMode = mode;
        renderJeiModal();
      };
      tabsEl.append(tb);
    }

    const content = $('jeiContent');
    content.innerHTML = '';

    const showObtain = jeiCurMode === 'all' || jeiCurMode === 'recipes';
    const showUses = jeiCurMode === 'all' || jeiCurMode === 'uses';

    if (showObtain) {
      const sec = document.createElement('div');
      sec.className = 'jei-sec';
      const h3 = document.createElement('h3');
      h3.textContent = `📥 ${tr('jeiSecObtain')}`;
      sec.append(h3);
      let anyObt = false;

      if (guide.obtainRecipes.length) {
        anyObt = true;
        const sub = document.createElement('div');
        sub.className = 'jei-sub';
        sub.textContent = tr('jeiSubCraft');
        const grid = document.createElement('div');
        grid.className = 'jei-rcards';
        for (const r of guide.obtainRecipes) grid.append(makeJeiRecipeCard(r));
        sec.append(sub, grid);
      }
      if (guide.smeltFrom.length) {
        anyObt = true;
        const sub = document.createElement('div');
        sub.className = 'jei-sub';
        sub.textContent = tr('jeiSubSmeltFrom');
        const grid = document.createElement('div');
        grid.className = 'jei-rcards';
        for (const s of guide.smeltFrom) grid.append(makeJeiKilnCard(s.id, id, s.qty, s.time));
        sec.append(sub, grid);
      }
      if (rel.minedFrom?.length) {
        anyObt = true;
        const sub = document.createElement('div');
        sub.className = 'jei-sub';
        sub.textContent = tr('jeiSubMined');
        const strip = document.createElement('div');
        strip.className = 'jei-out-strip';
        for (const mid of rel.minedFrom) strip.append(makeJeiChip(mid));
        sec.append(sub, strip);
      }
      if (rel.mobDrops?.length) {
        anyObt = true;
        const sub = document.createElement('div');
        sub.className = 'jei-sub';
        sub.textContent = tr('jeiSubMobDrops');
        const strip = document.createElement('div');
        strip.className = 'jei-out-strip';
        for (const m of rel.mobDrops) strip.append(makeStaticTag(isEn ? m.e : m.n));
        sec.append(sub, strip);
      }
      if (rel.bossDrops?.length) {
        anyObt = true;
        const sub = document.createElement('div');
        sub.className = 'jei-sub';
        sub.textContent = tr('jeiSubBossDrops');
        const strip = document.createElement('div');
        strip.className = 'jei-out-strip';
        for (const b of rel.bossDrops) strip.append(makeStaticTag(`👑 ${isEn ? b.e : b.n}`));
        sec.append(sub, strip);
      }
      if (rel.tradesBuy?.length) {
        anyObt = true;
        const sub = document.createElement('div');
        sub.className = 'jei-sub';
        sub.textContent = tr('jeiSubTradesBuy');
        const list = document.createElement('div');
        list.className = 'jei-out-strip';
        for (const td of rel.tradesBuy) {
          const costTxt = td.cost.map(([cid, cq]) => `${bName(cid)}×${cq}`).join('+');
          list.append(makeStaticTag(`${isEn ? td.re : td.rn}: ${costTxt} → ×${td.qty}`));
        }
        sec.append(sub, list);
      }
      if (rel.loot?.length) {
        anyObt = true;
        const sub = document.createElement('div');
        sub.className = 'jei-sub';
        sub.textContent = tr('jeiSubLoot');
        const strip = document.createElement('div');
        strip.className = 'jei-out-strip';
        for (const l of rel.loot) strip.append(makeStaticTag(isEn ? l.e : l.n));
        sec.append(sub, strip);
      }
      if (!anyObt) {
        const emp = document.createElement('div');
        emp.className = 'jei-empty';
        emp.textContent = tr('jeiNoObtain');
        sec.append(emp);
      }
      content.append(sec);
    }

    if (showUses) {
      const sec = document.createElement('div');
      sec.className = 'jei-sec';
      const h3 = document.createElement('h3');
      h3.textContent = `📤 ${tr('jeiSecUses')}`;
      sec.append(h3);
      let anyUse = false;

      if (rel.breaksInto?.id) {
        anyUse = true;
        const sub = document.createElement('div');
        sub.className = 'jei-sub';
        sub.textContent = tr('jeiSubBreaksInto');
        const strip = document.createElement('div');
        strip.className = 'jei-out-strip';
        strip.append(makeJeiChip(rel.breaksInto.id));
        sec.append(sub, strip);
      }
      if (rel.smeltTo) {
        anyUse = true;
        const sub = document.createElement('div');
        sub.className = 'jei-sub';
        sub.textContent = tr('jeiSubSmeltTo');
        const grid = document.createElement('div');
        grid.className = 'jei-rcards';
        grid.append(makeJeiKilnCard(id, rel.smeltTo.id, rel.smeltTo.qty, rel.smeltTo.time));
        sec.append(sub, grid);
      }
      if (rel.fuelSec) {
        anyUse = true;
        const sub = document.createElement('div');
        sub.className = 'jei-sub';
        sub.textContent = tr('jeiSubFuel');
        const strip = document.createElement('div');
        strip.className = 'jei-out-strip';
        strip.append(makeStaticTag(`🔥 ${tr('jeiFuelInfo', { sec: rel.fuelSec, ores: Math.max(1, Math.floor(rel.fuelSec / 4)) })}`));
        sec.append(sub, strip);
      }
      if (guide.useOutputIds.length) {
        anyUse = true;
        const sub = document.createElement('div');
        sub.className = 'jei-sub';
        sub.textContent = tr('jeiSubQuickCraft');
        const strip = document.createElement('div');
        strip.className = 'jei-out-strip';
        for (const oid of guide.useOutputIds) strip.append(makeJeiChip(oid));
        sec.append(sub, strip);
      }
      if (guide.useRecipes.length) {
        anyUse = true;
        const sub = document.createElement('div');
        sub.className = 'jei-sub';
        sub.textContent = tr('jeiSubUsedRecipes', { n: guide.useRecipes.length });
        const grid = document.createElement('div');
        grid.className = 'jei-rcards';
        const limit = jeiShowAllUses ? guide.useRecipes.length : 12;
        for (const r of guide.useRecipes.slice(0, limit)) grid.append(makeJeiRecipeCard(r));
        sec.append(sub, grid);
        if (guide.useRecipes.length > 12) {
          const moreBtn = document.createElement('button');
          moreBtn.type = 'button';
          moreBtn.className = 'mini jei-more-btn';
          moreBtn.textContent = jeiShowAllUses
            ? tr('jeiShowLessRecipes')
            : tr('jeiShowMoreRecipes', { n: guide.useRecipes.length - 12 });
          moreBtn.onclick = () => {
            const cEl = $('jeiContent');
            const prevTop = cEl ? cEl.scrollTop : 0;
            jeiShowAllUses = !jeiShowAllUses;
            renderJeiModal();
            if (cEl) cEl.scrollTop = prevTop;
          };
          sec.append(moreBtn);
        }
      }
      if (rel.affixes?.length) {
        anyUse = true;
        const sub = document.createElement('div');
        sub.className = 'jei-sub';
        sub.textContent = tr('jeiSubAffixes');
        const strip = document.createElement('div');
        strip.className = 'jei-out-strip';
        for (const a of rel.affixes) strip.append(makeStaticTag(`✦ ${isEn ? a.e : a.n}`));
        sec.append(sub, strip);
      }
      if (rel.tradesSell?.length) {
        anyUse = true;
        const sub = document.createElement('div');
        sub.className = 'jei-sub';
        sub.textContent = tr('jeiSubTradesSell');
        const strip = document.createElement('div');
        strip.className = 'jei-out-strip';
        for (const td of rel.tradesSell.slice(0, 14)) {
          strip.append(makeJeiChip(td.reward, ` ×${td.qty} (${isEn ? td.re : td.rn})`));
        }
        sec.append(sub, strip);
      }
      if (!anyUse) {
        const emp = document.createElement('div');
        emp.className = 'jei-empty';
        emp.textContent = tr('jeiNoUses');
        sec.append(emp);
      }
      content.append(sec);

      // Cross-system relations section
      const hasRel = Boolean(rel.crop || rel.tames?.length || rel.relicSkill || rel.links?.length);
      if (hasRel) {
        const rSec = document.createElement('div');
        rSec.className = 'jei-sec';
        const rh3 = document.createElement('h3');
        rh3.textContent = `🔗 ${tr('jeiSecRelations')}`;
        rSec.append(rh3);

        if (rel.crop) {
          const sub = document.createElement('div');
          sub.className = 'jei-sub';
          const sKey = { spring: 'seasonSpring', summer: 'seasonSummer', autumn: 'seasonAutumn', winter: 'seasonWinter' }[rel.crop.season];
          const seasonLbl = sKey ? tr(sKey) : rel.crop.season;
          sub.textContent = tr('jeiSubCrop', { season: seasonLbl });
          const strip = document.createElement('div');
          strip.className = 'jei-out-strip';
          strip.append(makeJeiChip(rel.crop.seedId), makeJeiChip(rel.crop.blockId), makeJeiChip(rel.crop.yieldId));
          rSec.append(sub, strip);
        }
        if (rel.tames?.length) {
          const sub = document.createElement('div');
          sub.className = 'jei-sub';
          sub.textContent = tr('jeiSubTames');
          const strip = document.createElement('div');
          strip.className = 'jei-out-strip';
          for (const m of rel.tames) strip.append(makeStaticTag(`♥ ${isEn ? m.e : m.n}`));
          rSec.append(sub, strip);
        }
        if (rel.relicSkill) {
          const sub = document.createElement('div');
          sub.className = 'jei-sub';
          sub.textContent = tr('jeiSubRelicSkill');
          const box = document.createElement('div');
          box.className = 'jei-link-row';
          box.style.cursor = 'default';
          const st = document.createElement('strong');
          st.textContent = `${isEn ? rel.relicSkill.e : rel.relicSkill.n} (${rel.relicSkill.cd}s CD)`;
          const dt = document.createElement('span');
          dt.textContent = isEn ? rel.relicSkill.ed : rel.relicSkill.d;
          box.append(st, dt);
          rSec.append(sub, box);
        }
        if (rel.links?.length) {
          const sub = document.createElement('div');
          sub.className = 'jei-sub';
          sub.textContent = tr('jeiSubLinks');
          const list = document.createElement('div');
          list.className = 'jei-link-list';
          for (const lk of rel.links) {
            const row = document.createElement('div');
            row.className = 'jei-link-row';
            row.append(makeIcon(lk.id, 22));
            const st = document.createElement('strong');
            st.textContent = bName(lk.id);
            const why = document.createElement('span');
            why.textContent = `— ${isEn ? lk.enWhy : lk.why}`;
            row.append(st, why);
            bindTooltip(row, lk.id, null);
            row.addEventListener('click', () => openJeiModal(lk.id, 'all', true));
            row.addEventListener('contextmenu', (e) => {
              e.preventDefault();
              openJeiModal(lk.id, 'uses', true);
            });
            list.append(row);
          }
          rSec.append(sub, list);
        }
        content.append(rSec);
      }
    }

    content.scrollTop = 0;
  }

  function openJeiModal(id, mode = 'all', pushHist = true) {
    const dlg = $('jeiDialog');
    if (!dlg) return false;
    const targetId = Number(id) || jeiCurId || B.Log;
    const guide = getEntryGuide(targetId);
    if (!guide) return false;

    const wasOpen = dlg.open;
    if (!wasOpen) {
      jeiOpenedStandalone = !(
        $('invDialog')?.open
        || $('npcDialog')?.open
        || $('companionDialog')?.open
        || $('codexDialog')?.open
      );
    }

    if (targetId !== jeiCurId) jeiShowAllUses = false;
    jeiCurId = targetId;
    jeiCurMode = mode === 'recipes' || mode === 'uses' ? mode : 'all';

    if (pushHist) {
      const cur = jeiHistory[jeiHistIdx];
      if (!cur || cur.id !== jeiCurId || cur.mode !== jeiCurMode) {
        jeiHistory = jeiHistory.slice(0, jeiHistIdx + 1);
        jeiHistory.push({ id: jeiCurId, mode: jeiCurMode });
        if (jeiHistory.length > 50) {
          jeiHistory.shift();
        }
        jeiHistIdx = jeiHistory.length - 1;
      }
    }

    tooltip.hide();
    hoveredEl = null;
    hoveredEntryId = 0;
    callbacks.grantCodexAchievements?.(state.codex?.recordJeiOpen?.());

    renderJeiModal();
    renderJeiSidebar();

    if (!wasOpen) {
      if (jeiOpenedStandalone) {
        state.modalMode = 'jei';
        state.playing = false;
        state.keys.clear();
        state.mouseHeld = false;
        state.rmbHeld = false;
        resetMining();
        if (document.pointerLockElement === callbacks.canvas) document.exitPointerLock();
      }
      dlg.showModal();
      // Keep focus on close button so typing stays false and R/U/A/Backspace chaining works immediately.
      $('jeiClose')?.focus?.({ preventScroll: true });
    }
    return true;
  }

  function closeJeiModal(resumeIfStandalone = true) {
    const dlg = $('jeiDialog');
    tooltip.hide();
    hoveredEl = null;
    hoveredEntryId = 0;
    if (dlg?.open) dlg.close();
    if (jeiOpenedStandalone) {
      jeiOpenedStandalone = false;
      state.modalMode = null;
      if (resumeIfStandalone && state.started && !state.dead) callbacks.enterPlay(true);
    }
  }

  function jeiBack() {
    if (!$('jeiDialog')?.open || jeiHistIdx <= 0) return false;
    jeiHistIdx--;
    const prev = jeiHistory[jeiHistIdx];
    return openJeiModal(prev.id, prev.mode, false);
  }

  function jeiForward() {
    if (!$('jeiDialog')?.open || jeiHistIdx < 0 || jeiHistIdx >= jeiHistory.length - 1) return false;
    jeiHistIdx++;
    const next = jeiHistory[jeiHistIdx];
    return openJeiModal(next.id, next.mode, false);
  }

  function inspectHoveredJei(mode = 'all') {
    const hid = getHoveredEntryId();
    if (hid > 0) return openJeiModal(hid, mode, true);
    if ($('jeiDialog')?.open) {
      show(tr('jeiNoHoverNotice'));
      return false;
    }
    return false;
  }

  function toggleHoveredJeiBookmark() {
    const hid = getHoveredEntryId() || ($('jeiDialog')?.open ? jeiCurId : 0);
    if (hid > 0) return toggleJeiBookmark(hid);
    return false;
  }

  function openJeiFromWorld() {
    if (state.dead) return false;
    let targetId = 0;
    if (state.hit && Number.isFinite(state.hit.x)) {
      const b = state.world.get(state.hit.x, state.hit.y, state.hit.z);
      if (b > 0) targetId = b;
    }
    if (!targetId) {
      const slot = state.mode === 'survival' ? state.inventory[state.selected - 1] : null;
      targetId = state.mode === 'survival' ? (slot?.id || 0) : (state.hotbar[state.selected - 1] || 0);
    }
    return openJeiModal(targetId || B.Log, 'all', true);
  }

  if ($('invJeiBtn')) {
    $('invJeiBtn').onclick = () => {
      const slot = state.mode === 'survival' ? state.inventory[state.selected - 1] : null;
      const fallback = state.heldCursor?.id
        || (state.mode === 'survival' ? slot?.id : state.hotbar[state.selected - 1])
        || B.Log;
      openJeiModal(fallback, 'all', true);
    };
  }
  if ($('jeiClose')) $('jeiClose').onclick = () => closeJeiModal(true);
  if ($('jeiBackBtn')) $('jeiBackBtn').onclick = () => jeiBack();
  if ($('jeiFwdBtn')) $('jeiFwdBtn').onclick = () => jeiForward();
  if ($('jeiSearch')) {
    $('jeiSearch').addEventListener('input', (e) => {
      jeiSideQuery = e.target.value;
      populateJeiItemGrid();
    });
  }
  if ($('jeiDialog')) {
    $('jeiDialog').addEventListener('cancel', (e) => {
      e.preventDefault();
      closeJeiModal(true);
    });
    $('jeiDialog').addEventListener('click', (e) => {
      const dlg = $('jeiDialog');
      const r = dlg.getBoundingClientRect();
      const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
      if (!inside) closeJeiModal(true);
    });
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
    dropCursorItem,
    renderWpModal,
    openWpDialog,
    closeWpDialog,
    openMapModal,
    closeMapModal,
    renderBigMap,
    cycleCornerMap,
    mapZoomIn,
    mapZoomOut,
    mapRecenter,
    applyCornerMapMode,
    updateStats,
    updateCompassAndTarget,
    updateMineRing,
    updateAttackCharge,
    updateQuestTracker,
    updateBossBar,
    openQuestModal,
    closeQuestModal,
    openNpcModal,
    closeNpcModal,
    openCompanionModal,
    closeCompanionModal,
    openCodexModal,
    closeCodexModal,
    renderCodexModal,
    updateXpAndBuffs,
    updateRelicHud,
    flashHitMarker,
    flashHurt,
    updateFestivalBadge,
    updateEventBanner,
    showAchievementToast,
    openCommandPanel,
    closeCommandPanel,
    appendChatMessage,
    updateNameplates,
    updateMpBadge,
    openJeiModal,
    closeJeiModal,
    inspectHoveredJei,
    toggleHoveredJeiBookmark,
    jeiBack,
    openJeiFromWorld,
    updateFishingHud,
  };
}
