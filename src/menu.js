// 主選單、世界清單存讀（經 storage.js）、匯入匯出與設定 UI 綁定。
import { DEFAULT_HOTBAR } from './blocks.js';
import { isValidEntryId } from './items.js';
import { seedOf, generateRandomSeed } from './noise.js';
import { GAME_MODES } from './state.js';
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
      inventory: state.inventory,
      equipment: state.equipment,
      discoveredRecipes: [...state.discoveredRecipes],
      defeatedBosses: [...(state.defeatedBosses || [])],
      astralWings: Boolean(state.astralWings),
      waypoints: normalizeWaypoints(state.waypoints),
      quests: questJson,
      reputation: questJson?.reputation ?? null,
      companion: npcSer?.companion ?? null,
      npcStates: npcSer?.npcStates ?? null,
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

  async function loadSavedWorld(id) {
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

    callbacks.applyLoadedWorld(data);

    const savedBar = Array.isArray(data.hotbar) && data.hotbar.length === 9 && data.hotbar.every(bid => bid === 0 || isValidEntryId(bid))
      ? data.hotbar
      : DEFAULT_HOTBAR;
    state.hotbar.splice(0, 9, ...savedBar);
    state.inventory = normalizeInventory(data.inventory);
    const eq = data.equipment && typeof data.equipment === 'object' ? data.equipment : {};
    for (const k of ['head', 'chest', 'legs', 'feet', 'acc1', 'acc2']) {
      state.equipment[k] = normalizeSlot(eq[k]);
    }

    modeSelect.value = state.mode;
    modeSelect.disabled = false;
    const wdSel = $('worldDifficulty');
    if (wdSel) wdSel.value = state.worldDifficulty || settings.worldDifficulty || 'normal';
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
    callbacks.enterPlay();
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
          state.started = false;
          state.currentWorldId = null;
          seed.disabled = false;
          $('random').disabled = false;
          worldname.disabled = false;
          modeSelect.disabled = false;
          newworld.hidden = true;
          setBtnLabel(play, tr('startBtn'));
          $('menu-label').textContent = tr('startTitle');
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

    play.onclick = () => {
      callbacks.unlockAudio();
      if (!state.started) {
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
      }
      callbacks.enterPlay();
    };

    newworld.onclick = async () => {
      if (!(await confirmModal(tr('newWorldConfirm')))) return;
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
    document.querySelectorAll('dialog .close').forEach(b => b.onclick = () => b.closest('dialog').close());
    for (const d of [$('settingsDialog'), $('helpDialog')]) {
      d.addEventListener('close', () => {
        if (!menu.hidden && state.lastDialogFocus?.isConnected) state.lastDialogFocus.focus();
      });
    }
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
  };
}
