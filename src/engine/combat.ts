// Xử lý logic chiến đấu thuần túy (immutable): rút bài, đánh bài, hiệu ứng trạng thái, kết thúc lượt

import { executeEnemyTurn } from './ai';
import { CARDS_BY_ID } from './data/cards';
import { ENEMIES_BY_ID, ENCOUNTER_POOLS } from './data/enemies';
import { createRng, hashSeed, pickOne, shuffle } from './rng';
import type {
  CardDefinition,
  CardInstance,
  CombatFxEvent,
  CombatState,
  EnemyInstance,
  MapNodeType,
  RunState,
  StatusType,
} from './types';

const MAX_HAND_SIZE = 10;
const BASE_DRAW_COUNT = 5;

function nextFxId(fxQueue: readonly CombatFxEvent[]): number {
  return fxQueue.length === 0 ? 1 : fxQueue[fxQueue.length - 1].id + 1;
}

// Tạo bản sao trạng thái rỗng cho đơn vị mới
function emptyStatuses() {
  return { overclock: 0, memory_leak: 0, firewall: 0 };
}

// Rút count lá bài từ drawPile; tự động xào discardPile nếu drawPile cạn
export function drawCards(
  state: CombatState,
  count: number,
  seedContext: number,
): CombatState {
  if (count <= 0) return state;

  let drawPile = [...state.drawPile];
  let discardPile = [...state.discardPile];
  const hand = [...state.hand];

  for (let i = 0; i < count; i++) {
    if (hand.length >= MAX_HAND_SIZE) break;

    if (drawPile.length === 0) {
      if (discardPile.length === 0) break;
      const rng = createRng(
        hashSeed(seedContext, state.turn, hand.length, discardPile.length, i),
      );
      drawPile = shuffle(discardPile, rng);
      discardPile = [];
    }

    const drawn = drawPile.shift();
    if (drawn) {
      hand.push(drawn);
    }
  }

  return {
    ...state,
    drawPile,
    discardPile,
    hand,
  };
}

// Tạo danh sách kẻ địch cho node chiến đấu dựa vào tầng và loại node
function createEnemiesForNode(
  nodeType: MapNodeType,
  row: number,
  seed: number,
  nodeId: string,
): EnemyInstance[] {
  const rng = createRng(hashSeed(seed, nodeId, row, nodeType));
  let enemyIds: readonly string[];

  if (nodeType === 'boss') {
    enemyIds = pickOne(ENCOUNTER_POOLS.boss, rng);
  } else if (nodeType === 'elite') {
    enemyIds = pickOne(ENCOUNTER_POOLS.elite, rng);
  } else if (row <= 2) {
    enemyIds = pickOne(ENCOUNTER_POOLS.earlyNormal, rng);
  } else {
    enemyIds = pickOne(ENCOUNTER_POOLS.lateNormal, rng);
  }

  return enemyIds.map((defId, idx) => {
    const def = ENEMIES_BY_ID[defId];
    return {
      uid: `enemy_${row}_${idx}_${defId}`,
      defId: def.id,
      name: def.name,
      tier: def.tier,
      spriteKey: def.spriteKey,
      color: def.color,
      hp: def.maxHp,
      maxHp: def.maxHp,
      block: 0,
      statuses: emptyStatuses(),
      intentIndex: 0,
      currentIntent: def.pattern[0],
    };
  });
}

// Áp dụng relic đầu lượt cho người chơi
function applyTurnStartRelics(
  state: CombatState,
  relics: readonly string[],
  seed: number,
): CombatState {
  let next = {
    ...state,
    fxQueue: [...state.fxQueue],
    combatLog: [...state.combatLog],
  };
  let fxId = nextFxId(next.fxQueue);

  if (relics.includes('backup_capacitor')) {
    next.playerBlock += 3;
    next.fxQueue.push({
      id: fxId++,
      kind: 'block',
      targetId: 'player',
      value: 3,
      label: '+3 Block',
      tone: 'cyan',
    });
    next.combatLog.push('Backup Capacitor granted 3 Block.');
  }

  if (relics.includes('turbo_cache') && next.turn === 1) {
    next.energy += 1;
    next = drawCards(next, 1, hashSeed(seed, 'turbo_cache', next.turn));
    next.combatLog.push('Turbo Cache granted +1 Energy and drew 1 card.');
  }

  return next;
}

// Khởi tạo CombatState mới khi người chơi bước vào node combat/elite/boss
export function startCombat(
  run: RunState,
  nodeType: MapNodeType,
  row: number,
  nodeId: string,
): CombatState {
  const deckRng = createRng(hashSeed(run.seed, nodeId, 'shuffle'));
  const shuffledDeck = shuffle(run.deck, deckRng);
  const enemies = createEnemiesForNode(nodeType, row, run.seed, nodeId);

  const playerStatuses = emptyStatuses();
  let playerBlock = 0;
  const fxQueue: CombatFxEvent[] = [];
  const combatLog: string[] = [`Combat started against ${enemies.map((e) => e.name).join(', ')}.`];
  let fxId = 1;

  // Kích hoạt relic đầu trận (on_battle_start)
  if (run.relics.includes('copper_heatsink')) {
    playerStatuses.overclock += 2;
    fxQueue.push({
      id: fxId++,
      kind: 'status',
      targetId: 'player',
      value: 2,
      label: '+2 Overclock',
      tone: 'yellow',
    });
    combatLog.push('Copper Heatsink granted 2 Overclock.');
  }

  if (run.relics.includes('ice_daemon')) {
    playerStatuses.firewall += 2;
    playerBlock += 4;
    if (run.relics.includes('firewall_kernel')) {
      playerBlock += 2;
    }
    fxQueue.push({
      id: fxId++,
      kind: 'status',
      targetId: 'player',
      value: 2,
      label: '+2 Firewall',
      tone: 'cyan',
    });
    combatLog.push('ICE Daemon granted 2 Firewall and Block.');
  }

  if (run.relics.includes('fault_injector')) {
    const leakStacks = 2 + (run.relics.includes('leak_amplifier') ? 1 : 0);
    for (const enemy of enemies) {
      enemy.statuses.memory_leak += leakStacks;
      fxQueue.push({
        id: fxId++,
        kind: 'status',
        targetId: enemy.uid,
        value: leakStacks,
        label: `+${leakStacks} Leak`,
        tone: 'lime',
      });
    }
    combatLog.push(`Fault Injector applied ${leakStacks} Memory Leak to all enemies.`);
  }

  let state: CombatState = {
    turn: 1,
    playerHp: run.playerHp,
    playerMaxHp: run.playerMaxHp,
    playerBlock,
    energy: run.maxEnergy,
    maxEnergy: run.maxEnergy,
    playerStatuses,
    drawPile: shuffledDeck,
    hand: [],
    discardPile: [],
    exhaustPile: [],
    enemies,
    cardsPlayedThisTurn: 0,
    damageDealtThisTurn: 0,
    playedCardIdsThisTurn: [],
    isOver: false,
    outcome: 'ongoing',
    fxQueue,
    combatLog,
  };

  state = drawCards(state, BASE_DRAW_COUNT, hashSeed(run.seed, nodeId, 1));
  state = applyTurnStartRelics(state, run.relics, run.seed);
  return state;
}

// Kiểm tra xem một lá bài trên tay có hợp lệ để đánh ngay lúc này hay không
export function canPlayCard(
  combat: CombatState,
  cardUid: string,
  targetEnemyUid?: string,
): boolean {
  if (combat.isOver || combat.outcome !== 'ongoing') return false;

  const card = combat.hand.find((c) => c.uid === cardUid);
  if (!card) return false;

  const def = CARDS_BY_ID[card.defId];
  if (!def) return false;

  if (combat.energy < def.cost) return false;
  if (def.oncePerTurn && combat.playedCardIdsThisTurn.includes(def.id)) {
    return false;
  }

  const aliveEnemies = combat.enemies.filter((e) => e.hp > 0);
  if (def.target === 'enemy') {
    if (targetEnemyUid !== undefined) {
      return aliveEnemies.some((e) => e.uid === targetEnemyUid);
    }
    return aliveEnemies.length > 0;
  }

  if (def.target === 'all_enemies') {
    return aliveEnemies.length > 0;
  }

  return true;
}

// Áp sát thương lên một kẻ địch, tính Block và phản damage nếu kẻ địch có Firewall
function dealDamageToEnemy(
  enemy: EnemyInstance,
  rawDamage: number,
  playerHp: number,
  playerBlock: number,
  fxQueue: CombatFxEvent[],
  combatLog: string[],
  nextId: () => number,
): {
  enemy: EnemyInstance;
  playerHp: number;
  playerBlock: number;
  damageDelivered: number;
} {
  if (enemy.hp <= 0) {
    return { enemy, playerHp, playerBlock, damageDelivered: 0 };
  }

  const dmg = Math.max(0, rawDamage);
  const blocked = Math.min(enemy.block, dmg);
  const remainingBlock = enemy.block - blocked;
  const hpLost = Math.min(enemy.hp, dmg - blocked);
  const updatedEnemy: EnemyInstance = {
    ...enemy,
    hp: enemy.hp - hpLost,
    block: remainingBlock,
  };

  fxQueue.push({
    id: nextId(),
    kind: 'damage',
    targetId: enemy.uid,
    value: dmg,
    label: `-${dmg}`,
    tone: 'pink',
  });

  if (updatedEnemy.hp <= 0) {
    combatLog.push(`${updatedEnemy.name} was defeated!`);
  }

  let nextPlayerHp = playerHp;
  let nextPlayerBlock = playerBlock;

  // Nếu kẻ địch có Firewall > 0, phản ngược lại sát thương khi bị tấn công
  if (enemy.statuses.firewall > 0 && nextPlayerHp > 0) {
    const reflectDmg = enemy.statuses.firewall;
    const playerBlocked = Math.min(nextPlayerBlock, reflectDmg);
    nextPlayerBlock -= playerBlocked;
    const playerHpLost = Math.min(nextPlayerHp, reflectDmg - playerBlocked);
    nextPlayerHp -= playerHpLost;

    fxQueue.push({
      id: nextId(),
      kind: 'enemy_attack',
      targetId: 'player',
      value: reflectDmg,
      label: `Reflect -${reflectDmg}`,
      tone: 'cyan',
    });
    combatLog.push(
      `${enemy.name}'s Firewall reflected ${reflectDmg} damage back.`,
    );
  }

  return {
    enemy: updatedEnemy,
    playerHp: nextPlayerHp,
    playerBlock: nextPlayerBlock,
    damageDelivered: blocked + hpLost,
  };
}

// Thực thi một lá bài hợp lệ và trả về CombatState mới cùng lượng sát thương gây ra
export function executePlayCard(
  combat: CombatState,
  cardUid: string,
  relics: readonly string[],
  seed: number,
  targetEnemyUid?: string,
): { combat: CombatState; damageDealt: number; playedDef: CardDefinition } {
  const cardIndex = combat.hand.findIndex((c) => c.uid === cardUid);
  const cardInstance = combat.hand[cardIndex] as CardInstance;
  const def = CARDS_BY_ID[cardInstance.defId];

  let playerHp = combat.playerHp;
  let playerBlock = combat.playerBlock;
  let energy = combat.energy - def.cost;
  const playerStatuses = { ...combat.playerStatuses };
  let enemies = combat.enemies.map((e) => ({
    ...e,
    statuses: { ...e.statuses },
  }));

  const hand = combat.hand.filter((_, idx) => idx !== cardIndex);
  let discardPile = [...combat.discardPile];
  const exhaustPile = [...combat.exhaustPile];
  let drawPile = [...combat.drawPile];

  const fxQueue = [...combat.fxQueue];
  const combatLog = [...combat.combatLog];
  let fxCounter = nextFxId(fxQueue);
  const nextId = () => fxCounter++;

  fxQueue.push({
    id: nextId(),
    kind: 'card_play',
    targetId: 'player',
    value: def.cost,
    label: def.name,
    tone: def.color,
  });
  combatLog.push(`Played ${def.name}.`);

  let damageDealtThisCard = 0;

  // Tìm mục tiêu đơn nếu lá bài nhắm vào 1 kẻ địch
  const resolveSingleTargetIndex = (): number => {
    if (targetEnemyUid !== undefined) {
      const idx = enemies.findIndex((e) => e.uid === targetEnemyUid && e.hp > 0);
      if (idx >= 0) return idx;
    }
    return enemies.findIndex((e) => e.hp > 0);
  };

  // Hàm hỗ trợ cộng status cho người chơi và kích hoạt relic Firewall Kernel
  const addPlayerStatus = (status: StatusType, amount: number) => {
    if (amount <= 0) return;
    playerStatuses[status] += amount;
    fxQueue.push({
      id: nextId(),
      kind: 'status',
      targetId: 'player',
      value: amount,
      label: `+${amount} ${status === 'overclock' ? 'Overclock' : status === 'firewall' ? 'Firewall' : 'Leak'}`,
      tone: status === 'overclock' ? 'yellow' : status === 'firewall' ? 'cyan' : 'lime',
    });
    if (status === 'firewall' && relics.includes('firewall_kernel')) {
      playerBlock += 2;
      fxQueue.push({
        id: nextId(),
        kind: 'block',
        targetId: 'player',
        value: 2,
        label: '+2 Block',
        tone: 'cyan',
      });
    }
  };

  // Hàm hỗ trợ cộng status cho kẻ địch và kích hoạt relic Leak Amplifier
  const addEnemyStatus = (enemyIdx: number, status: StatusType, amount: number) => {
    if (amount <= 0 || enemyIdx < 0 || enemies[enemyIdx].hp <= 0) return;
    const bonus =
      status === 'memory_leak' && relics.includes('leak_amplifier') ? 1 : 0;
    const total = amount + bonus;
    enemies[enemyIdx].statuses[status] += total;
    fxQueue.push({
      id: nextId(),
      kind: 'status',
      targetId: enemies[enemyIdx].uid,
      value: total,
      label: `+${total} ${status === 'memory_leak' ? 'Leak' : status === 'overclock' ? 'Overclock' : 'Firewall'}`,
      tone: status === 'memory_leak' ? 'lime' : status === 'overclock' ? 'yellow' : 'cyan',
    });
  };

  let pendingDraw = 0;

  for (const effect of def.effects) {
    if (playerHp <= 0) break;

    switch (effect.kind) {
      case 'damage': {
        const times = effect.times ?? 1;
        const overclockBonus = def.type === 'attack' ? playerStatuses.overclock * 2 : 0;

        if (def.target === 'all_enemies') {
          const scaleBonus = effect.scaleStatus
            ? playerStatuses[effect.scaleStatus] * (effect.scaleMultiplier ?? 1)
            : 0;
          const hitDmg = effect.amount + overclockBonus + scaleBonus;

          for (let t = 0; t < times; t++) {
            for (let i = 0; i < enemies.length; i++) {
              if (enemies[i].hp <= 0 || playerHp <= 0) continue;
              const res = dealDamageToEnemy(
                enemies[i],
                hitDmg,
                playerHp,
                playerBlock,
                fxQueue,
                combatLog,
                nextId,
              );
              enemies[i] = res.enemy;
              playerHp = res.playerHp;
              playerBlock = res.playerBlock;
              damageDealtThisCard += res.damageDelivered;
            }
          }
        } else {
          const targetIdx = resolveSingleTargetIndex();
          if (targetIdx >= 0) {
            for (let t = 0; t < times; t++) {
              if (enemies[targetIdx].hp <= 0 || playerHp <= 0) break;
              const scaleBonus = effect.scaleStatus
                ? (effect.scaleStatus === 'memory_leak'
                    ? enemies[targetIdx].statuses.memory_leak
                    : playerStatuses[effect.scaleStatus]) *
                  (effect.scaleMultiplier ?? 1)
                : 0;
              const hitDmg = effect.amount + overclockBonus + scaleBonus;

              const res = dealDamageToEnemy(
                enemies[targetIdx],
                hitDmg,
                playerHp,
                playerBlock,
                fxQueue,
                combatLog,
                nextId,
              );
              enemies[targetIdx] = res.enemy;
              playerHp = res.playerHp;
              playerBlock = res.playerBlock;
              damageDealtThisCard += res.damageDelivered;
            }
          }
        }
        break;
      }

      case 'block': {
        const scaleBonus = effect.scaleStatus
          ? playerStatuses[effect.scaleStatus] * (effect.scaleMultiplier ?? 1)
          : 0;
        const blockGain = Math.max(0, effect.amount + scaleBonus);
        playerBlock += blockGain;
        fxQueue.push({
          id: nextId(),
          kind: 'block',
          targetId: 'player',
          value: blockGain,
          label: `+${blockGain} Block`,
          tone: 'cyan',
        });
        break;
      }

      case 'apply_status': {
        if (effect.to === 'self') {
          addPlayerStatus(effect.status, effect.amount);
        } else if (effect.to === 'all_enemies') {
          for (let i = 0; i < enemies.length; i++) {
            addEnemyStatus(i, effect.status, effect.amount);
          }
        } else {
          const targetIdx = resolveSingleTargetIndex();
          addEnemyStatus(targetIdx, effect.status, effect.amount);
        }
        break;
      }

      case 'consume_status_damage': {
        const targetIdx = resolveSingleTargetIndex();
        if (targetIdx >= 0 && enemies[targetIdx].hp > 0) {
          const stacks = enemies[targetIdx].statuses[effect.status];
          enemies[targetIdx].statuses[effect.status] = 0;
          const overclockBonus =
            def.type === 'attack' ? playerStatuses.overclock * 2 : 0;
          const rawDmg = stacks * effect.damagePerStack + overclockBonus;
          const res = dealDamageToEnemy(
            enemies[targetIdx],
            rawDmg,
            playerHp,
            playerBlock,
            fxQueue,
            combatLog,
            nextId,
          );
          enemies[targetIdx] = res.enemy;
          playerHp = res.playerHp;
          playerBlock = res.playerBlock;
          damageDealtThisCard += res.damageDelivered;
        }
        break;
      }

      case 'draw': {
        pendingDraw += effect.amount;
        break;
      }

      case 'gain_energy': {
        energy += effect.amount;
        fxQueue.push({
          id: nextId(),
          kind: 'status',
          targetId: 'player',
          value: effect.amount,
          label: `+${effect.amount} Energy`,
          tone: 'yellow',
        });
        break;
      }

      case 'heal': {
        const healed = Math.min(combat.playerMaxHp - playerHp, effect.amount);
        playerHp += Math.max(0, healed);
        if (healed > 0) {
          fxQueue.push({
            id: nextId(),
            kind: 'heal',
            targetId: 'player',
            value: healed,
            label: `+${healed} HP`,
            tone: 'lime',
          });
        }
        break;
      }

      case 'damage_equal_block': {
        const targetIdx = resolveSingleTargetIndex();
        if (targetIdx >= 0 && enemies[targetIdx].hp > 0) {
          const overclockBonus =
            def.type === 'attack' ? playerStatuses.overclock * 2 : 0;
          const rawDmg = playerBlock + overclockBonus;
          const res = dealDamageToEnemy(
            enemies[targetIdx],
            rawDmg,
            playerHp,
            playerBlock,
            fxQueue,
            combatLog,
            nextId,
          );
          enemies[targetIdx] = res.enemy;
          playerHp = res.playerHp;
          playerBlock = res.playerBlock;
          damageDealtThisCard += res.damageDelivered;
        }
        break;
      }

      case 'double_status': {
        if (effect.to === 'self') {
          const current = playerStatuses[effect.status];
          if (current > 0) {
            addPlayerStatus(effect.status, current);
          }
        } else {
          const targetIdx = resolveSingleTargetIndex();
          if (targetIdx >= 0 && enemies[targetIdx].hp > 0) {
            const current = enemies[targetIdx].statuses[effect.status];
            if (current > 0) {
              enemies[targetIdx].statuses[effect.status] = current * 2;
              fxQueue.push({
                id: nextId(),
                kind: 'status',
                targetId: enemies[targetIdx].uid,
                value: current,
                label: `x2 ${effect.status === 'memory_leak' ? 'Leak' : effect.status}`,
                tone: 'lime',
              });
            }
          }
        }
        break;
      }

      case 'purge_self_leak': {
        const stacks = playerStatuses.memory_leak;
        playerStatuses.memory_leak = 0;
        const bonusBlock = stacks * effect.blockPerStack;
        if (bonusBlock > 0) {
          playerBlock += bonusBlock;
          fxQueue.push({
            id: nextId(),
            kind: 'block',
            targetId: 'player',
            value: bonusBlock,
            label: `+${bonusBlock} Block`,
            tone: 'cyan',
          });
        }
        break;
      }
    }
  }

  const nextCardsPlayedThisTurn = combat.cardsPlayedThisTurn + 1;

  // Kích hoạt relic khi đánh bài (on_card_played)
  if (playerHp > 0) {
    if (relics.includes('shield_bus') && def.type === 'skill') {
      playerBlock += 1;
      fxQueue.push({
        id: nextId(),
        kind: 'block',
        targetId: 'player',
        value: 1,
        label: '+1 Block',
        tone: 'cyan',
      });
    }

    if (
      relics.includes('packet_sniffer') &&
      nextCardsPlayedThisTurn % 4 === 0
    ) {
      const aliveIdx = enemies.findIndex((e) => e.hp > 0);
      if (aliveIdx >= 0) {
        const res = dealDamageToEnemy(
          enemies[aliveIdx],
          4,
          playerHp,
          playerBlock,
          fxQueue,
          combatLog,
          nextId,
        );
        enemies[aliveIdx] = res.enemy;
        playerHp = res.playerHp;
        playerBlock = res.playerBlock;
        damageDealtThisCard += res.damageDelivered;
        combatLog.push('Packet Sniffer dealt 4 bonus damage.');
      }
    }
  }

  // Đưa lá bài vừa đánh vào đúng pile (exhaust, power biến mất khỏi vòng lặp, hoặc discard)
  if (def.exhaust) {
    exhaustPile.push(cardInstance);
  } else if (def.type !== 'power') {
    discardPile.push(cardInstance);
  }

  const playedCardIdsThisTurn = [...combat.playedCardIdsThisTurn, def.id];

  let nextCombat: CombatState = {
    ...combat,
    playerHp: Math.max(0, playerHp),
    playerBlock,
    energy,
    playerStatuses,
    drawPile,
    hand,
    discardPile,
    exhaustPile,
    enemies,
    cardsPlayedThisTurn: nextCardsPlayedThisTurn,
    damageDealtThisTurn: combat.damageDealtThisTurn + damageDealtThisCard,
    playedCardIdsThisTurn,
    fxQueue,
    combatLog: combatLog.slice(-40),
  };

  // Rút bài sau khi giải quyết lá bài (nếu trận đấu chưa kết thúc)
  const allEnemiesDead = nextCombat.enemies.every((e) => e.hp <= 0);
  const playerDead = nextCombat.playerHp <= 0;

  if (!playerDead && !allEnemiesDead && pendingDraw > 0) {
    nextCombat = drawCards(
      nextCombat,
      pendingDraw,
      hashSeed(seed, nextCombat.turn, nextCardsPlayedThisTurn, def.id),
    );
  }

  if (playerDead) {
    nextCombat = {
      ...nextCombat,
      isOver: true,
      outcome: 'defeat',
    };
  } else if (allEnemiesDead) {
    nextCombat = {
      ...nextCombat,
      isOver: true,
      outcome: 'victory',
    };
  }

  return {
    combat: nextCombat,
    damageDealt: damageDealtThisCard,
    playedDef: def,
  };
}

// Kết thúc lượt người chơi: giữ Block theo Firewall, giảm Overclock, chạy lượt địch, rồi bắt đầu lượt mới
export function resolveEndPlayerTurn(
  combat: CombatState,
  relics: readonly string[],
  seed: number,
): CombatState {
  if (combat.isOver || combat.outcome !== 'ongoing') {
    return combat;
  }

  const playerStatuses = { ...combat.playerStatuses };
  const retainedBlock =
    playerStatuses.firewall > 0
      ? Math.min(combat.playerBlock, playerStatuses.firewall * 3)
      : 0;

  // Cuối lượt người chơi: giảm 1 stack Overclock
  if (playerStatuses.overclock > 0) {
    playerStatuses.overclock = Math.max(0, playerStatuses.overclock - 1);
  }

  // Giữ lại các lá có thuộc tính retain, bỏ phần còn lại vào discardPile
  const keptInHand: CardInstance[] = [];
  const toDiscard: CardInstance[] = [];
  for (const card of combat.hand) {
    const def = CARDS_BY_ID[card.defId];
    if (def?.retain) {
      keptInHand.push(card);
    } else {
      toDiscard.push(card);
    }
  }

  let afterPlayerEnd: CombatState = {
    ...combat,
    playerBlock: retainedBlock,
    playerStatuses,
    hand: keptInHand,
    discardPile: [...combat.discardPile, ...toDiscard],
  };

  // Thực thi lượt của tất cả kẻ địch
  afterPlayerEnd = executeEnemyTurn(afterPlayerEnd);
  if (afterPlayerEnd.isOver) {
    return afterPlayerEnd;
  }

  // Bắt đầu lượt mới của người chơi
  const nextTurn = afterPlayerEnd.turn + 1;
  const nextStatuses = { ...afterPlayerEnd.playerStatuses };
  const fxQueue = [...afterPlayerEnd.fxQueue];
  const combatLog = [...afterPlayerEnd.combatLog];
  let fxId = nextFxId(fxQueue);
  let playerHp = afterPlayerEnd.playerHp;

  // Đầu lượt mới: giảm 1 stack Firewall
  if (nextStatuses.firewall > 0) {
    nextStatuses.firewall = Math.max(0, nextStatuses.firewall - 1);
  }

  // Đầu lượt mới: Memory Leak gây mất HP trực tiếp (xuyên Block), sau đó giảm 1 stack
  if (nextStatuses.memory_leak > 0) {
    const leakDmg = nextStatuses.memory_leak;
    playerHp = Math.max(0, playerHp - leakDmg);
    nextStatuses.memory_leak = Math.max(0, leakDmg - 1);
    fxQueue.push({
      id: fxId++,
      kind: 'enemy_attack',
      targetId: 'player',
      value: leakDmg,
      label: `Leak -${leakDmg}`,
      tone: 'lime',
    });
    combatLog.push(`Memory Leak dealt ${leakDmg} HP loss.`);

    if (playerHp <= 0) {
      return {
        ...afterPlayerEnd,
        turn: nextTurn,
        playerHp: 0,
        playerStatuses: nextStatuses,
        isOver: true,
        outcome: 'defeat',
        fxQueue,
        combatLog: combatLog.slice(-40),
      };
    }
  }

  let nextState: CombatState = {
    ...afterPlayerEnd,
    turn: nextTurn,
    playerHp,
    energy: afterPlayerEnd.maxEnergy,
    playerStatuses: nextStatuses,
    cardsPlayedThisTurn: 0,
    damageDealtThisTurn: 0,
    playedCardIdsThisTurn: [],
    fxQueue,
    combatLog: combatLog.slice(-40),
  };

  nextState = applyTurnStartRelics(nextState, relics, seed);
  nextState = drawCards(nextState, BASE_DRAW_COUNT, hashSeed(seed, 'turn', nextTurn));

  return nextState;
}
