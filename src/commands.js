// 遊戲內指令解析器、自動補全與純邏輯執行引擎（不碰 DOM，由注入 ctx 運作）。
import { chunkCoord } from './constants.js';
import { BLOCKS } from './blocks.js';
import { ITEM_LIST, isValidEntryId } from './items.js';
import { addItem } from './inventory.js';
import { DIMENSION_IDS } from './dimensions.js';
import { WEATHERS } from './weather.js';
import { findNearestStructure, findNearestBossAltar } from './structures.js';
import { sampleColumn } from './worldgen.js';
import { GAME_MODES } from './state.js';
import { ANIMAL_TYPES, HOSTILE_TYPES } from './entities.js';
import { BOSS_DEFS } from './bosses.js';
import { t, localizedBlockName } from './i18n.js';

const TIME_PRESETS = Object.freeze({
  dawn: 0.0,
  day: 0.14,
  noon: 0.25,
  sunset: 0.50,
  dusk: 0.50,
  night: 0.60,
  midnight: 0.75,
});

const MODE_ALIASES = Object.freeze({
  survival: 'survival',
  s: 'survival',
  0: 'survival',
  creative: 'creative',
  c: 'creative',
  1: 'creative',
  spectator: 'spectator',
  sp: 'spectator',
  3: 'spectator',
});

const CMD_ALIASES = Object.freeze({
  gm: 'gamemode',
  mode: 'gamemode',
  setworldspawn: 'spawnpoint',
  '?': 'help',
});

const WEATHER_CHOICES = Object.freeze(['auto', ...WEATHERS]);
const DIFFICULTY_CHOICES = Object.freeze(['peaceful', 'normal', 'hardcore', 'classic', 'full']);
const TIME_SUBS = Object.freeze(['set', 'add', 'query', ...Object.keys(TIME_PRESETS)]);
const LOCATE_CHOICES = Object.freeze([
  'structure', 'boss', 'star_observatory', 'moss_workshop',
  'wind_watchtower', 'sunken_astrolabe', 'underground_dungeon',
]);

export const COMMAND_DEFS = Object.freeze([
  Object.freeze({ name: 'help', aliases: ['?'], usage: '/help [cmd]', desc: '列出所有指令或查詢用法', enDesc: 'List commands or show usage' }),
  Object.freeze({ name: 'gamemode', aliases: ['gm'], usage: '/gamemode <survival|creative|spectator>', desc: '切換遊戲模式', enDesc: 'Switch game mode' }),
  Object.freeze({ name: 'tp', aliases: [], usage: '/tp [dim] <x> <y> <z>', desc: '傳送至指定座標或維度', enDesc: 'Teleport to coordinates or dimension' }),
  Object.freeze({ name: 'time', aliases: [], usage: '/time <set|add|query> [value]', desc: '設定、推進或查詢世界時間', enDesc: 'Set, add, or query world time' }),
  Object.freeze({ name: 'weather', aliases: [], usage: '/weather <auto|clear|mist|rain|storm|snow|sandstorm|stardust>', desc: '切換天氣狀態', enDesc: 'Change weather mode' }),
  Object.freeze({ name: 'give', aliases: [], usage: '/give <id|key> [count=1]', desc: '獲得指定方塊或道具', enDesc: 'Give a block or item' }),
  Object.freeze({ name: 'difficulty', aliases: [], usage: '/difficulty <peaceful|normal|hardcore|classic|full>', desc: '調整世界或生理難度', enDesc: 'Change world or survival difficulty' }),
  Object.freeze({ name: 'spawnpoint', aliases: ['setworldspawn'], usage: '/spawnpoint [x y z]', desc: '設定重生點座標', enDesc: 'Set spawn coordinates' }),
  Object.freeze({ name: 'dim', aliases: [], usage: '/dim <overworld|aetheris|pyroclasm|astral_rift>', desc: '傳送至指定維度', enDesc: 'Travel to a dimension' }),
  Object.freeze({ name: 'heal', aliases: [], usage: '/heal', desc: '恢復生命、飽食、氧氣與體溫', enDesc: 'Restore health, hunger, oxygen & temp' }),
  Object.freeze({ name: 'kill', aliases: [], usage: '/kill', desc: '立即倒下（生存）或返回重生點', enDesc: 'Trigger death in survival or return to spawn' }),
  Object.freeze({ name: 'seed', aliases: [], usage: '/seed', desc: '顯示目前世界種子碼', enDesc: 'Show current world seed' }),
  Object.freeze({ name: 'locate', aliases: [], usage: '/locate <structure|boss>', desc: '尋找最近遺跡或首領祭壇', enDesc: 'Locate nearest structure or boss altar' }),
  Object.freeze({ name: 'summon', aliases: [], usage: '/summon <type> [x y z]', desc: '召喚生物或首領', enDesc: 'Summon a creature or boss' }),
  Object.freeze({ name: 'kick', aliases: [], usage: '/kick <player> [reason]', desc: '（房主）將連線玩家移出房間', enDesc: '(Host) Kick a connected player' }),
  Object.freeze({ name: 'perm', aliases: [], usage: '/perm <player> <builder|visitor>', desc: '（房主）調整連線玩家建造權限', enDesc: '(Host) Set player permission (builder/visitor)' }),
  Object.freeze({ name: 'mute', aliases: [], usage: '/mute <player>', desc: '（房主）切換玩家聊天禁言', enDesc: '(Host) Toggle chat mute for a player' }),
]);

const DEF_MAP = new Map(COMMAND_DEFS.map(d => [d.name, d]));

export function parseCommand(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const body = trimmed.startsWith('/') ? trimmed.slice(1).trim() : trimmed;
  if (!body) return null;
  const parts = body.split(/\s+/);
  const rawName = parts[0].toLowerCase();
  const cmd = CMD_ALIASES[rawName] || rawName;
  return { cmd, name: cmd, rawName, args: parts.slice(1), raw };
}

function resolveCoord(token, base) {
  if (typeof token !== 'string' || !token.length) return NaN;
  if (token === '~') return base;
  if (token.startsWith('~')) {
    const off = Number(token.slice(1));
    return Number.isFinite(off) ? base + off : NaN;
  }
  const v = Number(token);
  return Number.isFinite(v) ? v : NaN;
}

function resolveEntryId(token) {
  if (token === undefined || token === null) return 0;
  const str = String(token).trim();
  if (!str) return 0;
  if (/^\d+$/.test(str)) {
    const n = Number(str);
    return isValidEntryId(n) ? n : 0;
  }
  const low = str.toLowerCase();
  for (const b of BLOCKS) {
    if (b.id > 0 && b.key.toLowerCase() === low) return b.id;
  }
  for (const it of ITEM_LIST) {
    if (it.key.toLowerCase() === low) return it.id;
  }
  for (const it of ITEM_LIST) {
    if (it.enName.toLowerCase() === low || it.name.toLowerCase() === low) return it.id;
  }
  return 0;
}

function parseTimeVal(token) {
  if (token === undefined) return null;
  const low = String(token).toLowerCase();
  if (Object.hasOwn(TIME_PRESETS, low)) return TIME_PRESETS[low];
  const n = Number(token);
  if (!Number.isFinite(n)) return null;
  if (n > 1 || n < 0) return (((n % 24000) + 24000) % 24000) / 24000;
  return n === 1 ? 0 : n;
}

export function getCommandSuggestions(prefix, context = null) {
  const str = typeof prefix === 'string' ? prefix : '';
  const body = str.startsWith('/') ? str.slice(1) : str;
  const hasSpace = /\s/.test(body);
  if (!hasSpace) {
    const q = body.trim().toLowerCase();
    return COMMAND_DEFS
      .map(d => `/${d.name}`)
      .filter(s => !q || s.slice(1).startsWith(q));
  }
  const parts = body.trim().split(/\s+/);
  const trailingSpace = /\s$/.test(body);
  const rawName = parts[0].toLowerCase();
  const cmd = CMD_ALIASES[rawName] || rawName;
  const argIdx = trailingSpace ? parts.length - 1 : parts.length - 2;
  const curArg = trailingSpace ? '' : (parts[parts.length - 1] || '').toLowerCase();

  let pool = [];
  if (cmd === 'help' && argIdx === 0) pool = COMMAND_DEFS.map(d => d.name);
  else if (cmd === 'gamemode' && argIdx === 0) pool = [...GAME_MODES];
  else if (cmd === 'weather' && argIdx === 0) pool = [...WEATHER_CHOICES];
  else if (cmd === 'difficulty' && argIdx === 0) pool = [...DIFFICULTY_CHOICES];
  else if (cmd === 'dim' && argIdx === 0) pool = [...DIMENSION_IDS];
  else if (cmd === 'tp' && argIdx === 0) {
    const peerNames = Array.isArray(context?.peerNames) ? context.peerNames : [];
    pool = [...peerNames, ...DIMENSION_IDS, '~'];
  } else if (cmd === 'kick' && argIdx === 0) {
    pool = Array.isArray(context?.peerNames) ? context.peerNames : [];
  } else if (cmd === 'perm') {
    if (argIdx === 0) pool = Array.isArray(context?.peerNames) ? context.peerNames : [];
    else if (argIdx === 1) pool = ['builder', 'visitor'];
  } else if (cmd === 'mute' && argIdx === 0) {
    pool = Array.isArray(context?.peerNames) ? context.peerNames : [];
  } else if (cmd === 'time') {
    if (argIdx === 0) pool = [...TIME_SUBS];
    else if (argIdx === 1 && parts[1]?.toLowerCase() === 'set') pool = Object.keys(TIME_PRESETS);
  } else if (cmd === 'locate' && argIdx === 0) {
    pool = [...LOCATE_CHOICES];
  } else if (cmd === 'give' && argIdx === 0) {
    pool = [
      ...BLOCKS.filter(b => b.id > 0 && b.placeable).map(b => b.key),
      ...ITEM_LIST.map(it => it.key),
    ];
  } else if (cmd === 'summon' && argIdx === 0) {
    pool = Array.isArray(context?.summonTypes)
      ? context.summonTypes
      : [...ANIMAL_TYPES, ...HOSTILE_TYPES, ...Object.keys(BOSS_DEFS)];
  }

  return pool.filter(item => !curArg || String(item).toLowerCase().startsWith(curArg)).slice(0, 24);
}

export function executeCommand(raw, ctx = {}) {
  const parsed = parseCommand(raw);
  const lang = ctx.settings?.language || 'zh-Hant';
  const tr = (k, vars) => t(lang, k, vars);

  if (!parsed) {
    return { ok: false, message: tr('cmdEmpty') };
  }

  const { cmd, args } = parsed;
  const state = ctx.state;
  const world = ctx.world ?? state?.world;
  const settings = ctx.settings;
  const weather = ctx.weather;

  const fail = (message) => ({ ok: false, message });
  const ok = (message, extra = null) => (extra ? { ok: true, message, ...extra } : { ok: true, message });

  if (cmd === 'help') {
    if (args[0]) {
      const target = CMD_ALIASES[args[0].toLowerCase()] || args[0].toLowerCase();
      const def = DEF_MAP.get(target);
      if (!def) return fail(tr('cmdUnknown', { cmd: args[0] }));
      return ok(`${def.usage} — ${lang === 'en' ? def.enDesc : def.desc}`);
    }
    const list = COMMAND_DEFS.map(d => `/${d.name}`).join(', ');
    return ok(tr('cmdHelpList', { list }));
  }

  if (cmd === 'gamemode') {
    const rawMode = String(args[0] ?? '').toLowerCase();
    const nextMode = MODE_ALIASES[rawMode];
    if (!nextMode) return fail(tr('cmdBadArgs', { usage: DEF_MAP.get('gamemode').usage }));
    if (typeof ctx.setGameMode === 'function') {
      ctx.setGameMode(nextMode);
    } else if (state) {
      state.mode = nextMode;
      if (nextMode === 'spectator' && state.player) state.player.flying = true;
      if (nextMode === 'survival' && state.player) state.player.flying = false;
      ctx.hud?.syncModeUI?.();
    }
    const modeLbl = tr(nextMode === 'survival' ? 'modeSurvival' : nextMode === 'spectator' ? 'modeSpectator' : 'modeCreative');
    ctx.onWorldSync?.();
    return ok(tr('modeChanged', { mode: modeLbl }), { mode: nextMode });
  }

  if (cmd === 'tp') {
    if (!state?.player || !world) return fail(tr('cmdNoWorld'));
    if (args.length === 1 && ctx.net?.isOnline) {
      const targetPeer = ctx.net.findPeerByNameOrId?.(args[0]);
      if (!targetPeer) return fail(tr('cmdPeerNotFound', { player: args[0] }));
      const pDim = targetPeer.dim || 'overworld';
      if (pDim !== world.activeDim && typeof ctx.travelToDimension === 'function') {
        ctx.travelToDimension(pDim, targetPeer.x, targetPeer.z, null, false, targetPeer.y);
      } else {
        world.load?.(chunkCoord(targetPeer.x), chunkCoord(targetPeer.z));
        state.player.pos = { x: targetPeer.x, y: targetPeer.y, z: targetPeer.z };
        state.player.vy = 0;
        state.player.fallStartY = null;
        ctx.updateTargets?.();
        ctx.resetMinimap?.();
      }
      return ok(tr('cmdTeleported', { dim: pDim, x: targetPeer.x.toFixed(1), y: targetPeer.y.toFixed(1), z: targetPeer.z.toFixed(1) }));
    }
    let dim = world.activeDim || 'overworld';
    let idx = 0;
    if (args.length >= 4 && DIMENSION_IDS.includes(args[0].toLowerCase())) {
      dim = args[0].toLowerCase();
      idx = 1;
    } else if (args.length !== 3) {
      return fail(tr('cmdBadArgs', { usage: DEF_MAP.get('tp').usage }));
    }
    const px = state.player.pos.x, py = state.player.pos.y, pz = state.player.pos.z;
    const tx = resolveCoord(args[idx], px);
    const tyRaw = resolveCoord(args[idx + 1], py);
    const tz = resolveCoord(args[idx + 2], pz);
    if (!Number.isFinite(tx) || !Number.isFinite(tyRaw) || !Number.isFinite(tz)) {
      return fail(tr('cmdBadArgs', { usage: DEF_MAP.get('tp').usage }));
    }
    const ty = Math.max(-32, Math.min(256, tyRaw));

    if (dim !== world.activeDim && typeof ctx.travelToDimension === 'function') {
      const beforeX = state.player.pos.x, beforeY = state.player.pos.y, beforeZ = state.player.pos.z;
      ctx.travelToDimension(dim, tx, tz, null, false, ty);
      if (state.player.pos.x === beforeX && state.player.pos.y === beforeY && state.player.pos.z === beforeZ) {
        state.player.pos = { x: tx, y: ty, z: tz };
      }
    } else {
      world.load?.(chunkCoord(tx), chunkCoord(tz));
      state.player.pos = { x: tx, y: ty, z: tz };
      state.player.vy = 0;
      state.player.fallStartY = null;
      ctx.updateTargets?.();
      ctx.resetMinimap?.();
    }
    return ok(tr('cmdTeleported', { dim, x: tx.toFixed(1), y: ty.toFixed(1), z: tz.toFixed(1) }));
  }

  if (cmd === 'time') {
    if (!state) return fail(tr('cmdNoWorld'));
    const sub = String(args[0] ?? 'query').toLowerCase();
    if (sub === 'query') {
      const ticks = Math.round((((state.worldTime % 1) + 1) % 1) * 24000);
      return ok(tr('cmdTimeQuery', { day: state.dayCount ?? 0, ticks, norm: state.worldTime.toFixed(2) }));
    }
    if (sub === 'add') {
      const val = Number(args[1]);
      if (!Number.isFinite(val)) return fail(tr('cmdBadArgs', { usage: DEF_MAP.get('time').usage }));
      const delta = Math.abs(val) > 1 ? val / 24000 : val;
      const sum = (state.worldTime || 0) + delta;
      const dayDelta = Math.floor(sum);
      state.dayCount = Math.max(0, (state.dayCount || 0) + dayDelta);
      state.worldTime = ((sum % 1) + 1) % 1;
    } else {
      const valToken = sub === 'set' ? args[1] : args[0];
      const nextT = parseTimeVal(valToken);
      if (nextT === null) return fail(tr('cmdBadArgs', { usage: DEF_MAP.get('time').usage }));
      state.worldTime = nextT;
    }
    if (weather) {
      weather.dayCount = state.dayCount ?? 0;
      weather.lastWorldTime = state.worldTime;
    }
    ctx.onWorldSync?.();
    return ok(tr('cmdTimeSet', { day: state.dayCount ?? 0, norm: state.worldTime.toFixed(2) }));
  }

  if (cmd === 'weather') {
    const mode = String(args[0] ?? '').toLowerCase();
    if (!WEATHER_CHOICES.includes(mode)) {
      return fail(tr('cmdBadArgs', { usage: DEF_MAP.get('weather').usage }));
    }
    if (settings) {
      settings.weatherMode = mode;
      ctx.saveSettings?.(settings);
    }
    if (weather) {
      if (mode === 'clear') {
        weather.intensity = 0;
        weather.lightningFlash = 0;
        weather.thunderPending = false;
      }
      weather.step?.(0, state?.worldTime ?? 0.25, 'plains', mode);
    }
    ctx.onWorldSync?.();
    return ok(tr('cmdWeatherSet', { weather: mode }));
  }

  if (cmd === 'give') {
    if (!state) return fail(tr('cmdNoWorld'));
    const entryId = resolveEntryId(args[0]);
    if (!entryId) return fail(tr('cmdUnknownItem', { item: String(args[0] ?? '') }));
    const rawCount = args[1] === undefined ? 1 : Number(args[1]);
    if (!Number.isFinite(rawCount) || rawCount <= 0) {
      return fail(tr('cmdBadArgs', { usage: DEF_MAP.get('give').usage }));
    }
    const count = Math.min(640, Math.floor(rawCount));
    if (state.mode === 'creative' && Array.isArray(state.hotbar)) {
      const slotIdx = Math.max(0, (state.selected ?? 1) - 1);
      state.hotbar[slotIdx] = entryId;
    }
    if (Array.isArray(state.inventory)) {
      const rem = addItem(state.inventory, entryId, count);
      if (rem > 0 && typeof ctx.onOverflowDrop === 'function') {
        ctx.onOverflowDrop({ id: entryId, count: rem });
      }
      state.quests?.syncInventoryCounts?.(state.inventory);
    }
    (ctx.renderHotbar ?? ctx.hud?.renderHotbar)?.();
    return ok(tr('cmdGave', { name: localizedBlockName(entryId, lang), count }));
  }

  if (cmd === 'difficulty') {
    const val = String(args[0] ?? '').toLowerCase();
    if (!DIFFICULTY_CHOICES.includes(val)) {
      return fail(tr('cmdBadArgs', { usage: DEF_MAP.get('difficulty').usage }));
    }
    if (val === 'classic' || val === 'full') {
      if (settings) settings.survivalDifficulty = val;
      if (state) state.survivalDifficulty = val;
    } else {
      if (settings) settings.worldDifficulty = val;
      if (state) state.worldDifficulty = val;
      if (val === 'peaceful') ctx.mobSystem?.clearHostiles?.();
    }
    ctx.saveSettings?.(settings);
    (ctx.syncModeUI ?? ctx.hud?.syncModeUI)?.();
    ctx.onWorldSync?.();
    return ok(tr('cmdDifficultySet', { diff: val }));
  }

  if (cmd === 'spawnpoint') {
    if (!state?.player || !world) return fail(tr('cmdNoWorld'));
    let x = Math.floor(state.player.pos.x) + 0.5;
    let y = state.player.pos.y;
    let z = Math.floor(state.player.pos.z) + 0.5;
    if (args.length >= 3) {
      x = resolveCoord(args[0], state.player.pos.x);
      y = resolveCoord(args[1], state.player.pos.y);
      z = resolveCoord(args[2], state.player.pos.z);
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
        return fail(tr('cmdBadArgs', { usage: DEF_MAP.get('spawnpoint').usage }));
      }
    }
    state.spawn = { x, y, z, dim: world.activeDim || 'overworld' };
    return ok(tr('cmdSpawnSet', { x: x.toFixed(1), y: y.toFixed(1), z: z.toFixed(1), dim: state.spawn.dim }));
  }

  if (cmd === 'dim') {
    const dim = String(args[0] ?? '').toLowerCase();
    if (!DIMENSION_IDS.includes(dim)) {
      return fail(tr('cmdBadArgs', { usage: DEF_MAP.get('dim').usage }));
    }
    if (typeof ctx.travelToDimension === 'function') {
      ctx.travelToDimension(dim);
    } else if (world) {
      world.activeDim = dim;
    }
    return ok(tr('dimArrivedNotice', { dim: tr(`dim_${dim}`) }));
  }

  if (cmd === 'heal') {
    if (!state) return fail(tr('cmdNoWorld'));
    state.health = 20;
    state.hunger = 20;
    state.oxygen = 10;
    state.temperature = 50;
    (ctx.renderVitals ?? ctx.hud?.renderVitals)?.();
    return ok(tr('cmdHealed'));
  }

  if (cmd === 'kill') {
    if (!state) return fail(tr('cmdNoWorld'));
    if (state.mode === 'survival') {
      if (typeof ctx.triggerDeath === 'function') ctx.triggerDeath(tr('killCommand'));
      else { state.health = 0; state.dead = true; }
      return ok(tr('cmdKilled'));
    }
    if (state.spawn && state.player) {
      if (state.spawn.dim && world && state.spawn.dim !== world.activeDim && typeof ctx.travelToDimension === 'function') {
        ctx.travelToDimension(state.spawn.dim, state.spawn.x, state.spawn.z, null, false, state.spawn.y);
      } else {
        state.player.pos = { x: state.spawn.x, y: state.spawn.y, z: state.spawn.z };
        state.player.vy = 0;
        ctx.updateTargets?.();
      }
    }
    return ok(tr('cmdKilledSpawn'));
  }

  if (cmd === 'seed') {
    const seedText = state?.currentSeedText ?? state?.seedText ?? '';
    const seedNum = world?.seed ?? state?.seed ?? 0;
    return ok(tr('cmdSeedOut', { text: seedText || '-', num: seedNum }));
  }

  if (cmd === 'locate') {
    if (!state?.player || !world) return fail(tr('cmdNoWorld'));
    const kind = String(args[0] ?? 'structure').toLowerCase();
    if (kind === 'boss') {
      const dim = world.activeDim || 'overworld';
      let nearest = null;
      if (world.blockEntities?.map) {
        for (const [k, ent] of world.blockEntities.map) {
          if (ent?.type !== 'boss_altar') continue;
          const [edim, coords] = k.split(':');
          if (edim !== dim) continue;
          const [bx, by, bz] = coords.split(',').map(Number);
          const dist = Math.round(Math.hypot(bx - state.player.pos.x, bz - state.player.pos.z));
          if (!nearest || dist < nearest.dist) nearest = { x: bx, y: by, z: bz, dist, bossId: ent.bossId };
        }
      }
      if (!nearest) {
        nearest = findNearestBossAltar(state.player.pos.x, state.player.pos.z, dim, world.seed, sampleColumn);
      }
      if (!nearest) return fail(tr('cmdLocateNone'));
      return ok(tr('cmdLocated', { name: nearest.bossId || 'Boss Altar', x: nearest.x, y: nearest.y, z: nearest.z, dist: nearest.dist }));
    }
    if (world.activeDim !== 'overworld') return fail(tr('cmdLocateNone'));
    const targetType = kind === 'structure' ? null : kind;
    const found = findNearestStructure(state.player.pos.x, state.player.pos.z, world.seed, sampleColumn, targetType);
    if (!found) return fail(tr('cmdLocateNone'));
    return ok(tr('cmdLocated', { name: found.type, x: found.x, y: found.y, z: found.z, dist: found.dist }));
  }

  if (cmd === 'summon') {
    const type = String(args[0] ?? '').toLowerCase();
    if (!type) return fail(tr('cmdBadArgs', { usage: DEF_MAP.get('summon').usage }));
    const px = state?.player?.pos?.x ?? 0;
    const py = state?.player?.pos?.y ?? 70;
    const pz = state?.player?.pos?.z ?? 0;
    const sx = args[1] !== undefined ? resolveCoord(args[1], px) : px + 2;
    const sy = args[2] !== undefined ? resolveCoord(args[2], py) : py;
    const sz = args[3] !== undefined ? resolveCoord(args[3], pz) : pz + 2;
    if (!Number.isFinite(sx) || !Number.isFinite(sy) || !Number.isFinite(sz)) {
      return fail(tr('cmdBadArgs', { usage: DEF_MAP.get('summon').usage }));
    }
    if (BOSS_DEFS[type] && typeof ctx.bossManager?.spawnBoss === 'function') {
      const b = ctx.bossManager.spawnBoss(type, { x: sx, y: sy, z: sz }, world?.activeDim || 'overworld');
      if (!b) return fail(tr('summonUnknown', { type }));
      return ok(tr('summonOk', { type: b.id, x: sx.toFixed(1), y: sy.toFixed(1), z: sz.toFixed(1) }));
    }
    if (typeof ctx.summonEntity === 'function') {
      const res = ctx.summonEntity(type, { x: sx, y: sy, z: sz });
      return res?.ok ? ok(res.message || type) : fail(res?.message || tr('cmdSummonUnavailable'));
    }
    if (typeof ctx.mobSystem?.spawnMob === 'function') {
      const m = ctx.mobSystem.spawnMob(type, { x: sx, y: sy, z: sz }, { dim: world?.activeDim || 'overworld' });
      if (!m) return fail(tr('summonUnknown', { type }));
      return ok(tr('summonOk', { type: m.type, x: sx.toFixed(1), y: sy.toFixed(1), z: sz.toFixed(1) }));
    }
    return fail(tr('cmdSummonUnavailable'));
  }

  if (cmd === 'kick' || cmd === 'perm' || cmd === 'mute') {
    const net = ctx.net;
    if (!net || !net.isOnline || net.role !== 'host') {
      return fail(tr('cmdHostOnly'));
    }
    const targetName = args[0];
    if (!targetName) return fail(tr('cmdBadArgs', { usage: DEF_MAP.get(cmd).usage }));
    const peer = net.findPeerByNameOrId?.(targetName);
    if (!peer) return fail(tr('cmdPeerNotFound', { player: targetName }));
    if (cmd === 'kick') {
      const reason = args.slice(1).join(' ') || tr('mpKickedDefault');
      net.kickPeer(peer.id, reason);
      return ok(tr('cmdKickedPeer', { player: peer.name }));
    }
    if (cmd === 'perm') {
      const role = String(args[1] || '').toLowerCase();
      if (role !== 'builder' && role !== 'visitor') return fail(tr('cmdBadArgs', { usage: DEF_MAP.get('perm').usage }));
      net.setPeerPermission(peer.id, role);
      return ok(tr('cmdPermChanged', { player: peer.name, role }));
    }
    const nextMuted = !peer.muted;
    net.setPeerMuted(peer.id, nextMuted);
    return ok(tr(nextMuted ? 'cmdMutedPeer' : 'cmdUnmutedPeer', { player: peer.name }));
  }

  return fail(tr('cmdUnknown', { cmd: parsed.rawName }));
}
