// Phase 20 資料驅動雙語對話樹、聚落聲望解鎖、動態委託任務版（最多追蹤 3 個）與小地圖標記（純邏輯，不碰 DOM，絕不 import npc.js 或 worldgen.js）。
import { B } from './constants.js';
import { addItem } from './inventory.js';
import { SETTLEMENT_CULTURES, findNearestStructure } from './structures.js';

export const MAX_ACTIVE_QUESTS = 3;

export const QUEST_STATUS = Object.freeze({
  AVAILABLE: 'available',
  ACTIVE: 'active',
  READY: 'ready_to_turn_in',
  COMPLETED: 'completed',
});

export const REPUTATION_TIERS = Object.freeze([
  Object.freeze({ min: 0,  id: 'stranger', name: '初識旅人',   enName: 'Visitor' }),
  Object.freeze({ min: 15, id: 'friendly', name: '友善匠友',   enName: 'Friendly' }),
  Object.freeze({ min: 30, id: 'trusted',  name: '信賴盟友',   enName: 'Trusted Ally' }),
  Object.freeze({ min: 60, id: 'honored',  name: '星城守護者', enName: 'Honored Guardian' }),
]);

export const DIALOGUE_TREES = Object.freeze({
  builder: Object.freeze({
    root: 'greet',
    nodes: Object.freeze({
      greet: Object.freeze({
        text: Object.freeze({
          'zh-Hant': '歡迎來到聚落！屋樑與石橋總在修繕中，若你想添磚加瓦或購買建築藍圖，隨時找我。',
          en: 'Welcome to our settlement! Roofs and stone bridges always need tending—browse my blueprints or trade raw materials anytime.',
        }),
        choices: Object.freeze([
          Object.freeze({ id: 'shop', label: Object.freeze({ 'zh-Hant': '打開建築商鋪', en: 'Open Builder Shop' }), action: 'open_shop' }),
          Object.freeze({ id: 'lore', label: Object.freeze({ 'zh-Hant': '打聽聚落建造與聲望', en: 'Ask about Settlement Lore & Reputation' }), next: 'lore' }),
          Object.freeze({ id: 'quests', label: Object.freeze({ 'zh-Hant': '查看木材／照明委託', en: 'Check Timber & Lighting Quests' }), action: 'open_quests' }),
          Object.freeze({ id: 'bye', label: Object.freeze({ 'zh-Hant': '稍後再聊', en: 'Farewell' }), action: 'close' }),
        ]),
      }),
      lore: Object.freeze({
        text: Object.freeze({
          'zh-Hant': '在聚落周邊建造屋舍並點亮燈籠或火把，居民都會記住你的善意；聲望達 30 以上就能解鎖黑曜磚、海晶燈與原創材質樣式捲軸！',
          en: 'Building shelters and lighting lanterns near the village raises your local reputation. Reaching 30 unlocks Obsidian Bricks, Sea Lanterns, and Artisan Style Scrolls!',
        }),
        choices: Object.freeze([
          Object.freeze({ id: 'shop_from_lore', label: Object.freeze({ 'zh-Hant': '前往交易', en: 'Trade Now' }), action: 'open_shop' }),
          Object.freeze({ id: 'back', label: Object.freeze({ 'zh-Hant': '返回', en: 'Back' }), next: 'greet' }),
        ]),
      }),
    }),
  }),
  blacksmith: Object.freeze({
    root: 'greet',
    nodes: Object.freeze({
      greet: Object.freeze({
        text: Object.freeze({
          'zh-Hant': '爐火正旺！想鍛造精鐵長劍、修補受損的高階裝備，或是討論討伐地下石像嗎？',
          en: 'The kiln is roaring! Need Iron gear, repairs for worn high-tier equipment, or a bounty on cavern golems?',
        }),
        choices: Object.freeze([
          Object.freeze({ id: 'shop', label: Object.freeze({ 'zh-Hant': '購買鍛造兵器與錠塊', en: 'Browse Weapons & Ingots' }), action: 'open_shop' }),
          Object.freeze({ id: 'repair', label: Object.freeze({ 'zh-Hant': '修補手持裝備（4 星晶幣）', en: 'Repair Held Gear (4 Star Coins)' }), action: 'repair' }),
          Object.freeze({ id: 'rumor', label: Object.freeze({ 'zh-Hant': '詢問深層礦脈與石像消息', en: 'Ask about Cavern Golems' }), next: 'rumor' }),
          Object.freeze({ id: 'bye', label: Object.freeze({ 'zh-Hant': '離開鍛爐', en: 'Leave Forge' }), action: 'close' }),
        ]),
      }),
      rumor: Object.freeze({
        text: Object.freeze({
          'zh-Hant': '深板岩洞窟裡遊蕩著晶蝕傀儡，箭矢難傷其甲，唯有十字鎬能擊碎晶殼！',
          en: 'Crystal Golems guard deep veins. Arrows glance off their shells—strike them with a Pickaxe to shatter their guard!',
        }),
        choices: Object.freeze([
          Object.freeze({ id: 'quests', label: Object.freeze({ 'zh-Hant': '查看討伐委託', en: 'View Hunt Quests' }), action: 'open_quests' }),
          Object.freeze({ id: 'back', label: Object.freeze({ 'zh-Hant': '返回', en: 'Back' }), next: 'greet' }),
        ]),
      }),
    }),
  }),
  cartographer: Object.freeze({
    root: 'greet',
    nodes: Object.freeze({
      greet: Object.freeze({
        text: Object.freeze({
          'zh-Hant': '星盤的弧線從不說謊。我這裡收購古星殘片，也能標記沉沒古星城與遠方首領神壇的座標。',
          en: 'Astrolabe arcs never lie. I buy Ancient Relic Shards and chart Sunken Astrolabes and distant Boss Altars.',
        }),
        choices: Object.freeze([
          Object.freeze({ id: 'shop', label: Object.freeze({ 'zh-Hant': '星象卷軸與契約交易', en: 'Charts & Seals Shop' }), action: 'open_shop' }),
          Object.freeze({ id: 'quests', label: Object.freeze({ 'zh-Hant': '領取探索沉沒古城委託', en: 'Explore Sunken Astrolabe Quest' }), action: 'open_quests' }),
          Object.freeze({ id: 'lore', label: Object.freeze({ 'zh-Hant': '詢問失落星象文明', en: 'Ask about Lost Astrolabe Ruins' }), next: 'lore' }),
          Object.freeze({ id: 'bye', label: Object.freeze({ 'zh-Hant': '收起星圖', en: 'Close Charts' }), action: 'close' }),
        ]),
      }),
      lore: Object.freeze({
        text: Object.freeze({
          'zh-Hant': '深海之下的沉沒古星城仍透著海晶燈火；接受探索委託後，右上角小地圖會自動為你標上青色目標圈！',
          en: 'Beneath deep ocean waters, Sunken Astrolabe Ruins still glow with sea lanterns. Accept my survey quest to mark the target on your minimap!',
        }),
        choices: Object.freeze([
          Object.freeze({ id: 'quests2', label: Object.freeze({ 'zh-Hant': '打開委託版', en: 'Open Quest Board' }), action: 'open_quests' }),
          Object.freeze({ id: 'back', label: Object.freeze({ 'zh-Hant': '返回', en: 'Back' }), next: 'greet' }),
        ]),
      }),
    }),
  }),
  herbalist: Object.freeze({
    root: 'greet',
    nodes: Object.freeze({
      greet: Object.freeze({
        text: Object.freeze({
          'zh-Hant': '風塵僕僕的旅人啊，需要幫你療傷回滿體力，還是帶些抗寒暖釀與瞬補精華上路？',
          en: 'Weary traveler, shall I tend your wounds to full health, or pack some Hearth Brew and Vitality Elixirs?',
        }),
        choices: Object.freeze([
          Object.freeze({ id: 'heal', label: Object.freeze({ 'zh-Hant': '免費醫療回滿生命與體溫', en: 'Full Medical Heal & Warmth' }), action: 'heal' }),
          Object.freeze({ id: 'shop', label: Object.freeze({ 'zh-Hant': '購買煉金藥劑與藥瓶', en: 'Buy Potions & Phials' }), action: 'open_shop' }),
          Object.freeze({ id: 'lore', label: Object.freeze({ 'zh-Hant': '詢問氣候防護建議', en: 'Ask about Climate Advice' }), next: 'lore' }),
          Object.freeze({ id: 'bye', label: Object.freeze({ 'zh-Hant': '道謝離開', en: 'Thank & Leave' }), action: 'close' }),
        ]),
      }),
      lore: Object.freeze({
        text: Object.freeze({
          'zh-Hant': '雪原會讓體溫跌破 20 度，沙漠與熾核地淵則會使體溫過高。隨身帶瓶抗熱涼露與抗寒暖釀准沒錯。',
          en: 'Taiga chills drop body temperature below 20°, while deserts and Pyroclasm overheat you. Carry Frost Dew and Ember Hearth Brew!',
        }),
        choices: Object.freeze([
          Object.freeze({ id: 'shop2', label: Object.freeze({ 'zh-Hant': '挑選藥劑', en: 'Browse Remedies' }), action: 'open_shop' }),
          Object.freeze({ id: 'back', label: Object.freeze({ 'zh-Hant': '返回', en: 'Back' }), next: 'greet' }),
        ]),
      }),
    }),
  }),
  wandering_astrologer: Object.freeze({
    root: 'greet',
    nodes: Object.freeze({
      greet: Object.freeze({
        text: Object.freeze({
          'zh-Hant': '我隨星辰遷徙於各座聚落之間。行囊裡有星光提燈、維度鑰匙，以及專為高聲望旅人留存的原創材質樣式捲軸！',
          en: 'I migrate between settlements beneath the twin moons. I carry Starlight Lanterns, Gate Keys, and rare Style Scrolls for trusted friends!',
        }),
        choices: Object.freeze([
          Object.freeze({ id: 'shop', label: Object.freeze({ 'zh-Hant': '打開星象奇珍商鋪', en: 'Open Astrolabe Curios' }), action: 'open_shop' }),
          Object.freeze({ id: 'quests', label: Object.freeze({ 'zh-Hant': '接取護送商隊委託', en: 'Caravan Escort Quest' }), action: 'open_quests' }),
          Object.freeze({ id: 'rumor', label: Object.freeze({ 'zh-Hant': '詢問行商路線與樣式捲軸', en: 'Ask about Caravan Routes & Scrolls' }), next: 'rumor' }),
          Object.freeze({ id: 'bye', label: Object.freeze({ 'zh-Hant': '祝旅途順風', en: 'Safe Travels' }), action: 'close' }),
        ]),
      }),
      rumor: Object.freeze({
        text: Object.freeze({
          'zh-Hant': '我每隔兩日就會換到另一座聚落歇腳；若你協助護送商隊或在聚落累積 30 點聲望，珍藏的材質樣式捲軸就屬於你！',
          en: 'I travel to a new settlement every two days. Escort our caravan or reach 30 reputation to unlock my Artisan Style Scroll!',
        }),
        choices: Object.freeze([
          Object.freeze({ id: 'shop2', label: Object.freeze({ 'zh-Hant': '看看珍品', en: 'View Curios' }), action: 'open_shop' }),
          Object.freeze({ id: 'back', label: Object.freeze({ 'zh-Hant': '返回', en: 'Back' }), next: 'greet' }),
        ]),
      }),
    }),
  }),
  star_sentinel: Object.freeze({
    root: 'greet',
    nodes: Object.freeze({
      greet: Object.freeze({
        text: Object.freeze({
          'zh-Hant': '入夜或雷暴來襲時，村人會返屋掩門，由我們星衛巡邏外圍。想尋找可靠的同行冒險同伴嗎？',
          en: 'At night or during storms, residents shelter indoors while Sentinels guard the perimeter. Seeking a loyal adventure companion?',
        }),
        choices: Object.freeze([
          Object.freeze({ id: 'recruit', label: Object.freeze({ 'zh-Hant': '招募冒險同伴（12 星晶幣或同行契約印）', en: 'Recruit Companion (12 Coins or Seal)' }), action: 'recruit_companion' }),
          Object.freeze({ id: 'quests', label: Object.freeze({ 'zh-Hant': '查看守望討伐委託', en: 'Check Defense Bounties' }), action: 'open_quests' }),
          Object.freeze({ id: 'bye', label: Object.freeze({ 'zh-Hant': '繼續警戒', en: 'Stay Vigilant' }), action: 'close' }),
        ]),
      }),
    }),
  }),
  companion: Object.freeze({
    root: 'greet',
    nodes: Object.freeze({
      greet: Object.freeze({
        text: Object.freeze({
          'zh-Hant': '隨時待命！你可以切換我的行動指令（跟隨／駐守／主動索敵／手持提燈照亮洞窟），或為我換上備用武器與護甲。',
          en: 'Ready at your side! Toggle my stance (Follow / Stay / Active Aggro / Hold Lantern) or equip me with spare weapons and armor.',
        }),
        choices: Object.freeze([
          Object.freeze({ id: 'panel', label: Object.freeze({ 'zh-Hant': '打開同伴指令與裝備面板', en: 'Open Companion Stance & Gear' }), action: 'open_companion' }),
          Object.freeze({ id: 'bye', label: Object.freeze({ 'zh-Hant': '出發吧', en: 'Let us Move' }), action: 'close' }),
        ]),
      }),
    }),
  }),
});

export const QUEST_DEFS = Object.freeze([
  Object.freeze({
    id: 'q_timber_supply',
    kind: 'collect',
    culture: 'coastal_port',
    giverRole: 'builder',
    title: '海港木樑補給',
    enTitle: 'Harbor Timber Supply',
    desc: '採集 8 根橡木原木交給聚落建築工匠加固碼頭與屋舍。',
    enDesc: 'Gather 8 Oak Logs for the Settlement Mason to reinforce docks and houses.',
    targetItemId: B.Log,
    targetCount: 8,
    rewards: Object.freeze({ items: Object.freeze([[1112, 8]]), reputation: 15 }),
  }),
  Object.freeze({
    id: 'q_crystal_harvest',
    kind: 'collect',
    culture: 'crystal_camp',
    giverRole: 'builder',
    title: '營地微光點燈',
    enTitle: 'Lanterns for the Camp',
    desc: '準備 4 份共鳴晶粉照亮地下與山林營地，換取星光提燈。',
    enDesc: 'Collect 4 Crystal Shards to light the camp and earn a Starlight Lantern.',
    targetItemId: 1006,
    targetCount: 4,
    rewards: Object.freeze({ items: Object.freeze([[1112, 10], [1113, 1]]), reputation: 20 }),
  }),
  Object.freeze({
    id: 'q_iron_forging',
    kind: 'collect',
    culture: 'desert_oasis',
    giverRole: 'blacksmith',
    title: '商隊精鐵鍛件',
    enTitle: 'Caravan Iron Forging',
    desc: '於熔煉窯冶煉 4 塊精鐵錠協助鐵匠修補商隊車軸。',
    enDesc: 'Smelt 4 Iron Ingots in a Kiln to repair caravan axles.',
    targetItemId: 1003,
    targetCount: 4,
    rewards: Object.freeze({ items: Object.freeze([[1112, 12]]), reputation: 15 }),
  }),
  Object.freeze({
    id: 'q_sunken_astrolabe',
    kind: 'explore_ruin',
    culture: 'coastal_port',
    giverRole: 'cartographer',
    title: '尋找沉沒古星城',
    enTitle: 'Locate the Sunken Astrolabe',
    desc: '依小地圖青色目標標記探索深海中的沉沒古星城遺跡（進入 40 格內）。',
    enDesc: 'Follow the cyan minimap target to survey a Sunken Astrolabe Ruin within 40m.',
    targetStructure: 'sunken_astrolabe',
    targetRadius: 40,
    targetCount: 1,
    rewards: Object.freeze({ items: Object.freeze([[1112, 16], [1114, 2]]), reputation: 25 }),
  }),
  Object.freeze({
    id: 'q_biome_cherry',
    kind: 'explore_biome',
    culture: 'cherry_shrine',
    giverRole: 'cartographer',
    title: '櫻林與星螢巡禮',
    enTitle: 'Survey Cherry & Mycelia Wilds',
    desc: '踏足櫻花林（Cherry Grove）或星螢蕈林（Luminescent Mycelia）生態域繪製新圖誌。',
    enDesc: 'Explore a Cherry Grove or Luminescent Mycelia biome to update our charts.',
    targetBiomes: Object.freeze(['cherry_grove', 'luminescent_mycelia']),
    targetCount: 1,
    rewards: Object.freeze({ items: Object.freeze([[1112, 10]]), reputation: 15 }),
  }),
  Object.freeze({
    id: 'q_crystal_golem_hunt',
    kind: 'kill',
    culture: 'crystal_camp',
    giverRole: 'star_sentinel',
    title: '驅逐晶蝕傀儡',
    enTitle: 'Clear Crystal Golems',
    desc: '討伐 2 隻威脅礦道的「晶蝕傀儡」（或熾核鍛甲兵／影霧潛行者），可贏得同行契約印！',
    enDesc: 'Slay 2 Crystal Golems (or Pyrite Sentinels / Umbra Stalkers) to earn a Contract Seal.',
    targetMobs: Object.freeze(['crystal_golem', 'pyrite_sentinel', 'umbra_stalker']),
    targetCount: 2,
    rewards: Object.freeze({ items: Object.freeze([[1112, 18], [1115, 1]]), reputation: 25 }),
  }),
  Object.freeze({
    id: 'q_caravan_escort',
    kind: 'escort',
    culture: 'desert_oasis',
    giverRole: 'wandering_astrologer',
    title: '護送星象商隊',
    enTitle: 'Escort the Starlight Caravan',
    desc: '守護流浪星象商隊平安抵達目標座標（或護衛 30 秒不倒下），獲得星晶幣與契約印！',
    enDesc: 'Escort the wandering astrologer safely to the destination without letting the caravan fall.',
    targetCount: 30,
    rewards: Object.freeze({ items: Object.freeze([[1112, 20], [1115, 1]]), reputation: 30 }),
  }),
  Object.freeze({
    id: 'q_boss_warden',
    kind: 'kill',
    culture: 'aether_observatory',
    giverRole: 'cartographer',
    title: '鎮壓古代首領異變',
    enTitle: 'Quell Ancient Guardian',
    desc: '討伐古林樹心巨像、深海星盤巨獸或雲穹風暴執政官（任一），取得原創材質樣式捲軸！',
    enDesc: 'Defeat Sylvan Heartwarden, Abyssal Leviathan, or Aether Archon for an Artisan Style Scroll.',
    targetMobs: Object.freeze(['sylvan_heartwarden', 'abyssal_leviathan', 'aether_archon', 'crystal_monarch']),
    targetCount: 1,
    rewards: Object.freeze({ items: Object.freeze([[1112, 35], [1116, 1]]), reputation: 35 }),
  }),
  Object.freeze({
    id: 'q_aether_blossoms',
    kind: 'collect',
    culture: 'aether_observatory',
    giverRole: 'herbalist',
    title: '雲穹星花採集',
    enTitle: 'Aether Sky Blossom Harvest',
    desc: '前往雲穹浮界採集 4 朵「雲穹星花」帶回觀星聚落，換取秘銀與星螢誘餌。',
    enDesc: 'Gather 4 Sky Blossoms in Aetheris to earn Aetherium and Glow Bait.',
    targetItemId: B.SkyBlossom,
    targetCount: 4,
    rewards: Object.freeze({ items: Object.freeze([[1112, 14], [1017, 1], [1146, 4]]), reputation: 20 }),
  }),
  Object.freeze({
    id: 'q_pyro_foundry_ore',
    kind: 'collect',
    culture: 'pyro_foundry',
    giverRole: 'blacksmith',
    title: '熾核炎鋼淬煉',
    enTitle: 'Pyroclasm Foundry Ingots',
    desc: '在熾核地淵鍛造 3 塊「熾核炎鋼錠」交付鍛匠據點，獲得恆溫靈露與星晶幣。',
    enDesc: 'Smelt 3 Pyrite Core Ingots in Pyroclasm for Lotus Elixirs and Star Coins.',
    targetItemId: 1018,
    targetCount: 3,
    rewards: Object.freeze({ items: Object.freeze([[1112, 22], [1132, 2]]), reputation: 25 }),
  }),
  Object.freeze({
    id: 'q_astral_hunt',
    kind: 'kill',
    culture: 'astral_enclave',
    giverRole: 'star_sentinel',
    title: '淨化星淵裂影',
    enTitle: 'Purge Astral Rift Shades',
    desc: '在星淵裂境擊敗 3 隻星淵敵怪（星淵暗影／虛空水蛭／稜鏡潛獵者）守護隱修院！',
    enDesc: 'Defeat 3 Astral Rift hostiles (Shade / Void Leech / Prism Stalker) to guard the Enclave.',
    targetMobs: Object.freeze(['astral_shade', 'void_leech', 'prism_stalker']),
    targetCount: 3,
    rewards: Object.freeze({ items: Object.freeze([[1112, 28], [1013, 4], [1116, 1]]), reputation: 30 }),
  }),
]);

export const QUEST_MAP = Object.freeze(Object.fromEntries(QUEST_DEFS.map(q => [q.id, q])));

function emptyReputation() {
  const rep = {};
  for (const c of Object.keys(SETTLEMENT_CULTURES)) rep[c] = 0;
  return rep;
}

export class QuestSystem {
  active = {};
  completed = new Set();
  trackedOrder = [];
  reputation = emptyReputation();
  unlockedBlueprints = new Set();
  _buildRepCooldown = new Map();

  getQuestStatus(questId) {
    if (this.completed.has(questId)) return QUEST_STATUS.COMPLETED;
    const act = this.active[questId];
    if (act) {
      return act.progress >= act.targetCount ? QUEST_STATUS.READY : QUEST_STATUS.ACTIVE;
    }
    return QUEST_STATUS.AVAILABLE;
  }

  getAvailableQuests(culture = null) {
    return QUEST_DEFS.filter(q => this.getQuestStatus(q.id) === QUEST_STATUS.AVAILABLE && (!culture || q.culture === culture));
  }

  getActiveList() {
    return this.trackedOrder.map(id => this.active[id]).filter(Boolean);
  }

  getReputation(culture) {
    return this.reputation[culture] ?? 0;
  }

  getReputationTier(culture) {
    const val = this.getReputation(culture);
    let tier = REPUTATION_TIERS[0];
    for (const t of REPUTATION_TIERS) {
      if (val >= t.min) tier = t;
    }
    return tier;
  }

  addReputation(culture, delta) {
    if (!culture || !Number.isFinite(delta)) return 0;
    const prev = this.reputation[culture] ?? 0;
    const next = Math.max(0, Math.round(prev + delta));
    this.reputation[culture] = next;
    if (next >= 30) {
      this.unlockedBlueprints.add('style_scroll');
      this.unlockedBlueprints.add('obsidian_brick');
    }
    if (next >= 40) {
      this.unlockedBlueprints.add('sea_lantern');
    }
    return next;
  }

  acceptQuest(questId, targetHint = null, playerPos = null, seed = 0, sampleColFn = null) {
    const def = QUEST_MAP[questId];
    if (!def) return { ok: false, reason: 'unknown_quest' };
    if (this.completed.has(questId)) return { ok: false, reason: 'already_completed' };
    if (this.active[questId]) return { ok: false, reason: 'already_active' };
    if (Object.keys(this.active).length >= MAX_ACTIVE_QUESTS) {
      return { ok: false, reason: 'max_active_quests' };
    }

    let target = targetHint && Number.isFinite(targetHint.x) && Number.isFinite(targetHint.z)
      ? { x: targetHint.x, y: Number.isFinite(targetHint.y) ? targetHint.y : 64, z: targetHint.z, dim: targetHint.dim || 'overworld' }
      : null;

    if (!target && def.kind === 'explore_ruin' && def.targetStructure && typeof sampleColFn === 'function') {
      const px = playerPos?.x ?? 0;
      const pz = playerPos?.z ?? 0;
      const found = findNearestStructure(px, pz, seed, sampleColFn, def.targetStructure);
      if (found) target = { x: found.x, y: found.y, z: found.z, dim: 'overworld' };
    }

    const entry = {
      id: def.id,
      kind: def.kind,
      culture: def.culture,
      title: def.title,
      enTitle: def.enTitle,
      progress: 0,
      targetCount: def.targetCount,
      target,
      acceptedAt: Date.now(),
    };
    this.active[questId] = entry;
    this.trackedOrder.push(questId);
    return { ok: true, quest: entry };
  }

  abandonQuest(questId) {
    if (!this.active[questId]) return false;
    delete this.active[questId];
    this.trackedOrder = this.trackedOrder.filter(id => id !== questId);
    return true;
  }

  isReadyToTurnIn(questId) {
    const act = this.active[questId];
    return Boolean(act && act.progress >= act.targetCount && !this.completed.has(questId));
  }

  turnInQuest(questId, inventory = null, addItemFn = addItem) {
    if (this.completed.has(questId)) {
      return { ok: false, reason: 'already_completed' };
    }
    const act = this.active[questId];
    const def = QUEST_MAP[questId];
    if (!act || !def) {
      return { ok: false, reason: 'not_active' };
    }
    if (act.progress < act.targetCount) {
      return { ok: false, reason: 'objectives_incomplete' };
    }

    const rewardItems = def.rewards?.items ?? [];
    if (Array.isArray(inventory) && typeof addItemFn === 'function') {
      const sim = inventory.map(s => (s ? { ...s } : null));
      for (const [rid, rqty] of rewardItems) {
        if (addItemFn(sim, rid, rqty) !== 0) {
          return { ok: false, reason: 'inventory_full' };
        }
      }
      for (const [rid, rqty] of rewardItems) {
        addItemFn(inventory, rid, rqty);
      }
    }

    delete this.active[questId];
    this.trackedOrder = this.trackedOrder.filter(id => id !== questId);
    this.completed.add(questId);

    const repGain = def.rewards?.reputation ?? 10;
    const newRep = this.addReputation(def.culture, repGain);
    return {
      ok: true,
      questId,
      rewards: rewardItems,
      reputationGained: repGain,
      reputationTotal: newRep,
    };
  }

  onCollect(itemId, totalCount) {
    let updated = 0;
    for (const act of Object.values(this.active)) {
      const def = QUEST_MAP[act.id];
      if (!def || def.kind !== 'collect' || def.targetItemId !== itemId) continue;
      const next = Math.min(act.targetCount, Math.max(0, Math.floor(totalCount)));
      if (next !== act.progress) {
        act.progress = next;
        updated++;
      }
    }
    return updated;
  }

  syncInventoryCounts(inventory) {
    if (!Array.isArray(inventory)) return 0;
    const counts = new Map();
    for (const s of inventory) {
      if (s && s.id && s.count > 0) {
        counts.set(s.id, (counts.get(s.id) || 0) + s.count);
      }
    }
    let updated = 0;
    for (const act of Object.values(this.active)) {
      const def = QUEST_MAP[act.id];
      if (!def || def.kind !== 'collect') continue;
      const have = counts.get(def.targetItemId) || 0;
      const next = Math.min(act.targetCount, have);
      if (next !== act.progress) {
        act.progress = next;
        updated++;
      }
    }
    return updated;
  }

  onKill(mobType, count = 1) {
    if (!mobType || count <= 0) return 0;
    let updated = 0;
    for (const act of Object.values(this.active)) {
      const def = QUEST_MAP[act.id];
      if (!def || def.kind !== 'kill') continue;
      if (Array.isArray(def.targetMobs) && def.targetMobs.includes(mobType)) {
        const next = Math.min(act.targetCount, act.progress + count);
        if (next !== act.progress) {
          act.progress = next;
          updated++;
        }
      }
    }
    return updated;
  }

  onExplore(playerPos, biome = '', nearbyStructures = [], activeDim = 'overworld') {
    if (!playerPos) return 0;
    let updated = 0;
    for (const act of Object.values(this.active)) {
      const def = QUEST_MAP[act.id];
      if (!def || act.progress >= act.targetCount) continue;

      if (def.kind === 'explore_biome' && (def.dim || 'overworld') === activeDim && Array.isArray(def.targetBiomes) && def.targetBiomes.includes(biome)) {
        act.progress = act.targetCount;
        updated++;
      } else if (def.kind === 'explore_ruin') {
        const radius = def.targetRadius ?? 40;
        let reached = false;
        if (act.target && (!act.target.dim || act.target.dim === activeDim) && Math.hypot(act.target.x - playerPos.x, act.target.z - playerPos.z) <= radius) {
          reached = true;
        } else if ((def.dim || 'overworld') === activeDim && Array.isArray(nearbyStructures)) {
          for (const st of nearbyStructures) {
            if (st && st.type === def.targetStructure && Math.hypot(st.x - playerPos.x, st.z - playerPos.z) <= radius) {
              reached = true;
              break;
            }
          }
        }
        if (reached) {
          act.progress = act.targetCount;
          updated++;
        }
      }
    }
    return updated;
  }

  onEscortStep(caravanPos, destPos = null, caravanAlive = true, dt = 1, playerPos = null) {
    let updated = 0;
    for (const act of Object.values(this.active)) {
      const def = QUEST_MAP[act.id];
      if (!def || def.kind !== 'escort') continue;
      if (!caravanAlive) {
        act.progress = 0;
        continue;
      }
      const target = destPos || act.target;
      const nearCaravan = !playerPos || !caravanPos || Math.hypot(playerPos.x - caravanPos.x, playerPos.z - caravanPos.z) <= 20;
      if (!nearCaravan) continue;

      if (target && caravanPos && Math.hypot(target.x - caravanPos.x, target.z - caravanPos.z) <= 10) {
        act.progress = act.targetCount;
        updated++;
      } else if (dt > 0 && act.progress < act.targetCount) {
        act.progress = Math.min(act.targetCount, act.progress + dt);
        updated++;
      }
    }
    return updated;
  }

  onPlayerBuildInSettlement(blockId, settlement, actionType = 'place') {
    if (!settlement || !settlement.culture || actionType !== 'place') return 0;
    const isLight = blockId === B.Lantern || blockId === B.Torch || blockId === B.GlowCrystal || blockId === B.SeaLanternBlock || blockId === B.Campfire;
    const isStruct = blockId === B.Planks || blockId === B.Cobblestone || blockId === B.Bricks || blockId === B.Glass || blockId === B.WoodDoor || blockId === B.AetherStone || blockId === B.Sandstone || blockId === B.WoodSlab || blockId === B.StoneSlab;
    if (!isLight && !isStruct) return 0;

    const prevCount = this._buildRepCooldown.get(settlement.id) || 0;
    if (prevCount >= 20) return 0;
    this._buildRepCooldown.set(settlement.id, prevCount + 1);
    return this.addReputation(settlement.culture, isLight ? 3 : 1);
  }

  getMinimapMarkers(settlements = [], npcState = null) {
    const markers = [];
    const list = Array.isArray(settlements) ? settlements : [];
    const availByCulture = new Set(this.getAvailableQuests().map(q => q.culture));
    const readyByCulture = new Set(
      Object.values(this.active)
        .filter(a => a.progress >= a.targetCount)
        .map(a => a.culture),
    );

    for (const s of list) {
      if (!s || !Number.isFinite(s.ax) || !Number.isFinite(s.az)) continue;
      markers.push({
        kind: 'settlement',
        culture: s.culture,
        x: s.ax,
        z: s.az,
        dim: s.dim || 'overworld',
        color: '#f2c879',
        symbol: '⌂',
        label: s.name,
      });
      if (readyByCulture.has(s.culture)) {
        markers.push({
          kind: 'quest_turnin',
          x: s.ax + 2,
          z: s.az - 3,
          dim: s.dim || 'overworld',
          color: '#6effa8',
          symbol: '?',
        });
      } else if (availByCulture.has(s.culture)) {
        markers.push({
          kind: 'quest_available',
          x: s.ax + 2,
          z: s.az - 3,
          dim: s.dim || 'overworld',
          color: '#ffd24d',
          symbol: '!',
        });
      }
    }

    for (const id of this.trackedOrder) {
      const act = this.active[id];
      if (!act || !act.target) continue;
      markers.push({
        kind: 'quest_target',
        questId: act.id,
        x: act.target.x,
        z: act.target.z,
        dim: act.target.dim || 'overworld',
        color: '#48f8ff',
        symbol: '◎',
      });
    }

    const comp = npcState?.companion;
    if (comp && comp.recruited && Number.isFinite(comp.x) && Number.isFinite(comp.z)) {
      markers.push({
        kind: 'companion',
        x: comp.x,
        z: comp.z,
        dim: comp.dim || 'overworld',
        color: '#9cf6d8',
        symbol: '◆',
      });
    }

    return markers;
  }

  toJSON() {
    return {
      active: JSON.parse(JSON.stringify(this.active)),
      completed: [...this.completed],
      trackedOrder: [...this.trackedOrder],
      reputation: { ...this.reputation },
      unlockedBlueprints: [...this.unlockedBlueprints],
    };
  }

  static fromJSON(raw) {
    const qs = new QuestSystem();
    if (!raw || typeof raw !== 'object') return qs;

    if (raw.reputation && typeof raw.reputation === 'object') {
      for (const [k, v] of Object.entries(raw.reputation)) {
        if (k in qs.reputation && Number.isFinite(v) && v >= 0) {
          qs.reputation[k] = Math.round(v);
        }
      }
    }
    if (Array.isArray(raw.completed)) {
      for (const id of raw.completed) {
        if (typeof id === 'string' && QUEST_MAP[id]) qs.completed.add(id);
      }
    }
    if (Array.isArray(raw.unlockedBlueprints)) {
      for (const bp of raw.unlockedBlueprints) {
        if (typeof bp === 'string' && bp.trim()) qs.unlockedBlueprints.add(bp.trim());
      }
    }
    if (raw.active && typeof raw.active === 'object') {
      for (const [id, entry] of Object.entries(raw.active)) {
        if (!QUEST_MAP[id] || qs.completed.has(id) || !entry || typeof entry !== 'object') continue;
        if (Object.keys(qs.active).length >= MAX_ACTIVE_QUESTS) break;
        const def = QUEST_MAP[id];
        qs.active[id] = {
          id: def.id,
          kind: def.kind,
          culture: def.culture,
          title: def.title,
          enTitle: def.enTitle,
          progress: Math.max(0, Math.min(def.targetCount, Number(entry.progress) || 0)),
          targetCount: def.targetCount,
          target: entry.target && Number.isFinite(entry.target.x) && Number.isFinite(entry.target.z)
            ? { x: entry.target.x, y: Number.isFinite(entry.target.y) ? entry.target.y : 64, z: entry.target.z, dim: entry.target.dim || 'overworld' }
            : null,
          acceptedAt: Number.isFinite(entry.acceptedAt) ? entry.acceptedAt : Date.now(),
        };
      }
    }
    if (Array.isArray(raw.trackedOrder)) {
      qs.trackedOrder = raw.trackedOrder.filter(id => Boolean(qs.active[id])).slice(0, MAX_ACTIVE_QUESTS);
    }
    for (const id of Object.keys(qs.active)) {
      if (!qs.trackedOrder.includes(id)) qs.trackedOrder.push(id);
    }
    return qs;
  }
}
