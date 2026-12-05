// Bộ mô phỏng Monte Carlo chạy 1.000 lượt không giao diện để kiểm tra cân bằng bài và phát hiện vòng lặp vô hạn

import {
  ALL_CARDS,
  CARDS_BY_ID,
  canPlayCard,
  claimTreasure,
  createRun,
  endPlayerTurn,
  getCardDefinition,
  getReachableNodeIds,
  pickDraftCard,
  playCard,
  resolveMysteryChoice,
  resolveRestAction,
  selectMapNode,
  skipDraft,
} from '../src/engine/index';
import type {
  CardDefinition,
  CardInstance,
  CombatState,
  EnemyInstance,
  MapNode,
  MapNodeType,
  RunState,
} from '../src/engine/types';

const TOTAL_RUNS = 1000;
const NEAR_INFINITE_CARD_LIMIT = 15;
const HARD_INFINITE_CARD_LIMIT = 50;
const DEGENERATE_OTK_DAMAGE = 120;
const MAX_TURNS_PER_COMBAT = 80;

interface CardAggregateStats {
  id: string;
  timesDrafted: number;
  timesPlayed: number;
  runsInDeck: number;
  winsInDeck: number;
  infiniteFlags: number;
  otkFlags: number;
}

interface TurnAnomaly {
  seed: number;
  turn: number;
  cardsPlayed: number;
  damageDealt: number;
  cardIds: string[];
}

// Tính tổng sát thương dự kiến từ tất cả kẻ địch còn sống trong lượt tới
function estimateIncomingDamage(combat: CombatState): number {
  let total = 0;
  for (const enemy of combat.enemies) {
    if (enemy.hp <= 0) continue;
    // Nếu kẻ địch chết vì Memory Leak trước khi đánh thì bỏ qua
    if (enemy.statuses.memory_leak >= enemy.hp) continue;

    const intent = enemy.currentIntent;
    const ocBonus = enemy.statuses.overclock * 2;
    if (
      intent.kind === 'attack' ||
      intent.kind === 'attack_and_leak' ||
      intent.kind === 'attack_and_defend'
    ) {
      total += Math.max(0, intent.value + ocBonus);
    } else if (intent.kind === 'multi_attack') {
      const hits = intent.hits ?? 2;
      total += Math.max(0, intent.value + ocBonus) * hits;
    }
  }
  return total;
}

// Ước lượng sát thương gây ra bởi 1 lá bài lên mục tiêu (hoặc tổng lên tất cả địch)
function estimateCardDamage(
  combat: CombatState,
  def: CardDefinition,
  target?: EnemyInstance,
): number {
  let totalDmg = 0;
  const ocBonus = def.type === 'attack' ? combat.playerStatuses.overclock * 2 : 0;

  for (const effect of def.effects) {
    if (effect.kind === 'damage') {
      const times = effect.times ?? 1;
      if (def.target === 'all_enemies') {
        const scaleBonus = effect.scaleStatus
          ? combat.playerStatuses[effect.scaleStatus] * (effect.scaleMultiplier ?? 1)
          : 0;
        const perEnemy = Math.max(0, effect.amount + ocBonus + scaleBonus);
        const aliveCount = combat.enemies.filter((e) => e.hp > 0).length;
        totalDmg += perEnemy * times * aliveCount;
      } else if (target && target.hp > 0) {
        const scaleBonus = effect.scaleStatus
          ? (effect.scaleStatus === 'memory_leak'
              ? target.statuses.memory_leak
              : combat.playerStatuses[effect.scaleStatus]) *
            (effect.scaleMultiplier ?? 1)
          : 0;
        const perHit = Math.max(0, effect.amount + ocBonus + scaleBonus);
        totalDmg += perHit * times;
      }
    } else if (effect.kind === 'consume_status_damage' && target && target.hp > 0) {
      const stacks = target.statuses[effect.status];
      totalDmg += Math.max(0, stacks * effect.damagePerStack + ocBonus);
    } else if (effect.kind === 'damage_equal_block' && target && target.hp > 0) {
      totalDmg += Math.max(0, combat.playerBlock + ocBonus);
    }
  }

  return totalDmg;
}

// Đếm số hiệu ứng Block và Status của một lá bài
function summarizeCardEffects(def: CardDefinition) {
  let blockGain = 0;
  let drawAmt = 0;
  let energyGain = 0;
  let healAmt = 0;
  let selfOverclock = 0;
  let selfFirewall = 0;
  let enemyLeak = 0;
  let doublesOverclock = false;
  let doublesLeak = false;
  let purgesSelfLeak = false;

  for (const eff of def.effects) {
    switch (eff.kind) {
      case 'block':
        blockGain += eff.amount;
        break;
      case 'draw':
        drawAmt += eff.amount;
        break;
      case 'gain_energy':
        energyGain += eff.amount;
        break;
      case 'heal':
        healAmt += eff.amount;
        break;
      case 'apply_status':
        if (eff.to === 'self') {
          if (eff.status === 'overclock') selfOverclock += eff.amount;
          if (eff.status === 'firewall') selfFirewall += eff.amount;
        } else if (eff.status === 'memory_leak') {
          enemyLeak += eff.amount;
        }
        break;
      case 'double_status':
        if (eff.to === 'self' && eff.status === 'overclock') doublesOverclock = true;
        if (eff.to === 'target' && eff.status === 'memory_leak') doublesLeak = true;
        break;
      case 'purge_self_leak':
        purgesSelfLeak = true;
        break;
      default:
        break;
    }
  }

  return {
    blockGain,
    drawAmt,
    energyGain,
    healAmt,
    selfOverclock,
    selfFirewall,
    enemyLeak,
    doublesOverclock,
    doublesLeak,
    purgesSelfLeak,
  };
}

// Chọn node tiếp theo trên bản đồ dựa trên tỷ lệ HP hiện tại
function chooseNextMapNode(run: RunState): MapNode | null {
  const reachableIds = getReachableNodeIds(run.map);
  if (reachableIds.length === 0) return null;

  const nodes = reachableIds
    .map((id) => run.map.nodes.find((n) => n.id === id))
    .filter((n): n is MapNode => Boolean(n));

  if (nodes.length === 0) return null;
  if (nodes.length === 1) return nodes[0];

  const hpRatio = run.playerHp / run.playerMaxHp;

  let priority: Record<MapNodeType, number>;
  if (hpRatio < 0.55) {
    // HP thấp: ưu tiên nghỉ ngơi hoặc rương/sự kiện an toàn
    priority = { rest: 100, treasure: 80, mystery: 65, combat: 50, elite: 10, boss: 0 };
  } else if (hpRatio >= 0.7) {
    // HP khỏe: ưu tiên rương hoặc săn Elite kiếm cổ vật
    priority = { treasure: 100, elite: 90, combat: 70, mystery: 60, rest: 20, boss: 0 };
  } else {
    // HP trung bình: ưu tiên combat thường hoặc treasure/mystery
    priority = { combat: 90, treasure: 85, mystery: 70, rest: 55, elite: 35, boss: 0 };
  }

  nodes.sort((a, b) => priority[b.type] - priority[a.type]);
  return nodes[0];
}

// Chấm điểm nước đi trong combat cho từng cặp (lá bài, mục tiêu)
function pickBestCombatPlay(
  combat: CombatState,
): { cardUid: string; targetEnemyUid?: string; score: number } | null {
  const aliveEnemies = combat.enemies.filter((e) => e.hp > 0);
  if (aliveEnemies.length === 0) return null;

  const incomingDmg = estimateIncomingDamage(combat);
  const unblockedIncoming = Math.max(0, incomingDmg - combat.playerBlock);
  const totalEnemyHp = aliveEnemies.reduce((sum, e) => sum + e.hp + e.block, 0);
  const cardsRemainingInCycle = combat.drawPile.length + combat.discardPile.length;
  const hasShieldSlamInHand = combat.hand.some(
    (c) => c.defId === 'shield_slam' && combat.energy >= 2,
  );
  const hasAttackInHand = combat.hand.some((c) => {
    const d = CARDS_BY_ID[c.defId];
    return d?.type === 'attack' && d.cost <= combat.energy;
  });

  let best: { cardUid: string; targetEnemyUid?: string; score: number } | null = null;

  for (const card of combat.hand) {
    const def = getCardDefinition(card.defId);
    const targets: Array<EnemyInstance | undefined> =
      def.target === 'enemy' ? aliveEnemies : [undefined];

    for (const target of targets) {
      if (!canPlayCard(combat, card.uid, target?.uid)) continue;

      const summary = summarizeCardEffects(def);
      const rawDmg = estimateCardDamage(combat, def, target);

      let score = 0;

      // 1. Đánh giá sát thương và khả năng kết liễu mục tiêu
      if (def.target === 'all_enemies') {
        const kills = aliveEnemies.filter(
          (e) => rawDmg / aliveEnemies.length >= e.hp + e.block,
        ).length;
        const allDead = aliveEnemies.every(
          (e) => estimateCardDamage(combat, def) / aliveEnemies.length >= e.hp + e.block,
        );
        if (allDead) {
          score += 500;
        } else {
          score += kills * 80 + rawDmg * 1.4;
        }
      } else if (target) {
        const effectiveHp = target.hp + target.block;
        const cappedDmg = Math.min(rawDmg, effectiveHp);
        const killsTarget = rawDmg >= effectiveHp;
        // Giảm ưu tiên đánh vào kẻ địch có Firewall nếu chưa cần kết liễu
        const firewallPenalty =
          !killsTarget && target.statuses.firewall > 0 && combat.playerBlock === 0
            ? target.statuses.firewall * 2.5
            : 0;

        if (killsTarget && aliveEnemies.length === 1) {
          score += 500;
        } else if (killsTarget) {
          score += 110 + cappedDmg * 1.5;
        } else {
          score += cappedDmg * 1.4 - firewallPenalty;
        }

        // Core Dump chỉ nên đánh khi có Memory Leak cao hoặc kết liễu được địch
        if (def.id === 'core_dump') {
          if (target.statuses.memory_leak === 0 && !killsTarget) {
            score -= 20;
          } else if (killsTarget) {
            score += 90;
          } else if (target.statuses.memory_leak >= 4) {
            score += 20;
          }
        }
      }

      // 2. Shield Slam nên chờ sau khi đã tích đủ Block
      if (def.id === 'shield_slam' && combat.playerBlock === 0 && !hasAttackInHand) {
        score -= 10;
      }

      // 3. Đánh giá tăng Energy và Rút bài
      if (summary.energyGain > 0) {
        const usableCards = combat.hand.length - 1 + summary.drawAmt;
        if (usableCards > 0) {
          score += summary.energyGain * 22;
        }
      }
      if (summary.drawAmt > 0 && cardsRemainingInCycle > 0 && combat.hand.length < 10) {
        score += summary.drawAmt * (combat.energy - def.cost > 0 || def.cost === 0 ? 12 : 3);
      }

      // 4. Thiết lập Overclock khi trận đấu còn kéo dài
      if (summary.selfOverclock > 0 && totalEnemyHp > 12) {
        score += summary.selfOverclock * (hasAttackInHand ? 11 : 7);
      }
      if (summary.doublesOverclock) {
        score += combat.playerStatuses.overclock >= 3 ? combat.playerStatuses.overclock * 9 : -15;
      }

      // 5. Thiết lập Firewall
      if (summary.selfFirewall > 0 && totalEnemyHp > 10) {
        score += summary.selfFirewall * (unblockedIncoming > 0 ? 8 : 5);
      }

      // 6. Gây Memory Leak cho kẻ địch máu trâu
      if (summary.enemyLeak > 0) {
        if (def.target === 'all_enemies') {
          const livingHighHp = aliveEnemies.filter((e) => e.hp > 10).length;
          score += livingHighHp * summary.enemyLeak * 4.5;
        } else if (target && target.hp > 10) {
          score += summary.enemyLeak * 4.5;
        }
      }
      if (summary.doublesLeak && target) {
        score += target.statuses.memory_leak >= 4 ? target.statuses.memory_leak * 6 : -15;
      }

      // 7. Đánh giá Block khi địch sắp tấn công (hoặc để giữ bằng Firewall / đập Shield Slam)
      if (summary.blockGain > 0 || summary.purgesSelfLeak) {
        const leakBlock = summary.purgesSelfLeak ? combat.playerStatuses.memory_leak * 4 : 0;
        const totalBlock = summary.blockGain + leakBlock;
        const blockedIncoming = Math.min(unblockedIncoming, totalBlock);
        const retainedValue =
          combat.playerStatuses.firewall > 0 ? Math.min(totalBlock, 6) * 0.6 : 0;
        const slamSynergy = hasShieldSlamInHand ? totalBlock * 0.9 : 0;
        score += blockedIncoming * 2.1 + retainedValue + slamSynergy;
        if (summary.purgesSelfLeak && combat.playerStatuses.memory_leak > 0) {
          score += combat.playerStatuses.memory_leak * 4;
        }
      }

      // 8. Hồi máu nếu đang thiếu HP
      if (summary.healAmt > 0) {
        const missingHp = combat.playerMaxHp - combat.playerHp;
        score += Math.min(missingHp, summary.healAmt) * 2.0;
      }

      // Ưu tiên đánh lá 0-cost có ích và giữ Hot Patch nếu không còn đủ energy tận dụng lá rút
      if (def.id === 'hot_patch' && combat.energy === 1 && unblockedIncoming === 0) {
        score -= 8;
      }
      if (def.cost === 0 && score > 0) {
        score += 4;
      }

      if (score > 1 && (!best || score > best.score)) {
        best = { cardUid: card.uid, targetEnemyUid: target?.uid, score };
      }
    }
  }

  return best;
}

// Chấm điểm lá bài khi Draft dựa trên synergy với bộ bài hiện tại
function scoreDraftCandidate(card: CardDefinition, deck: readonly CardInstance[]): number {
  let overclockSupport = 0;
  let leakSupport = 0;
  let firewallSupport = 0;
  let drawSupport = 0;

  for (const inst of deck) {
    const d = CARDS_BY_ID[inst.defId];
    if (!d) continue;
    for (const eff of d.effects) {
      if (eff.kind === 'apply_status') {
        if (eff.status === 'overclock') overclockSupport += eff.amount;
        if (eff.status === 'memory_leak') leakSupport += eff.amount;
        if (eff.status === 'firewall') firewallSupport += eff.amount;
      }
      if (eff.kind === 'draw') drawSupport += eff.amount;
    }
  }

  let baseScore = 0;
  switch (card.id) {
    case 'root_override':
      baseScore = 95;
      break;
    case 'voltage_spike':
      baseScore = 85;
      break;
    case 'overdrive_loop':
      baseScore = 82;
      break;
    case 'zero_day_exploit':
      baseScore = 76 + overclockSupport * 2.5;
      break;
    case 'iron_citadel':
      baseScore = 74 + firewallSupport * 1.5;
      break;
    case 'aegis_daemon':
      baseScore = 68 + firewallSupport * 1.5;
      break;
    case 'exponential_clock':
      baseScore = overclockSupport >= 4 ? 86 : 45;
      break;
    case 'cascade_leak':
      baseScore = leakSupport >= 4 ? 84 : 42;
      break;
    case 'thermal_discharge':
      baseScore = 62 + firewallSupport * 3.0;
      break;
    case 'hot_patch':
      baseScore = 70;
      break;
    case 'cache_hit':
      baseScore = 68;
      break;
    case 'kernel_panic':
      baseScore = 58 + leakSupport * 2.5;
      break;
    case 'core_dump':
      baseScore = 50 + leakSupport * 2.5;
      break;
    case 'shield_slam':
      baseScore = 54 + firewallSupport * 2.0;
      break;
    case 'static_wall':
      baseScore = 62;
      break;
    case 'bastion_port':
      baseScore = 56;
      break;
    case 'fork_bomb':
      baseScore = 60 + leakSupport * 1.5;
      break;
    case 'corrupt_packet':
      baseScore = 55 + leakSupport * 1.5;
      break;
    case 'leak_injection':
      baseScore = 52 + leakSupport * 1.5;
      break;
    case 'dirty_read':
      baseScore = 54 + leakSupport * 1.2;
      break;
    case 'turbo_thread':
      baseScore = 56 + overclockSupport * 1.2;
      break;
    case 'bit_shredder':
      baseScore = 50 + overclockSupport * 2.0;
      break;
    case 'thread_jab':
      baseScore = 52 + overclockSupport * 1.5 + drawSupport * 1.5;
      break;
    case 'heap_spray':
      baseScore = 50;
      break;
    case 'buffer_sweep':
      baseScore = 52;
      break;
    case 'proxy_cloak':
      baseScore = 48;
      break;
    case 'sanitizer_flush':
      baseScore = 44;
      break;
    default:
      baseScore = 45;
  }

  // Giảm nhẹ nếu đã có nhiều bản sao cùng lá
  const copies = deck.filter((c) => c.defId === card.id).length;
  baseScore -= copies * 12;

  return baseScore;
}

// Chọn lựa phương án trong sự kiện Mystery
function pickMysteryChoiceId(run: RunState): string {
  const event = run.mystery;
  if (!event) return '';
  const hp = run.playerHp;

  switch (event.id) {
    case 'rogue_compiler':
      return hp > 34 && run.deck.length < 22 ? 'extract_payload' : 'patch_firmware';
    case 'abandoned_cache':
      return hp > 36 ? 'crack_vault' : 'wipe_logs';
    case 'overclock_shrine':
      return hp < run.playerMaxHp * 0.6 || run.deck.length >= 18
        ? 'expand_bus'
        : 'install_module';
    case 'corrupted_terminal':
      return run.maxEnergy < 4 && hp > 34 ? 'overvolt_core' : 'safe_disconnect';
    default:
      return event.choices[0].id;
  }
}

// Định dạng số phần trăm gọn gàng
function pct(value: number, total: number): string {
  if (total === 0) return '0.0%';
  return `${((value / total) * 100).toFixed(1)}%`;
}

// Chạy mô phỏng toàn bộ 1.000 lượt và in báo cáo cân bằng
function runSimulation() {
  const cardStats = new Map<string, CardAggregateStats>();
  for (const card of ALL_CARDS) {
    cardStats.set(card.id, {
      id: card.id,
      timesDrafted: 0,
      timesPlayed: 0,
      runsInDeck: 0,
      winsInDeck: 0,
      infiniteFlags: 0,
      otkFlags: 0,
    });
  }

  let wins = 0;
  let bossReached = 0;
  let bossKilled = 0;
  let totalFloors = 0;
  let totalTurns = 0;
  let totalCardsPlayed = 0;
  let maxCardsInOneTurn = 0;
  let maxSingleTurnDamage = 0;
  let nearInfiniteTurns = 0; // cardsPlayedThisTurn >= 15
  let infiniteTurnViolations = 0; // cardsPlayedThisTurn >= 50
  let degenerateOtkTurns = 0; // damageDealtThisTurn >= 120
  const anomalies: TurnAnomaly[] = [];

  for (let seed = 1; seed <= TOTAL_RUNS; seed++) {
    let run = createRun(seed);
    const seenInDeck = new Set<string>(run.deck.map((c) => c.defId));
    let safetyStepBudget = 2000;

    while (run.phase !== 'victory' && run.phase !== 'defeat' && safetyStepBudget > 0) {
      safetyStepBudget--;

      if (run.phase === 'map') {
        const nextNode = chooseNextMapNode(run);
        if (!nextNode) break;
        if (nextNode.type === 'boss') {
          bossReached++;
        }
        run = selectMapNode(run, nextNode.id);
      } else if (run.phase === 'combat' && run.combat) {
        let combatTurns = 0;

        while (run.phase === 'combat' && run.combat && combatTurns < MAX_TURNS_PER_COMBAT) {
          combatTurns++;
          totalTurns++;

          let forcedInfiniteBreak = false;
          // Chơi bài liên tục cho đến khi hết nước đi tốt hoặc chạm ngưỡng an toàn 50 lá/lượt
          while (run.phase === 'combat' && run.combat) {
            if (run.combat.cardsPlayedThisTurn >= HARD_INFINITE_CARD_LIMIT) {
              infiniteTurnViolations++;
              forcedInfiniteBreak = true;
              break;
            }

            const play = pickBestCombatPlay(run.combat);
            if (!play) break;

            const cardInst = run.combat.hand.find((c) => c.uid === play.cardUid);
            if (cardInst) {
              const st = cardStats.get(cardInst.defId);
              if (st) st.timesPlayed++;
            }

            run = playCard(run, play.cardUid, play.targetEnemyUid);
          }

          // Ghi nhận thống kê của lượt vừa xong (cả trường hợp trận kết thúc giữa lượt)
          const finishedCombat = run.combat;
          if (finishedCombat) {
            const turnCards = finishedCombat.cardsPlayedThisTurn;
            const turnDmg = finishedCombat.damageDealtThisTurn;
            const turnCardIds = finishedCombat.playedCardIdsThisTurn;

            totalCardsPlayed += turnCards;
            if (turnCards > maxCardsInOneTurn) maxCardsInOneTurn = turnCards;
            if (turnDmg > maxSingleTurnDamage) maxSingleTurnDamage = turnDmg;

            const isNearInf = turnCards >= NEAR_INFINITE_CARD_LIMIT;
            const isOtk = turnDmg >= DEGENERATE_OTK_DAMAGE;

            if (isNearInf) {
              nearInfiniteTurns++;
              for (const cid of new Set(turnCardIds)) {
                const st = cardStats.get(cid);
                if (st) st.infiniteFlags++;
              }
            }
            if (isOtk) {
              degenerateOtkTurns++;
              for (const cid of new Set(turnCardIds)) {
                const st = cardStats.get(cid);
                if (st) st.otkFlags++;
              }
            }
            if (isNearInf || isOtk || forcedInfiniteBreak) {
              anomalies.push({
                seed,
                turn: finishedCombat.turn,
                cardsPlayed: turnCards,
                damageDealt: turnDmg,
                cardIds: [...turnCardIds],
              });
            }
          }

          if (run.phase === 'combat' && run.combat) {
            run = endPlayerTurn(run);
          }
        }

        // Bảo vệ nếu vượt quá số lượt tối đa trong một trận
        if (run.phase === 'combat') {
          break;
        }
      } else if (run.phase === 'draft' && run.draft) {
        const scored = run.draft.cards
          .map((c) => ({ card: c, score: scoreDraftCandidate(c, run.deck) }))
          .sort((a, b) => b.score - a.score);

        const bestPick = scored[0];
        const mustSkipForDeckSize =
          run.deck.length >= 22 && !(bestPick.card.rarity === 'rare' && bestPick.score >= 78);

        if (mustSkipForDeckSize) {
          run = skipDraft(run);
        } else {
          const st = cardStats.get(bestPick.card.id);
          if (st) st.timesDrafted++;
          seenInDeck.add(bestPick.card.id);
          run = pickDraftCard(run, bestPick.card.id);
        }
      } else if (run.phase === 'rest') {
        if (run.playerHp < run.playerMaxHp * 0.72) {
          run = resolveRestAction(run, 'heal');
        } else {
          const starter = run.deck.find((c) => CARDS_BY_ID[c.defId]?.rarity === 'starter');
          run = resolveRestAction(run, 'purge', starter?.uid);
        }
      } else if (run.phase === 'treasure') {
        run = claimTreasure(run);
      } else if (run.phase === 'mystery') {
        const beforeIds = new Set(run.deck.map((c) => c.uid));
        const choiceId = pickMysteryChoiceId(run);
        run = resolveMysteryChoice(run, choiceId);
        for (const c of run.deck) {
          if (!beforeIds.has(c.uid)) {
            const st = cardStats.get(c.defId);
            if (st) st.timesDrafted++;
            seenInDeck.add(c.defId);
          }
        }
      }
    }

    const isWin = run.phase === 'victory';
    if (isWin) {
      wins++;
      bossKilled++;
    }
    totalFloors += run.stats.floorsCleared;

    // Ghi nhận thống kê tỷ lệ thắng của từng lá có mặt trong deck của lượt chạy này
    for (const cardId of seenInDeck) {
      const st = cardStats.get(cardId);
      if (st) {
        st.runsInDeck++;
        if (isWin) st.winsInDeck++;
      }
    }
  }

  const overallWinRate = (wins / TOTAL_RUNS) * 100;
  const avgFloor = totalFloors / TOTAL_RUNS;
  const avgCardsPerTurn = totalTurns > 0 ? totalCardsPlayed / totalTurns : 0;

  console.log('================================================================');
  console.log('STACK BREAKER — MONTE CARLO BALANCE REPORT (1,000 HEADLESS RUNS)');
  console.log('================================================================');
  console.log(`Total Runs:              ${TOTAL_RUNS}`);
  console.log(`Win Rate:                ${overallWinRate.toFixed(2)}% (${wins}/${TOTAL_RUNS})`);
  console.log(`Boss Reached Rate:       ${pct(bossReached, TOTAL_RUNS)} (${bossReached}/${TOTAL_RUNS})`);
  console.log(`Boss Kill Rate:          ${pct(bossKilled, TOTAL_RUNS)} (${bossKilled}/${TOTAL_RUNS})`);
  console.log(`Average Floor Reached:   ${avgFloor.toFixed(2)}`);
  console.log(`Average Cards/Turn:      ${avgCardsPerTurn.toFixed(2)}`);
  console.log(`Max Cards in One Turn:   ${maxCardsInOneTurn}`);
  console.log(`Max Single-Turn Damage:  ${maxSingleTurnDamage}`);
  console.log(`Near-Infinite (>=15):    ${nearInfiniteTurns} turns`);
  console.log(`Hard Infinite (>=50):    ${infiniteTurnViolations} violations`);
  console.log(`Degenerate OTK (>=120):  ${degenerateOtkTurns} turns`);
  console.log('');

  console.log('PER-CARD BALANCE TABLE (ALL 30 CARDS)');
  console.log(
    `${'ID'.padEnd(20)} | ${'Rarity'.padEnd(8)} | ${'Draft'.padStart(5)} | ${'Played'.padStart(6)} | ${'InRuns'.padStart(6)} | ${'Win%'.padStart(6)} | ${'Delta'.padStart(7)} | ${'InfFlag'.padStart(7)} | ${'OTKFlag'.padStart(7)}`,
  );
  console.log('-'.repeat(94));

  const flagged: Array<{ id: string; reasons: string[] }> = [];

  for (const card of ALL_CARDS) {
    const st = cardStats.get(card.id)!;
    const winRateInDeck = st.runsInDeck > 0 ? (st.winsInDeck / st.runsInDeck) * 100 : 0;
    const delta = st.runsInDeck > 0 ? winRateInDeck - overallWinRate : 0;
    const deltaStr = `${delta >= 0 ? '+' : ''}${delta.toFixed(1)}%`;

    console.log(
      `${card.id.padEnd(20)} | ${card.rarity.padEnd(8)} | ${String(st.timesDrafted).padStart(5)} | ${String(st.timesPlayed).padStart(6)} | ${String(st.runsInDeck).padStart(6)} | ${winRateInDeck.toFixed(1).padStart(5)}% | ${deltaStr.padStart(7)} | ${String(st.infiniteFlags).padStart(7)} | ${String(st.otkFlags).padStart(7)}`,
    );

    const reasons: string[] = [];
    if (st.infiniteFlags > 0) {
      reasons.push(`infiniteFlags=${st.infiniteFlags}`);
    }
    if (st.otkFlags > 0) {
      reasons.push(`otkFlags=${st.otkFlags}`);
    }
    if (st.runsInDeck >= 50 && delta > 15) {
      reasons.push(`winRateDelta=${deltaStr} (> +15%)`);
    }
    if (reasons.length > 0) {
      flagged.push({ id: card.id, reasons });
    }
  }

  console.log('');
  console.log('FLAGGED CARDS SUMMARY');
  console.log('----------------------------------------------------------------');
  if (flagged.length === 0) {
    console.log('NONE — No infinite loops, OTK anomalies, or >+15% win-rate outliers.');
  } else {
    for (const f of flagged) {
      console.log(`- ${f.id}: ${f.reasons.join(', ')}`);
    }
  }

  if (anomalies.length > 0) {
    console.log('');
    console.log('SAMPLE ANOMALOUS TURNS (up to 5):');
    for (const a of anomalies.slice(0, 5)) {
      console.log(
        `  Seed ${a.seed} Turn ${a.turn}: ${a.cardsPlayed} cards, ${a.damageDealt} dmg -> [${a.cardIds.join(', ')}]`,
      );
    }
  }
}

runSimulation();
