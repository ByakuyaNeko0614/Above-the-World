// 主選單、世界清單存讀（經 storage.js）、匯入匯出與設定 UI 綁定。
import { DEFAULT_HOTBAR } from './blocks.js';
import { isValidEntryId } from './items.js';
import { seedOf, generateRandomSeed } from './noise.js';
import { GAME_MODES } from './state.js';
import { HAIR_STYLES, CLOAK_STYLES, PLAYER_SKIN_PRESETS, normalizePlayerSkin, skinFromId } from './skins.js';
import { saveSettings } from './settings.js';
import { serialize, deserialize, summaryOf } from './save.js';
import { createInventory, normalizeInventory, normalizeSlot } from './inventory.js';
import { t } from './i18n.js';
import { normalizeWaypoints } from './waypoints.js';

const $ = (id) => document.getElementById(id);

export function createMenu(state, settings, storage, callbacks) {
  const menu = $('menu'), play = $('play'), seed = $('seed'), worldname = $('worldname'),
    modeSelect = $('mode'), newworld = $('newworld');

  const tr = (k, vars) => t(settings.language, k, vars);

  function setBtnLabel(btn, text) {
    if (!btn) return;
    const lbl = btn.querySelector('.btn-label');
    if (lbl) lbl.textContent = text;
    else btn.textContent = text;
  }

  function openDialog(dlg) {
    state.lastDialogFocus = document.activeElement;
    dlg.showModal();
    const first = dlg.querySelector('button, input, select');
    first?.focus?.();
  }

  function showModalPrompt({ message, title = '', inputValue = null }) {
    const dlg = $('modalPrompt');
    if (!dlg) {
      if (inputValue !== null) return Promise.resolve(globalThis.prompt?.(message, inputValue) ?? null);
      return Promise.resolve(globalThis.confirm?.(message) ?? true);
    }
    const prevFocus = document.activeElement;
    $('promptTitle').textContent = title;
    $('promptTitle').hidden = !title;
    $('promptMsg').textContent = message;
    const inp = $('promptInput');
    const isPrompt = inputValue !== null;
    inp.hidden = !isPrompt;
    inp.value = isPrompt ? String(inputValue) : '';
    return new Promise((resolve) => {
      let settled = false;
      const done = (val) => {
        if (settled) return;
        settled = true;
        dlg.removeEventListener('cancel', onCancel);
        $('promptOk').onclick = null;
        $('promptCancel').onclick = null;
        inp.onkeydown = null;
        if (dlg.open) dlg.close();
        if (prevFocus?.isConnected) prevFocus.focus();
        resolve(val);
      };
      const onCancel = (e) => {
        e.preventDefault();
        done(isPrompt ? null : false);
      };
      dlg.addEventListener('cancel', onCancel);
      $('promptCancel').onclick = () => done(isPrompt ? null : false);
      $('promptOk').onclick = () => done(isPrompt ? inp.value : true);
      inp.onkeydown = (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          done(inp.value);
        }
      };
      dlg.showModal();
      (isPrompt ? inp : $('promptOk')).focus();
      if (isPrompt) inp.select();
    });
  }

  const confirmModal = (message) => showModalPrompt({ message, inputValue: null });
  const promptModal = (message, defVal = '') => showModalPrompt({ message, inputValue: defVal });

  function writeCurrentWorld() {
    if (!state.started || !state.currentWorldId) return false;
    callbacks.flushChunkEntities?.();
    const now = Date.now();
    const npcSer = state.npcs?.serializeState?.();
    const questJson = state.quests?.toJSON?.() ?? null;
    // Clone inventory and fold transient modal slots in so autosave never loses or mutates live UI state.
    const invCopy = Array.isArray(state.inventory)
      ? state.inventory.map((s) => (s ? { ...s, ...(Array.isArray(s.affixes) ? { affixes: [...s.affixes] } : {}), ...(s.enchants ? { enchants: { ...s.enchants } } : {}) } : null))
      : [];
    const extras = [];
    if (state.mode === 'survival' || state.activeStation) {
      if (state.heldCursor) extras.push(state.heldCursor);
      if (Array.isArray(state.craftGrid)) for (const s of state.craftGrid) if (s) extras.push(s);
      for (const k of ['altarItem', 'enchantSlot', 'anvilBase', 'anvilSacrifice']) {
        if (state[k]) extras.push(state[k]);
      }
    }
    for (const ex of extras) {
      let rem = ex.count || 1;
      for (let i = 0; i < invCopy.length && rem > 0; i++) {
        if (!invCopy[i]) {
          invCopy[i] = { ...ex, count: rem, ...(Array.isArray(ex.affixes) ? { affixes: [...ex.affixes] } : {}), ...(ex.enchants ? { enchants: { ...ex.enchants } } : {}) };
          rem = 0;
        }
      }
    }
    const data = {
      id: state.currentWorldId,
      name: state.currentWorldName,
      seedText: state.currentSeedText,
      seed: state.world.seed,
      activeDim: state.world.activeDim,
      mode: state.mode,
      worldDifficulty: state.worldDifficulty || settings.worldDifficulty || 'normal',
      gen: 4,
      created: state.worldCreated || now,
      updated: now,
      player: {
        x: state.player.pos.x,
        y: state.player.pos.y,
        z: state.player.pos.z,
        yaw: state.player.yaw,
        pitch: state.player.pitch,
      },
      spawn: { ...state.spawn },
      health: state.health,
      hunger: state.hunger,
      temperature: state.temperature,
      survivalDifficulty: state.survivalDifficulty,
      time: state.worldTime,
      dayCount: state.dayCount ?? 0,
      world: state.world,
      hotbar: [...state.hotbar],
      inventory: invCopy,
      creativeStorage: Array.isArray(state.creativeStorage) ? state.creativeStorage.slice(0, 27) : Array(27).fill(null),
      equipment: state.equipment,
      discoveredRecipes: [...state.discoveredRecipes],
      defeatedBosses: [...(state.defeatedBosses || [])],
      astralWings: Boolean(state.astralWings),
      waypoints: normalizeWaypoints(state.waypoints),
      quests: questJson,
      reputation: questJson?.reputation ?? null,
      companion: npcSer?.companion ?? null,
      npcStates: npcSer?.npcStates ?? null,
      xp: state.xp ?? 0,
      xpLevel: state.xpLevel ?? 0,
      codex: state.codex,
      vehicles: state.vehicles,
      rails: state.rails,
    };
    const json = serialize(data);
    const saved = storage.putWorld(state.currentWorldId, json);
    if (!saved) {
      callbacks.show(tr('saveError'));
      return false;
    }
    const list = storage.readIndex().filter(w => w.id !== state.currentWorldId);
    list.unshift(summaryOf(data));
    storage.writeIndex(list);
    return true;
  }

  function autosave(notify = false) {
    if (!state.started || !state.currentWorldId) return false;
    const ok = writeCurrentWorld();
    if (ok && notify) callbacks.show(tr('savedNotice'));
    return ok;
  }

  function pause() {
    state.playing = false;
    state.keys.clear();
    state.mouseHeld = false;
    state.rmbHeld = false;
    callbacks.resetMining();
    const cmdOv = $('cmdOverlay');
    if (cmdOv) cmdOv.hidden = true;
    autosave(false);
    renderWorlds();
    $('hud').hidden = true;
    menu.hidden = false;
    $('menu-label').textContent = state.currentWorldName || tr('pausedTitle');
    setBtnLabel(play, tr('resumeBtn'));
    newworld.hidden = false;
    seed.disabled = true;
    $('random').disabled = true;
    worldname.disabled = true;
    modeSelect.value = state.mode;
    modeSelect.disabled = false;
  }

  async function loadSavedWorld(id, opts = null) {
    const raw = storage.getWorld(id) ?? (await storage.getWorldAsync?.(id));
    if (!raw) {
      callbacks.show(tr('worldNotFound'));
      return;
    }
    const res = deserialize(raw);
    if (!res.ok) {
      callbacks.show(res.error);
      return;
    }
    const data = res.data;
    if ((data.gen ?? 1) < 3 && !(await confirmModal(tr('oldGenConfirm')))) return;

    const net = callbacks.getNet?.();
    if (net?.isOnline) {
      if (net.role === 'host') net.closeRoom?.();
      else net.disconnect?.();
    }

    callbacks.applyLoadedWorld(data);

    const savedBar = Array.isArray(data.hotbar) && data.hotbar.length === 9
      ? data.hotbar.map((bid, i) => (bid === 0 || isValidEntryId(bid) ? bid : (DEFAULT_HOTBAR[i] || 0)))
      : [...DEFAULT_HOTBAR];
    state.hotbar.splice(0, 9, ...savedBar);
    state.inventory = normalizeInventory(data.inventory);
    state.creativeStorage = Array.isArray(data.creativeStorage) && data.creativeStorage.length === 27
      ? data.creativeStorage.map((s) => normalizeSlot(s))
      : Array(27).fill(null);
    const eq = data.equipment && typeof data.equipment === 'object' ? data.equipment : {};
    for (const k of ['head', 'chest', 'legs', 'feet', 'acc1', 'acc2']) {
      state.equipment[k] = normalizeSlot(eq[k]);
    }

    modeSelect.value = state.mode;
    modeSelect.disabled = false;
    const wdSel = $('worldDifficulty');
    if (wdSel) wdSel.value = state.worldDifficulty || settings.worldDifficulty || 'normal';
    const sdSel = $('survivalDifficulty');
    if (sdSel) sdSel.value = state.survivalDifficulty === 'full' ? 'full' : 'classic';
    seed.value = data.seedText || String(data.seed);
    worldname.value = data.name;
    seed.disabled = true;
    $('random').disabled = true;
    worldname.disabled = true;
    newworld.hidden = false;
    $('menu-label').textContent = data.name;
    setBtnLabel(play, tr('resumeBtn'));
    callbacks.syncModeUI();
    callbacks.renderHotbar();
    if (opts?.autoEnter !== false) {
      callbacks.enterPlay();
    } else {
      state.preview = true;
      callbacks.show?.(data.name);
    }
  }

  function renderWorlds() {
    const box = $('worldsList');
    box.innerHTML = '';
    const list = storage.readIndex();
    if (!list.length) {
      const p = document.createElement('div');
      p.className = 'world-empty';
      p.textContent = storage.storageOk ? tr('noWorlds') : tr('noStorage');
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
      const mLabel = item.mode === 'survival' ? tr('modeSurvival') : item.mode === 'spectator' ? tr('modeSpectator') : tr('modeCreative');
      sub.textContent = `${mLabel} · ${item.seedText || '-'} · ${dt}`;
      meta.append(title, sub);

      const btns = document.createElement('div');
      btns.className = 'world-btns';

      const go = document.createElement('button');
      go.textContent = tr('contBtn');
      go.onclick = () => { loadSavedWorld(item.id); };

      const ren = document.createElement('button');
      ren.textContent = tr('renBtn');
      ren.onclick = async () => {
        const next = (await promptModal(tr('renPrompt'), item.name))?.trim();
        if (!next) return;
        const raw = storage.getWorld(item.id) ?? (await storage.getWorldAsync?.(item.id));
        if (raw) {
          const parsed = deserialize(raw);
          if (parsed.ok) {
            parsed.data.name = next.slice(0, 60);
            parsed.data.updated = Date.now();
            storage.putWorld(item.id, serialize(parsed.data));
          }
        }
        const updatedList = storage.readIndex().map(w => w.id === item.id ? { ...w, name: next.slice(0, 60), updated: Date.now() } : w);
        storage.writeIndex(updatedList);
        if (state.currentWorldId === item.id) {
          state.currentWorldName = next.slice(0, 60);
          $('menu-label').textContent = state.currentWorldName;
          worldname.value = state.currentWorldName;
        }
        renderWorlds();
      };

      const exp = document.createElement('button');
      exp.textContent = tr('expBtn');
      exp.onclick = async () => {
        const raw = storage.getWorld(item.id) ?? (await storage.getWorldAsync?.(item.id));
        if (!raw) return;
        const blob = new Blob([raw], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `${item.name.replace(/[\\/:*?"<>|]/g, '_')}.atw.json`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      };

      const del = document.createElement('button');
      del.textContent = tr('delBtn');
      del.onclick = async () => {
        if (!(await confirmModal(tr('delConfirm', { name: item.name })))) return;
        storage.deleteWorld(item.id);
        storage.writeIndex(storage.readIndex().filter(w => w.id !== item.id));
        if (state.currentWorldId === item.id) {
          const net = callbacks.getNet?.();
          if (net?.isOnline) {
            if (net.role === 'host') net.closeRoom?.();
            else net.disconnect?.();
          }
          state.started = false;
          state.currentWorldId = null;
          seed.disabled = false;
          $('random').disabled = false;
          worldname.disabled = false;
          modeSelect.disabled = false;
          newworld.hidden = true;
          setBtnLabel(play, tr('startBtn'));
          $('menu-label').textContent = tr('startTitle');
          callbacks.resetWorld?.(seed.value);
        }
        renderWorlds();
      };

      btns.append(go, ren, exp, del);
      row.append(meta, btns);
      box.append(row);
    }
  }

  function applyLanguage() {
    document.documentElement.lang = settings.language;
    for (const el of document.querySelectorAll('[data-i18n]')) {
      el.textContent = tr(el.dataset.i18n);
    }
    for (const el of document.querySelectorAll('[data-i18n-aria]')) {
      el.setAttribute('aria-label', tr(el.dataset.i18nAria));
    }
    for (const el of document.querySelectorAll('[data-i18n-title]')) {
      el.setAttribute('title', tr(el.dataset.i18nTitle));
    }
    for (const el of document.querySelectorAll('[data-i18n-placeholder]')) {
      el.setAttribute('placeholder', tr(el.dataset.i18nPlaceholder));
    }
    $('heroDesc').innerHTML = tr('heroDesc');
    worldname.placeholder = tr('worldNamePlaceholder');
    $('wpName').placeholder = tr('wpNamePlaceholder');
    $('minimap').setAttribute('aria-label', tr('mapAria'));
    $('pause').setAttribute('aria-label', tr('pauseBtn'));
    setBtnLabel($('pause'), tr('pauseBtn'));
    $('menu-label').textContent = state.started ? (state.currentWorldName || tr('pausedTitle')) : tr('startTitle');
    setBtnLabel(play, state.started ? tr('resumeBtn') : tr('startBtn'));
    const langToggle = $('langToggle');
    if (langToggle) {
      langToggle.dataset.lang = settings.language;
      langToggle.setAttribute('aria-label', tr('langSwitchLabel'));
    }
    callbacks.syncModeUI();
    callbacks.renderHotbar();
    renderWorlds();
    state.lastCompassText = '';
    if ($('wpDialog').open) callbacks.renderWpModal();
    if (typeof syncMpUI === 'function') syncMpUI();
  }

  function bindMenuUI() {
    const langToggle = $('langToggle');
    if (langToggle) {
      langToggle.onclick = () => {
        settings.language = settings.language === 'en' ? 'zh-Hant' : 'en';
        $('language').value = settings.language;
        saveSettings(settings);
        applyLanguage();
      };
    }

    modeSelect.onchange = () => {
      const next = GAME_MODES.includes(modeSelect.value) ? modeSelect.value : 'creative';
      if (!state.started) {
        state.mode = next;
        callbacks.syncModeUI();
        callbacks.renderHotbar();
      } else {
        callbacks.setGameMode?.(next);
      }
    };

    const wdSel = $('worldDifficulty');
    if (wdSel) {
      wdSel.onchange = () => {
        const v = wdSel.value === 'peaceful' || wdSel.value === 'hardcore' ? wdSel.value : 'normal';
        settings.worldDifficulty = v;
        state.worldDifficulty = v;
        if (v === 'peaceful') callbacks.clearHostiles?.();
        saveSettings(settings);
      };
    }

    $('importWorld').onclick = () => $('importFile').click();
    $('importFile').onchange = async (e) => {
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
        storage.putWorld(newId, json);
        const list = storage.readIndex();
        list.unshift(summaryOf(data));
        storage.writeIndex(list);
        $('error').textContent = '';
        renderWorlds();
        callbacks.show(tr('imported', { name: data.name }));
      } catch {
        $('error').textContent = tr('importError');
      }
    };

    const initNewWorld = ({ enter = true } = {}) => {
      if (!seed.value.trim()) seed.value = generateRandomSeed();
      if (state.world.seed !== seedOf(seed.value)) callbacks.resetWorld(seed.value);
      state.mode = GAME_MODES.includes(modeSelect.value) ? modeSelect.value : 'creative';
      const wdSel = $('worldDifficulty');
      if (wdSel) {
        const dv = wdSel.value === 'peaceful' || wdSel.value === 'hardcore' ? wdSel.value : 'normal';
        state.worldDifficulty = dv;
        settings.worldDifficulty = dv;
        saveSettings(settings);
      }
      if (state.mode === 'spectator') state.player.flying = true;
      const idx = storage.readIndex();
      state.currentWorldId = `w_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      state.currentWorldName = worldname.value.trim() || tr('defaultWorldName', { n: idx.length + 1 });
      state.currentSeedText = seed.value;
      state.worldCreated = Date.now();
      state.worldTime = 0.14;
      state.health = 20;
      state.oxygen = 10;
      state.attackCooldown = 0;
      state.attackCooldownMax = 0.4;
      state.creativeStorage = Array(27).fill(null);
      state.waypoints = [];
      state.inventory = createInventory();
      state.started = true;
      callbacks.syncModeUI();
      callbacks.renderHotbar();
      writeCurrentWorld();
      renderWorlds();
      if (enter) callbacks.enterPlay();
    };
    state._initNewWorldForHost = () => initNewWorld({ enter: false });

    play.onclick = () => {
      callbacks.unlockAudio();
      if (!state.started) initNewWorld({ enter: true });
      else callbacks.enterPlay();
    };

    newworld.onclick = async () => {
      if (!(await confirmModal(tr('newWorldConfirm')))) return;
      const net = callbacks.getNet?.();
      if (net?.isOnline) {
        if (net.role === 'host') net.closeRoom?.();
        else net.disconnect?.();
      }
      autosave(false);
      state.started = false;
      state.currentWorldId = null;
      seed.disabled = false;
      $('random').disabled = false;
      worldname.disabled = false;
      modeSelect.disabled = false;
      newworld.hidden = true;
      setBtnLabel(play, tr('startBtn'));
      $('menu-label').textContent = tr('startTitle');
      worldname.value = '';
      callbacks.resetWorld(seed.value);
      callbacks.syncModeUI();
      callbacks.renderHotbar();
      renderWorlds();
    };

    $('random').onclick = () => {
      seed.value = generateRandomSeed();
      callbacks.resetWorld(seed.value);
    };
    seed.addEventListener('change', () => {
      if (!state.started) callbacks.resetWorld(seed.value);
    });
    $('pause').onclick = () => {
      if (document.pointerLockElement === callbacks.canvas) document.exitPointerLock();
      else pause();
    };

    for (const [b, d] of [['settings', 'settingsDialog'], ['help', 'helpDialog']]) {
      $(b).onclick = () => openDialog($(d));
    }
    const mpBtn = $('multiplayerBtn');
    const mpDlg = $('mpDialog');
    if (mpBtn && mpDlg) {
      mpBtn.onclick = () => {
        if (!state.started) state.keepMpDialogOpen = true;
        syncMpUI();
        openDialog(mpDlg);
      };
    }
    const mpClose = $('mpClose');
    if (mpClose && mpDlg) mpClose.onclick = () => mpDlg.close();
    document.querySelectorAll('dialog .close').forEach(b => b.onclick = () => b.closest('dialog').close());
    for (const d of [$('settingsDialog'), $('helpDialog'), mpDlg].filter(Boolean)) {
      d.addEventListener('close', () => {
        if (d === mpDlg) state.keepMpDialogOpen = false;
        if (!menu.hidden && state.lastDialogFocus?.isConnected) state.lastDialogFocus.focus();
      });
    }
    bindMpLobbyUI();
  }

  function renderSkinPreviewCanvas(skin) {
    const c = $('mpSkinCanvas');
    if (!c || typeof c.getContext !== 'function') return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const s = normalizePlayerSkin(skin);
    ctx.clearRect(0, 0, c.width, c.height);

    // 地面橢圓影子
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.beginPath();
    ctx.ellipse(56, 126, 26, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    // 披風／背飾（位於身體後方）
    if (s.cloakStyle === 'cape') {
      ctx.fillStyle = s.cloakColor;
      ctx.fillRect(36, 52, 40, 50);
    } else if (s.cloakStyle === 'wings') {
      ctx.fillStyle = s.cloakColor;
      ctx.fillRect(14, 48, 22, 34);
      ctx.fillRect(76, 48, 22, 34);
    } else if (s.cloakStyle === 'backpack') {
      ctx.fillStyle = s.cloakColor;
      ctx.fillRect(32, 54, 48, 30);
    }

    // 腿與靴子
    ctx.fillStyle = s.pantsColor;
    ctx.fillRect(42, 86, 13, 28);
    ctx.fillRect(57, 86, 13, 28);
    ctx.fillStyle = s.bootsColor;
    ctx.fillRect(41, 109, 14, 14);
    ctx.fillRect(57, 109, 14, 14);

    // 軀幹與腰帶
    ctx.fillStyle = s.shirtColor;
    ctx.fillRect(38, 50, 36, 37);
    ctx.fillStyle = s.accentColor;
    ctx.fillRect(44, 52, 24, 10);
    ctx.fillStyle = s.bootsColor;
    ctx.fillRect(38, 76, 36, 6);

    // 手臂與手掌
    ctx.fillStyle = s.shirtColor;
    ctx.fillRect(26, 51, 11, 26);
    ctx.fillRect(75, 51, 11, 26);
    ctx.fillStyle = s.accentColor;
    ctx.fillRect(26, 73, 11, 4);
    ctx.fillRect(75, 73, 11, 4);
    ctx.fillStyle = s.skinTone;
    ctx.fillRect(26, 77, 11, 9);
    ctx.fillRect(75, 77, 11, 9);

    if (s.cloakStyle === 'scarf') {
      ctx.fillStyle = s.cloakColor;
      ctx.fillRect(37, 48, 38, 9);
      ctx.fillRect(60, 56, 11, 20);
    }

    // 頭部與臉部五官
    ctx.fillStyle = s.skinTone;
    ctx.fillRect(40, 18, 32, 32);
    ctx.fillStyle = '#f5f8fa';
    ctx.fillRect(44, 30, 8, 6);
    ctx.fillRect(60, 30, 8, 6);
    ctx.fillStyle = s.eyeColor;
    ctx.fillRect(46, 31, 5, 5);
    ctx.fillRect(61, 31, 5, 5);
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(51, 42, 10, 3);

    // 髮型與頭飾
    ctx.fillStyle = s.hairColor;
    ctx.fillRect(39, 15, 34, 9);
    ctx.fillRect(39, 22, 5, 11);
    ctx.fillRect(68, 22, 5, 11);
    if (s.hairStyle === 'long') {
      ctx.fillRect(37, 23, 6, 32);
      ctx.fillRect(69, 23, 6, 32);
    } else if (s.hairStyle === 'ponytail') {
      ctx.fillStyle = s.accentColor;
      ctx.fillRect(51, 12, 10, 5);
    } else if (s.hairStyle === 'hood') {
      ctx.fillStyle = s.cloakColor;
      ctx.fillRect(36, 13, 40, 8);
      ctx.fillRect(36, 20, 5, 30);
      ctx.fillRect(71, 20, 5, 30);
      ctx.fillStyle = s.accentColor;
      ctx.fillRect(38, 19, 36, 4);
    } else if (s.hairStyle === 'crown') {
      ctx.fillStyle = s.accentColor;
      ctx.fillRect(38, 11, 36, 6);
      ctx.fillRect(52, 6, 8, 6);
      ctx.fillStyle = '#86fae8';
      ctx.fillRect(54, 8, 4, 4);
    } else if (s.hairStyle === 'hat') {
      ctx.fillStyle = s.cloakColor;
      ctx.fillRect(28, 16, 56, 5);
      ctx.fillRect(38, 4, 36, 13);
      ctx.fillStyle = s.accentColor;
      ctx.fillRect(38, 13, 36, 3);
    }
  }

  let mpActiveTab = 'host';
  let lastInviteId = '';

  function syncMpUI() {
    if (!$('mpDialog')) return;
    const net = callbacks.getNet?.();
    const skin = normalizePlayerSkin(settings.playerSkin);
    settings.playerSkin = skin;
    if ($('mpNick')) $('mpNick').value = settings.playerName || '';

    const hSel = $('mpHairStyle');
    if (hSel) {
      hSel.innerHTML = '';
      for (const hs of HAIR_STYLES) {
        const opt = document.createElement('option');
        opt.value = hs;
        opt.textContent = tr(`mpHair_${hs}`);
        hSel.append(opt);
      }
      hSel.value = skin.hairStyle;
    }

    const cSel = $('mpCloakStyle');
    if (cSel) {
      cSel.innerHTML = '';
      for (const cs of CLOAK_STYLES) {
        const opt = document.createElement('option');
        opt.value = cs;
        opt.textContent = tr(`mpCloak_${cs}`);
        cSel.append(opt);
      }
      cSel.value = skin.cloakStyle;
    }

    const colPairs = [
      ['mpColSkin', 'skinTone'],
      ['mpColHair', 'hairColor'],
      ['mpColEye', 'eyeColor'],
      ['mpColShirt', 'shirtColor'],
      ['mpColAccent', 'accentColor'],
      ['mpColPants', 'pantsColor'],
      ['mpColBoots', 'bootsColor'],
      ['mpColCloak', 'cloakColor'],
    ];
    for (const [elId, prop] of colPairs) {
      const el = $(elId);
      if (el) el.value = skin[prop];
    }

    const presetsBox = $('mpSkinPresets');
    if (presetsBox) {
      presetsBox.innerHTML = '';
      for (const pr of PLAYER_SKIN_PRESETS) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'mp-preset-btn' + (skin.preset === pr.id ? ' active' : '');
        const sw = document.createElement('span');
        sw.className = 'mp-preset-sw';
        sw.style.background = `linear-gradient(135deg, ${pr.shirtColor} 55%, ${pr.accentColor} 55%)`;
        const lbl = document.createElement('span');
        lbl.textContent = settings.language === 'en' ? pr.enName.split(' ')[0] : pr.name;
        b.append(sw, lbl);
        b.onclick = () => {
          settings.playerSkin = normalizePlayerSkin({ ...pr, preset: pr.id });
          saveSettings(settings);
          callbacks.onProfileChange?.(settings.playerName, settings.playerSkin);
          syncMpUI();
        };
        presetsBox.append(b);
      }
    }

    renderSkinPreviewCanvas(skin);

    if ($('mpSignalingUrl')) $('mpSignalingUrl').value = settings.signalingUrl || '';
    if ($('mpIceServers')) $('mpIceServers').value = settings.iceServers || '';

    const banner = $('mpStatusBanner');
    if (banner) {
      if (!net || !net.isOnline) {
        banner.textContent = tr('mpStatusOffline');
      } else if (net.role === 'host') {
        banner.textContent = tr('mpStatusHosting', { room: net.roomName, count: net.peerCount });
      } else {
        banner.textContent = tr('mpStatusClient', { room: net.roomName, ping: net.pingMs || 0 });
      }
    }

    if ($('mpCloseRoomBtn')) $('mpCloseRoomBtn').hidden = !(net && net.role === 'host');
    if ($('mpDisconnectBtn')) $('mpDisconnectBtn').hidden = !(net && net.role === 'client');
    if ($('mpSaveCopyBtn')) $('mpSaveCopyBtn').hidden = !(net && net.role === 'client');
    if (!net || !net.isOnline) {
      lastInviteId = '';
      if ($('mpHostInviteBox')) $('mpHostInviteBox').hidden = true;
      if ($('mpJoinAnswerBox')) $('mpJoinAnswerBox').hidden = true;
      if ($('mpHostOfferOut')) $('mpHostOfferOut').value = '';
      if ($('mpJoinAnswerOut')) $('mpJoinAnswerOut').value = '';
    }

    const trackBBox = $('mpTrackBShare');
    if (trackBBox) {
      trackBBox.hidden = !(net && net.role === 'host' && net.roomCode);
      if (net?.roomCode && $('mpRoomCodeOut')) $('mpRoomCodeOut').textContent = net.roomCode;
    }

    const peerList = $('mpPeerList');
    if (peerList) {
      peerList.innerHTML = '';
      if (!net || net.peers.size === 0) {
        const empty = document.createElement('div');
        empty.className = 'world-empty';
        empty.textContent = tr('mpNoPeers');
        peerList.append(empty);
      } else {
        for (const p of net.peers.values()) {
          const row = document.createElement('div');
          row.className = 'mp-peer-row';
          const info = document.createElement('span');
          info.textContent = `${p.name} · ${p.dim} · ${tr(p.role === 'visitor' ? 'mpRoleVisitor' : 'mpRoleBuilder')} (${p.ping || 0}ms)`;
          const acts = document.createElement('div');
          acts.className = 'mp-peer-acts';
          if (net.role === 'host') {
            const permBtn = document.createElement('button');
            permBtn.type = 'button';
            permBtn.className = 'mini';
            permBtn.textContent = tr(p.role === 'visitor' ? 'mpRoleBuilder' : 'mpRoleVisitor');
            permBtn.onclick = () => {
              net.setPeerPermission(p.id, p.role === 'visitor' ? 'builder' : 'visitor');
              syncMpUI();
            };
            const muteBtn = document.createElement('button');
            muteBtn.type = 'button';
            muteBtn.className = 'mini';
            muteBtn.textContent = tr(p.muted ? 'mpUnmuteBtn' : 'mpMuteBtn');
            muteBtn.onclick = () => {
              net.setPeerMuted(p.id, !p.muted);
              syncMpUI();
            };
            const kickBtn = document.createElement('button');
            kickBtn.type = 'button';
            kickBtn.className = 'mini';
            kickBtn.textContent = tr('mpKickBtn');
            kickBtn.onclick = () => {
              net.kickPeer(p.id, tr('mpKickedDefault'));
              syncMpUI();
            };
            acts.append(permBtn, muteBtn, kickBtn);
          }
          row.append(info, acts);
          peerList.append(row);
        }
      }
    }
  }

  function bindMpLobbyUI() {
    if (!$('mpDialog')) return;
    const setTab = (tab) => {
      mpActiveTab = tab;
      $('mpTabHost')?.classList.toggle('active', tab === 'host');
      $('mpTabJoin')?.classList.toggle('active', tab === 'join');
      $('mpTabNet')?.classList.toggle('active', tab === 'net');
      if ($('mpPaneHost')) $('mpPaneHost').hidden = tab !== 'host';
      if ($('mpPaneJoin')) $('mpPaneJoin').hidden = tab !== 'join';
      if ($('mpPaneNet')) $('mpPaneNet').hidden = tab !== 'net';
    };
    $('mpTabHost').onclick = () => setTab('host');
    $('mpTabJoin').onclick = () => setTab('join');
    $('mpTabNet').onclick = () => setTab('net');

    let profileDebounceTimer = null;
    const notifyProfileDebounced = () => {
      clearTimeout(profileDebounceTimer);
      profileDebounceTimer = setTimeout(() => {
        callbacks.onProfileChange?.(settings.playerName, settings.playerSkin);
      }, 180);
    };

    const updateSkinField = (patch) => {
      settings.playerSkin = normalizePlayerSkin({ ...settings.playerSkin, ...patch });
      saveSettings(settings);
      renderSkinPreviewCanvas(settings.playerSkin);
      notifyProfileDebounced();
    };

    $('mpNick').oninput = () => {
      settings.playerName = $('mpNick').value.trim().slice(0, 20);
      saveSettings(settings);
      notifyProfileDebounced();
    };
    $('mpHairStyle').onchange = () => updateSkinField({ hairStyle: $('mpHairStyle').value });
    $('mpCloakStyle').onchange = () => updateSkinField({ cloakStyle: $('mpCloakStyle').value });
    $('mpSkinRandom').onclick = () => {
      const randSkin = skinFromId(`rnd_${Date.now()}_${Math.random()}`);
      settings.playerSkin = randSkin;
      saveSettings(settings);
      callbacks.onProfileChange?.(settings.playerName, settings.playerSkin);
      syncMpUI();
    };
    for (const [elId, prop] of [
      ['mpColSkin', 'skinTone'], ['mpColHair', 'hairColor'], ['mpColEye', 'eyeColor'],
      ['mpColShirt', 'shirtColor'], ['mpColAccent', 'accentColor'], ['mpColPants', 'pantsColor'],
      ['mpColBoots', 'bootsColor'], ['mpColCloak', 'cloakColor'],
    ]) {
      const el = $(elId);
      if (el) el.oninput = () => updateSkinField({ [prop]: el.value });
    }

    $('mpSignalingUrl').onchange = () => {
      settings.signalingUrl = $('mpSignalingUrl').value.trim().replace(/\/+$/, '');
      saveSettings(settings);
      syncMpUI();
    };
    $('mpIceServers').onchange = () => {
      settings.iceServers = $('mpIceServers').value.trim();
      saveSettings(settings);
    };

    const ensureHostWorld = () => {
      if (!state.started) {
        state._initNewWorldForHost?.();
      }
    };

    $('mpHostTrackA').onclick = async () => {
      const net = callbacks.getNet?.();
      if (!net) return;
      try {
        ensureHostWorld();
        if (net.role !== 'host') {
          net.startHosting({
            roomName: $('mpRoomName').value,
            maxPlayers: Number($('mpMaxPlayers').value) || 8,
            defaultPerm: $('mpDefaultPerm').value,
            name: settings.playerName || 'Host',
            skin: settings.playerSkin,
            world: state.world,
            seedText: state.currentSeedText,
            iceServers: settings.iceServers,
          });
        }
        const { inviteId, offerCode } = await net.createManualInvite();
        lastInviteId = inviteId;
        $('mpHostOfferOut').value = offerCode;
        $('mpHostInviteBox').hidden = false;
        syncMpUI();
      } catch (err) {
        callbacks.show(String(err?.message || err));
      }
    };

    $('mpCopyOfferBtn').onclick = () => {
      navigator.clipboard?.writeText?.($('mpHostOfferOut').value).catch(() => {});
      callbacks.show(tr('mpCopiedNotice'));
    };

    $('mpAcceptAnswerBtn').onclick = async () => {
      const net = callbacks.getNet?.();
      const ans = $('mpHostAnswerIn').value.trim();
      if (!net || !lastInviteId || !ans) return;
      try {
        await net.completeManualInvite(lastInviteId, ans);
        $('mpHostAnswerIn').value = '';
        syncMpUI();
      } catch (err) {
        callbacks.show(String(err?.message || err));
      }
    };

    $('mpHostTrackB').onclick = async () => {
      const net = callbacks.getNet?.();
      if (!net) return;
      const sigUrl = settings.signalingUrl || $('mpSignalingUrl').value.trim();
      if (!sigUrl) {
        callbacks.show(tr('mpTrackBNeedUrl'));
        setTab('net');
        return;
      }
      try {
        ensureHostWorld();
        await net.startTrackBRoom(sigUrl, {
          roomName: $('mpRoomName').value,
          maxPlayers: Number($('mpMaxPlayers').value) || 8,
          defaultPerm: $('mpDefaultPerm').value,
          name: settings.playerName || 'Host',
          skin: settings.playerSkin,
          world: state.world,
          seedText: state.currentSeedText,
          iceServers: settings.iceServers,
        });
        syncMpUI();
      } catch (err) {
        callbacks.show(`${tr('mpTrackBNeedUrl')} (${err?.message || err})`);
      }
    };

    $('mpCopyLinkBtn').onclick = () => {
      const code = $('mpRoomCodeOut').textContent;
      const link = `${location.origin}${location.pathname}?room=${encodeURIComponent(code)}`;
      navigator.clipboard?.writeText?.(link).catch(() => {});
      callbacks.show(tr('mpCopiedNotice'));
    };

    $('mpJoinTrackA').onclick = async () => {
      const net = callbacks.getNet?.();
      const offer = $('mpJoinOfferIn').value.trim();
      if (!net || !offer) return;
      try {
        const { answerCode } = await net.joinManualInvite(offer, {
          name: settings.playerName || 'Explorer',
          skin: settings.playerSkin,
          iceServers: settings.iceServers,
        });
        $('mpJoinAnswerOut').value = answerCode;
        $('mpJoinAnswerBox').hidden = false;
        syncMpUI();
      } catch (err) {
        callbacks.show(String(err?.message || err));
      }
    };

    $('mpCopyAnswerBtn').onclick = () => {
      navigator.clipboard?.writeText?.($('mpJoinAnswerOut').value).catch(() => {});
      callbacks.show(tr('mpCopiedNotice'));
    };

    $('mpJoinTrackB').onclick = async () => {
      const net = callbacks.getNet?.();
      const code = $('mpJoinCode').value.trim().toUpperCase();
      const sigUrl = settings.signalingUrl || $('mpSignalingUrl').value.trim();
      if (!net || !code) return;
      if (!sigUrl) {
        callbacks.show(tr('mpTrackBNeedUrl'));
        setTab('net');
        return;
      }
      try {
        await net.joinByRoomCode(code, sigUrl, {
          name: settings.playerName || 'Explorer',
          skin: settings.playerSkin,
          iceServers: settings.iceServers,
        });
        syncMpUI();
      } catch (err) {
        callbacks.show(String(err?.message || err));
      }
    };

    $('mpCloseRoomBtn').onclick = () => {
      callbacks.getNet?.()?.closeRoom?.();
      syncMpUI();
    };
    $('mpDisconnectBtn').onclick = () => {
      callbacks.getNet?.()?.disconnect?.();
      syncMpUI();
    };
    $('mpSaveCopyBtn').onclick = () => {
      const json = callbacks.getNet?.()?.exportJoinedWorldSave?.(state);
      if (!json) return;
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${(state.currentWorldName || 'multiplayer').replace(/[\\/:*?"<>|]/g, '_')}-copy.atw.json`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      callbacks.show(tr('mpSavedCopyNotice'));
    };
  }

  function syncSettingsInputs() {
    $('radius').value = String(settings.radius);
    $('radOut').textContent = String(settings.radius);
    $('fog').value = settings.fog;
    $('shaderPreset').value = settings.shaderPreset;
    $('weatherMode').value = settings.weatherMode;
    $('pack').value = settings.pack;
    $('texRes').value = String(settings.texRes);
    $('quality').value = String(settings.quality);
    $('showstats').checked = settings.showStats;
    $('stats').hidden = !settings.showStats;
    $('fov').value = String(settings.fov);
    $('fovOut').textContent = `${settings.fov}°`;
    $('sensitivity').value = String(settings.sensitivity);
    $('sensOut').textContent = `${settings.sensitivity.toFixed(1)}×`;
    $('volume').value = String(Math.round(settings.volume * 100));
    $('volOut').textContent = `${Math.round(settings.volume * 100)}%`;
    $('language').value = settings.language;
    const wdSel = $('worldDifficulty');
    if (wdSel) wdSel.value = state.worldDifficulty || settings.worldDifficulty || 'normal';
    $('survivalDifficulty').value = settings.survivalDifficulty;
    $('showAllRecipes').checked = settings.showAllRecipes;
    $('looseCaveCeiling').checked = settings.looseCaveCeiling;
    $('directPickup').checked = settings.directPickup;
    $('musicEnabled').checked = settings.musicEnabled;
    if ($('showBeacons')) $('showBeacons').checked = settings.showBeacons !== false;
    if ($('showViewmodel')) $('showViewmodel').checked = settings.showViewmodel !== false;
    $('invertY').checked = settings.invertY;
    $('reducedMotion').checked = settings.reducedMotion;
    document.body.classList.toggle('reduced-motion', !!settings.reducedMotion);
  }

  function bindSettingsUI() {
    syncSettingsInputs();

    $('radius').oninput = () => {
      settings.radius = Number($('radius').value);
      $('radOut').textContent = String(settings.radius);
      saveSettings(settings);
      callbacks.updateTargets();
    };
    $('quality').onchange = () => {
      settings.quality = Number($('quality').value);
      saveSettings(settings);
      callbacks.resize();
    };
    $('fog').onchange = () => {
      const v = $('fog').value;
      settings.fog = v === 'normal' || v === 'off' ? v : 'far';
      saveSettings(settings);
    };
    $('shaderPreset').onchange = () => {
      const v = $('shaderPreset').value;
      settings.shaderPreset = v === 'medium' || v === 'high' || v === 'ultra' ? v : 'low';
      saveSettings(settings);
      callbacks.applyShaderPreset?.();
    };
    $('weatherMode').onchange = () => {
      settings.weatherMode = $('weatherMode').value || 'auto';
      saveSettings(settings);
    };
    $('pack').onchange = () => {
      const v = $('pack').value;
      settings.pack = (v === 'astral_poly' || v === 'terracotta_storybook' || v === 'custom') ? v : 'horizon_ink';
      saveSettings(settings);
      callbacks.applyVisualPack?.();
    };
    $('texRes').onchange = () => {
      settings.texRes = Number($('texRes').value) === 16 ? 16 : 32;
      saveSettings(settings);
      callbacks.applyVisualPack?.();
    };
    $('importPack').onclick = () => $('importPackFile').click();
    $('importPackFile').onchange = async (e) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      try {
        const text = await file.text();
        const res = callbacks.importCustomPack?.(text);
        if (!res?.ok) {
          const msg = tr('packInvalid', { err: res?.error || '?' });
          $('packStatus').textContent = msg;
          callbacks.show(msg);
          return;
        }
        saveSettings(settings);
        syncSettingsInputs();
        const msg = tr('packImported', { name: res.name });
        $('packStatus').textContent = msg;
        callbacks.show(msg);
      } catch {
        const msg = tr('packInvalid', { err: 'read failed' });
        $('packStatus').textContent = msg;
        callbacks.show(msg);
      }
    };
    $('exportPack').onclick = () => {
      const json = callbacks.exportCustomPackJson?.();
      if (!json) return;
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${settings.pack}.atw-pack.json`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    };
    $('resetPack').onclick = () => {
      callbacks.resetCustomPack?.();
      saveSettings(settings);
      syncSettingsInputs();
      const msg = tr('packReset');
      $('packStatus').textContent = msg;
      callbacks.show(msg);
    };
    $('fov').oninput = () => {
      settings.fov = Number($('fov').value);
      $('fovOut').textContent = `${settings.fov}°`;
      saveSettings(settings);
    };
    $('sensitivity').oninput = () => {
      settings.sensitivity = Number($('sensitivity').value);
      $('sensOut').textContent = `${settings.sensitivity.toFixed(1)}×`;
      saveSettings(settings);
    };
    $('volume').oninput = () => {
      settings.volume = Number($('volume').value) / 100;
      $('volOut').textContent = `${Math.round(settings.volume * 100)}%`;
      callbacks.setVolume(settings.volume);
      saveSettings(settings);
    };
    $('language').onchange = () => {
      settings.language = $('language').value === 'en' ? 'en' : 'zh-Hant';
      saveSettings(settings);
      applyLanguage();
    };
    $('survivalDifficulty').onchange = () => {
      settings.survivalDifficulty = $('survivalDifficulty').value === 'full' ? 'full' : 'classic';
      state.survivalDifficulty = settings.survivalDifficulty;
      saveSettings(settings);
      callbacks.syncModeUI();
    };
    $('showAllRecipes').onchange = () => {
      settings.showAllRecipes = $('showAllRecipes').checked;
      saveSettings(settings);
    };
    $('looseCaveCeiling').onchange = () => {
      settings.looseCaveCeiling = $('looseCaveCeiling').checked;
      saveSettings(settings);
    };
    $('directPickup').onchange = () => {
      settings.directPickup = $('directPickup').checked;
      saveSettings(settings);
    };
    $('musicEnabled').onchange = () => {
      settings.musicEnabled = $('musicEnabled').checked;
      callbacks.setMusicEnabled?.(settings.musicEnabled);
      saveSettings(settings);
    };
    if ($('showBeacons')) {
      $('showBeacons').onchange = () => {
        settings.showBeacons = $('showBeacons').checked;
        saveSettings(settings);
      };
    }
    if ($('showViewmodel')) {
      $('showViewmodel').onchange = () => {
        settings.showViewmodel = $('showViewmodel').checked;
        saveSettings(settings);
      };
    }
    $('invertY').onchange = () => {
      settings.invertY = $('invertY').checked;
      saveSettings(settings);
    };
    $('showstats').onchange = () => {
      settings.showStats = $('showstats').checked;
      $('stats').hidden = !settings.showStats;
      saveSettings(settings);
    };
    $('reducedMotion').onchange = () => {
      settings.reducedMotion = $('reducedMotion').checked;
      document.body.classList.toggle('reduced-motion', !!settings.reducedMotion);
      saveSettings(settings);
    };
  }

  return {
    openDialog,
    writeCurrentWorld,
    autosave,
    pause,
    loadSavedWorld,
    renderWorlds,
    applyLanguage,
    bindMenuUI,
    bindSettingsUI,
    syncSettingsInputs,
    syncMpUI,
  };
}
