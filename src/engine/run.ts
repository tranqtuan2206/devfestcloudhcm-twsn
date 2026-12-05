// Quản lý vòng đời toàn bộ RunState (khởi tạo run, di chuyển bản đồ, chiến đấu, draft, rest, treasure, mystery)

import {
  canPlayCard,
  executePlayCard,
  resolveEndPlayerTurn,
  startCombat,
} from './combat';
import { ALL_CARDS, CARDS_BY_ID, STARTER_DECK_IDS } from './data/cards';
import { MYSTERY_EVENTS } from './data/events';
import { ALL_RELICS, RELICS_BY_ID } from './data/relics';
import { generateMap, getReachableNodeIds } from './mapGen';
import { createRng, hashSeed, normalizeSeed, pickOne } from './rng';
import type {
  CardDefinition,
  CardInstance,
  CardRarity,
  CombatState,
  DraftReward,
  RelicDefinition,
  RunState,
} from './types';

const INITIAL_MAX_HP = 75;
const INITIAL_MAX_ENERGY = 3;
const DRAFT_SKIP_HEAL = 6;

// Tạo UID duy nhất cho lá bài thêm vào bộ bài trong quá trình chơi
function makeCardInstance(defId: string, index: number, seed: number): CardInstance {
  return {
    uid: `card_${seed}_${index}_${defId}`,
    defId,
  };
}

// Lấy định nghĩa lá bài theo ID
export function getCardDefinition(defId: string): CardDefinition {
  const def = CARDS_BY_ID[defId];
  if (!def) {
    throw new Error(`Không tìm thấy định nghĩa lá bài: ${defId}`);
  }
  return def;
}

// Lấy định nghĩa cổ vật theo ID
export function getRelicDefinition(relicId: string): RelicDefinition {
  const def = RELICS_BY_ID[relicId];
  if (!def) {
    throw new Error(`Không tìm thấy định nghĩa cổ vật: ${relicId}`);
  }
  return def;
}

// Khởi tạo một lượt chạy (RunState) mới với seed xác định hoặc ngẫu nhiên
export function createRun(seed?: number): RunState {
  const normalizedSeed = normalizeSeed(seed);
  const deck: CardInstance[] = STARTER_DECK_IDS.map((defId, idx) =>
    makeCardInstance(defId, idx + 1, normalizedSeed),
  );

  return {
    seed: normalizedSeed,
    phase: 'map',
    playerHp: INITIAL_MAX_HP,
    playerMaxHp: INITIAL_MAX_HP,
    maxEnergy: INITIAL_MAX_ENERGY,
    deck,
    relics: [],
    map: generateMap(normalizedSeed),
    combat: null,
    draft: null,
    mystery: null,
    lastNotice: null,
    stats: {
      floorsCleared: 0,
      enemiesDefeated: 0,
      cardsPlayed: 0,
      totalDamageDealt: 0,
      highestSingleTurnDamage: 0,
      maxCardsInOneTurn: 0,
    },
  };
}

// Chọn 3 lá bài thưởng khác nhau (không phải starter), ưu tiên rarity theo độ khó
function buildDraftReward(run: RunState, isElite: boolean): DraftReward {
  const rng = createRng(
    hashSeed(run.seed, run.map.currentNodeId ?? 'none', run.stats.floorsCleared, 'draft'),
  );

  const byRarity: Record<Exclude<CardRarity, 'starter'>, CardDefinition[]> = {
    common: ALL_CARDS.filter((c) => c.rarity === 'common'),
    uncommon: ALL_CARDS.filter((c) => c.rarity === 'uncommon'),
    rare: ALL_CARDS.filter((c) => c.rarity === 'rare'),
  };

  const picked: CardDefinition[] = [];
  const usedIds = new Set<string>();

  for (let i = 0; i < 3; i++) {
    const roll = rng();
    let targetRarity: Exclude<CardRarity, 'starter'>;
    if (isElite) {
      targetRarity = roll < 0.35 ? 'common' : roll < 0.75 ? 'uncommon' : 'rare';
    } else {
      targetRarity = roll < 0.55 ? 'common' : roll < 0.88 ? 'uncommon' : 'rare';
    }

    const pool = byRarity[targetRarity].filter((c) => !usedIds.has(c.id));
    const fallbackPool = ALL_CARDS.filter(
      (c) => c.rarity !== 'starter' && !usedIds.has(c.id),
    );
    const chosen = pickOne(pool.length > 0 ? pool : fallbackPool, rng);
    usedIds.add(chosen.id);
    picked.push(chosen);
  }

  let relic: RelicDefinition | undefined;
  if (isElite) {
    const unowned = ALL_RELICS.filter((r) => !run.relics.includes(r.id));
    if (unowned.length > 0) {
      relic = pickOne(unowned, rng);
    }
  }

  return {
    cards: picked,
    relic,
    bonusHpOnSkip: DRAFT_SKIP_HEAL,
  };
}

// Xử lý khi chiến thắng một trận đấu: kích hoạt relic on_victory, kiểm tra Boss hoặc mở Draft
function finalizeCombatVictory(run: RunState, combat: CombatState): RunState {
  let playerHp = combat.playerHp;
  let notice: string | null = null;

  // Kích hoạt relic hồi máu sau trận thắng (on_victory)
  if (run.relics.includes('medkit_daemon')) {
    const healed = Math.min(run.playerMaxHp - playerHp, 5);
    playerHp += Math.max(0, healed);
    notice = `Medkit Daemon restored ${healed} HP.`;
  }

  const currentNode = run.map.nodes.find((n) => n.id === run.map.currentNodeId);
  const isBoss = currentNode?.type === 'boss';
  const isElite = currentNode?.type === 'elite';

  const updatedStats = {
    ...run.stats,
    floorsCleared: run.stats.floorsCleared + 1,
    enemiesDefeated: run.stats.enemiesDefeated + combat.enemies.length,
  };

  if (isBoss) {
    return {
      ...run,
      phase: 'victory',
      playerHp,
      combat,
      draft: null,
      lastNotice: 'Mainframe Monarch defeated! Run cleared.',
      stats: updatedStats,
    };
  }

  return {
    ...run,
    phase: 'draft',
    playerHp,
    combat,
    draft: buildDraftReward(run, isElite),
    lastNotice: notice,
    stats: updatedStats,
  };
}

// Di chuyển sang một node hợp lệ trên bản đồ và kích hoạt phase tương ứng
export function selectMapNode(run: RunState, nodeId: string): RunState {
  if (run.phase !== 'map') return run;

  const reachable = getReachableNodeIds(run.map);
  if (!reachable.includes(nodeId)) return run;

  const targetNode = run.map.nodes.find((n) => n.id === nodeId);
  if (!targetNode) return run;

  const updatedNodes = run.map.nodes.map((n) =>
    n.id === nodeId ? { ...n, visited: true } : n,
  );
  const updatedMap = {
    ...run.map,
    nodes: updatedNodes,
    currentNodeId: nodeId,
  };

  const baseRun: RunState = {
    ...run,
    map: updatedMap,
    lastNotice: null,
  };

  switch (targetNode.type) {
    case 'combat':
    case 'elite':
    case 'boss': {
      const combat = startCombat(
        baseRun,
        targetNode.type,
        targetNode.row,
        targetNode.id,
      );
      return {
        ...baseRun,
        phase: 'combat',
        combat,
      };
    }
    case 'rest':
      return {
        ...baseRun,
        phase: 'rest',
      };
    case 'treasure':
      return {
        ...baseRun,
        phase: 'treasure',
      };
    case 'mystery': {
      const rng = createRng(hashSeed(run.seed, targetNode.id, 'mystery'));
      const event = pickOne(MYSTERY_EVENTS, rng);
      return {
        ...baseRun,
        phase: 'mystery',
        mystery: event,
      };
    }
  }
}

// Đánh một lá bài từ tay trong pha chiến đấu
export function playCard(
  run: RunState,
  cardUid: string,
  targetEnemyUid?: string,
): RunState {
  if (run.phase !== 'combat' || !run.combat) return run;
  if (!canPlayCard(run.combat, cardUid, targetEnemyUid)) return run;

  const { combat: nextCombat, damageDealt } = executePlayCard(
    run.combat,
    cardUid,
    run.relics,
    run.seed,
    targetEnemyUid,
  );

  const updatedStats = {
    ...run.stats,
    cardsPlayed: run.stats.cardsPlayed + 1,
    totalDamageDealt: run.stats.totalDamageDealt + damageDealt,
    highestSingleTurnDamage: Math.max(
      run.stats.highestSingleTurnDamage,
      nextCombat.damageDealtThisTurn,
    ),
    maxCardsInOneTurn: Math.max(
      run.stats.maxCardsInOneTurn,
      nextCombat.cardsPlayedThisTurn,
    ),
  };

  if (nextCombat.outcome === 'defeat') {
    return {
      ...run,
      phase: 'defeat',
      playerHp: 0,
      combat: nextCombat,
      lastNotice: 'System crashed. Defeat.',
      stats: updatedStats,
    };
  }

  if (nextCombat.outcome === 'victory') {
    return finalizeCombatVictory(
      {
        ...run,
        stats: updatedStats,
      },
      nextCombat,
    );
  }

  return {
    ...run,
    playerHp: nextCombat.playerHp,
    combat: nextCombat,
    stats: updatedStats,
  };
}

// Kết thúc lượt của người chơi và xử lý lượt của kẻ địch
export function endPlayerTurn(run: RunState): RunState {
  if (run.phase !== 'combat' || !run.combat) return run;
  if (run.combat.isOver || run.combat.outcome !== 'ongoing') return run;

  const nextCombat = resolveEndPlayerTurn(run.combat, run.relics, run.seed);

  if (nextCombat.outcome === 'defeat') {
    return {
      ...run,
      phase: 'defeat',
      playerHp: 0,
      combat: nextCombat,
      lastNotice: 'System crashed. Defeat.',
    };
  }

  if (nextCombat.outcome === 'victory') {
    return finalizeCombatVictory(run, nextCombat);
  }

  return {
    ...run,
    playerHp: nextCombat.playerHp,
    combat: nextCombat,
  };
}

// Chọn 1 lá bài từ phần thưởng Draft sau trận đấu
export function pickDraftCard(run: RunState, cardDefId: string): RunState {
  if (run.phase !== 'draft' || !run.draft) return run;

  const valid =
    run.draft.cards.some((c) => c.id === cardDefId) || Boolean(CARDS_BY_ID[cardDefId]);
  if (!valid) return run;

  const nextIndex = run.deck.length + run.stats.floorsCleared * 10 + 1;
  const newCard = makeCardInstance(cardDefId, nextIndex, run.seed);
  const nextRelics =
    run.draft.relic && !run.relics.includes(run.draft.relic.id)
      ? [...run.relics, run.draft.relic.id]
      : run.relics;

  const pickedDef = getCardDefinition(cardDefId);

  return {
    ...run,
    phase: 'map',
    deck: [...run.deck, newCard],
    relics: nextRelics,
    combat: null,
    draft: null,
    lastNotice: run.draft.relic
      ? `Added ${pickedDef.name} and Relic ${run.draft.relic.name}.`
      : `Added ${pickedDef.name} to deck.`,
  };
}

// Bỏ qua việc chọn bài để hồi bonusHpOnSkip HP (vẫn nhận Relic nếu có)
export function skipDraft(run: RunState): RunState {
  if (run.phase !== 'draft' || !run.draft) return run;

  const healed = Math.min(
    run.playerMaxHp - run.playerHp,
    run.draft.bonusHpOnSkip,
  );
  const nextHp = run.playerHp + Math.max(0, healed);
  const nextRelics =
    run.draft.relic && !run.relics.includes(run.draft.relic.id)
      ? [...run.relics, run.draft.relic.id]
      : run.relics;

  return {
    ...run,
    phase: 'map',
    playerHp: nextHp,
    relics: nextRelics,
    combat: null,
    draft: null,
    lastNotice: `Skipped card draft and restored ${healed} HP.`,
  };
}

// Xử lý trạm nghỉ (Rest): hồi 30% Max HP hoặc xóa 1 lá bài khỏi bộ bài
export function resolveRestAction(
  run: RunState,
  action: 'heal' | 'purge',
  cardUid?: string,
): RunState {
  if (run.phase !== 'rest') return run;

  const nextStats = {
    ...run.stats,
    floorsCleared: run.stats.floorsCleared + 1,
  };

  if (action === 'heal') {
    const healAmount = Math.round(run.playerMaxHp * 0.3);
    const actualHeal = Math.min(run.playerMaxHp - run.playerHp, healAmount);
    return {
      ...run,
      phase: 'map',
      playerHp: run.playerHp + Math.max(0, actualHeal),
      lastNotice: `Restored ${actualHeal} HP at Rest Node.`,
      stats: nextStats,
    };
  }

  // Purge 1 lá bài (ưu tiên cardUid được chọn; nếu không truyền thì xóa lá đầu tiên)
  if (run.deck.length <= 1) {
    return {
      ...run,
      phase: 'map',
      lastNotice: 'Cannot purge your last remaining card.',
      stats: nextStats,
    };
  }

  const targetUid = cardUid ?? run.deck[0].uid;
  const targetCard = run.deck.find((c) => c.uid === targetUid);
  if (!targetCard) return run;

  const nextDeck = run.deck.filter((c) => c.uid !== targetUid);
  const removedName = CARDS_BY_ID[targetCard.defId]?.name ?? targetCard.defId;

  return {
    ...run,
    phase: 'map',
    deck: nextDeck,
    lastNotice: `Purged ${removedName} from deck.`,
    stats: nextStats,
  };
}

// Mở rương kho báu (Treasure): nhận 1 cổ vật chưa sở hữu (hoặc hồi 10 HP nếu đã đủ bộ)
export function claimTreasure(run: RunState): RunState {
  if (run.phase !== 'treasure') return run;

  const nextStats = {
    ...run.stats,
    floorsCleared: run.stats.floorsCleared + 1,
  };

  const unowned = ALL_RELICS.filter((r) => !run.relics.includes(r.id));
  if (unowned.length === 0) {
    const healed = Math.min(run.playerMaxHp - run.playerHp, 10);
    return {
      ...run,
      phase: 'map',
      playerHp: run.playerHp + Math.max(0, healed),
      lastNotice: `All relics owned. Recovered ${healed} HP.`,
      stats: nextStats,
    };
  }

  const rng = createRng(
    hashSeed(run.seed, run.map.currentNodeId ?? 'treasure', run.relics.length),
  );
  const relic = pickOne(unowned, rng);

  return {
    ...run,
    phase: 'map',
    relics: [...run.relics, relic.id],
    lastNotice: `Obtained Relic: ${relic.name}!`,
    stats: nextStats,
  };
}

// Giải quyết lựa chọn trong sự kiện bí ẩn (Mystery)
export function resolveMysteryChoice(run: RunState, choiceId: string): RunState {
  if (run.phase !== 'mystery' || !run.mystery) return run;

  const rng = createRng(
    hashSeed(run.seed, run.mystery.id, choiceId, run.stats.floorsCleared),
  );

  let playerHp = run.playerHp;
  let playerMaxHp = run.playerMaxHp;
  let maxEnergy = run.maxEnergy;
  let deck = [...run.deck];
  let relics = [...run.relics];
  let notice = 'Event resolved.';

  switch (choiceId) {
    case 'patch_firmware': {
      const healed = Math.min(playerMaxHp - playerHp, 12);
      playerHp += Math.max(0, healed);
      notice = `Patched firmware and restored ${healed} HP.`;
      break;
    }
    case 'extract_payload': {
      playerHp = Math.max(0, playerHp - 6);
      const rares = ALL_CARDS.filter((c) => c.rarity === 'rare');
      const card = pickOne(rares, rng);
      deck.push(
        makeCardInstance(card.id, deck.length + run.stats.floorsCleared * 10 + 1, run.seed),
      );
      notice = `Lost 6 HP and extracted Rare card: ${card.name}.`;
      break;
    }
    case 'crack_vault': {
      playerHp = Math.max(0, playerHp - 8);
      const unowned = ALL_RELICS.filter((r) => !relics.includes(r.id));
      if (unowned.length > 0) {
        const relic = pickOne(unowned, rng);
        relics.push(relic.id);
        notice = `Lost 8 HP and obtained Relic: ${relic.name}.`;
      } else {
        notice = 'Lost 8 HP, but the vault held no new relics.';
      }
      break;
    }
    case 'wipe_logs': {
      const starterIdx = deck.findIndex(
        (c) => CARDS_BY_ID[c.defId]?.rarity === 'starter',
      );
      if (starterIdx >= 0 && deck.length > 1) {
        const removed = deck[starterIdx];
        deck = deck.filter((_, i) => i !== starterIdx);
        const healed = Math.min(playerMaxHp - playerHp, 5);
        playerHp += Math.max(0, healed);
        notice = `Purged ${CARDS_BY_ID[removed.defId]?.name ?? removed.defId} and healed ${healed} HP.`;
      } else {
        const healed = Math.min(playerMaxHp - playerHp, 5);
        playerHp += Math.max(0, healed);
        notice = `Healed ${healed} HP.`;
      }
      break;
    }
    case 'expand_bus': {
      playerMaxHp += 6;
      playerHp = Math.min(playerMaxHp, playerHp + 6);
      notice = 'Gained +6 Max HP and healed 6 HP.';
      break;
    }
    case 'install_module': {
      const uncommons = ALL_CARDS.filter((c) => c.rarity === 'uncommon');
      const card = pickOne(uncommons, rng);
      deck.push(
        makeCardInstance(card.id, deck.length + run.stats.floorsCleared * 10 + 1, run.seed),
      );
      notice = `Installed Uncommon card: ${card.name}.`;
      break;
    }
    case 'overvolt_core': {
      playerHp = Math.max(0, playerHp - 10);
      if (maxEnergy < 4) {
        maxEnergy += 1;
        notice = 'Lost 10 HP and gained +1 Max Energy!';
      } else {
        playerMaxHp += 8;
        notice = 'Lost 10 HP and gained +8 Max HP.';
      }
      break;
    }
    case 'safe_disconnect': {
      const healed = Math.min(playerMaxHp - playerHp, 6);
      playerHp += Math.max(0, healed);
      notice = `Disconnected safely and healed ${healed} HP.`;
      break;
    }
    default:
      return run;
  }

  const nextStats = {
    ...run.stats,
    floorsCleared: run.stats.floorsCleared + 1,
  };

  if (playerHp <= 0) {
    return {
      ...run,
      phase: 'defeat',
      playerHp: 0,
      playerMaxHp,
      maxEnergy,
      deck,
      relics,
      mystery: null,
      lastNotice: notice,
      stats: nextStats,
    };
  }

  return {
    ...run,
    phase: 'map',
    playerHp,
    playerMaxHp,
    maxEnergy,
    deck,
    relics,
    mystery: null,
    lastNotice: notice,
    stats: nextStats,
  };
}
