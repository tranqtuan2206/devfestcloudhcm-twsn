// Logic AI của kẻ địch: xoay vòng ý định (intent) và thực thi lượt của kẻ địch

import { ENEMIES_BY_ID } from './data/enemies';
import type {
  CombatFxEvent,
  CombatState,
  EnemyInstance,
} from './types';

// Tính ID tiếp theo cho sự kiện hiệu ứng hình ảnh (FX)
function nextFxId(fxQueue: readonly CombatFxEvent[]): number {
  return fxQueue.length === 0 ? 1 : fxQueue[fxQueue.length - 1].id + 1;
}

// Chuyển sang intent kế tiếp theo pattern tuần hoàn của kẻ địch
export function advanceEnemyIntent(enemy: EnemyInstance): EnemyInstance {
  const def = ENEMIES_BY_ID[enemy.defId];
  if (!def || def.pattern.length === 0) {
    return enemy;
  }
  const nextIndex = (enemy.intentIndex + 1) % def.pattern.length;
  return {
    ...enemy,
    intentIndex: nextIndex,
    currentIntent: def.pattern[nextIndex],
  };
}

// Áp sát thương lên một đơn vị (trừ Block trước rồi mới trừ HP)
function applyDamageWithBlock(
  hp: number,
  block: number,
  rawDamage: number,
): { hp: number; block: number; hpLost: number } {
  const dmg = Math.max(0, rawDamage);
  const blocked = Math.min(block, dmg);
  const remainingBlock = block - blocked;
  const hpLost = Math.min(hp, dmg - blocked);
  return {
    hp: hp - hpLost,
    block: remainingBlock,
    hpLost,
  };
}

// Thực thi toàn bộ lượt của các kẻ địch đang sống, bao gồm tick Memory Leak và Firewall
export function executeEnemyTurn(combat: CombatState): CombatState {
  if (combat.isOver || combat.outcome !== 'ongoing') {
    return combat;
  }

  let playerHp = combat.playerHp;
  let playerBlock = combat.playerBlock;
  const playerStatuses = { ...combat.playerStatuses };
  const fxQueue = [...combat.fxQueue];
  const combatLog = [...combat.combatLog];
  let fxCounter = nextFxId(fxQueue);

  const pushFx = (
    kind: CombatFxEvent['kind'],
    targetId: string,
    value: number,
    label: string,
    tone: CombatFxEvent['tone'],
  ) => {
    fxQueue.push({ id: fxCounter++, kind, targetId, value, label, tone });
  };

  const updatedEnemies: EnemyInstance[] = [];

  for (const originalEnemy of combat.enemies) {
    // Kẻ địch đã bị hạ gục thì giữ nguyên trạng thái và bỏ qua lượt
    if (originalEnemy.hp <= 0) {
      updatedEnemies.push(originalEnemy);
      continue;
    }

    let enemy: EnemyInstance = {
      ...originalEnemy,
      statuses: { ...originalEnemy.statuses },
    };

    // Đầu lượt kẻ địch: giảm 1 Firewall từ lượt trước
    if (enemy.statuses.firewall > 0) {
      enemy.statuses.firewall = Math.max(0, enemy.statuses.firewall - 1);
    }

    // Đầu lượt kẻ địch: Memory Leak gây mất HP trực tiếp (xuyên Block), sau đó giảm 1 stack
    if (enemy.statuses.memory_leak > 0) {
      const leakDmg = enemy.statuses.memory_leak;
      enemy.hp = Math.max(0, enemy.hp - leakDmg);
      enemy.statuses.memory_leak = Math.max(0, leakDmg - 1);
      pushFx('damage', enemy.uid, leakDmg, `Leak -${leakDmg}`, 'lime');
      combatLog.push(`${enemy.name} took ${leakDmg} Memory Leak damage.`);

      if (enemy.hp <= 0) {
        combatLog.push(`${enemy.name} crashed from Memory Leak!`);
        updatedEnemies.push(enemy);
        continue;
      }
    }

    // Nếu người chơi đã thua trước đó trong lượt này thì dừng hành động tiếp
    if (playerHp <= 0) {
      updatedEnemies.push(enemy);
      continue;
    }

    // Thực thi intent hiện tại của kẻ địch
    const intent = enemy.currentIntent;
    const overclockBonus = enemy.statuses.overclock * 2;

    const resolveAttackHit = (baseDamage: number) => {
      if (playerHp <= 0 || enemy.hp <= 0) return;
      const totalDmg = Math.max(0, baseDamage + overclockBonus);
      const result = applyDamageWithBlock(playerHp, playerBlock, totalDmg);
      playerHp = result.hp;
      playerBlock = result.block;

      pushFx('enemy_attack', 'player', totalDmg, `-${totalDmg}`, 'pink');
      combatLog.push(
        `${enemy.name} dealt ${totalDmg} damage (${result.hpLost} HP lost).`,
      );

      // Nếu người chơi có Firewall > 0, phản lại đúng số stack sát thương cho kẻ địch
      if (playerStatuses.firewall > 0 && enemy.hp > 0) {
        const reflectDmg = playerStatuses.firewall;
        const reflectRes = applyDamageWithBlock(enemy.hp, enemy.block, reflectDmg);
        enemy.hp = reflectRes.hp;
        enemy.block = reflectRes.block;
        pushFx('damage', enemy.uid, reflectDmg, `Reflect ${reflectDmg}`, 'cyan');
        combatLog.push(
          `Firewall reflected ${reflectDmg} damage back to ${enemy.name}.`,
        );
        if (enemy.hp <= 0) {
          combatLog.push(`${enemy.name} was destroyed by Firewall!`);
        }
      }
    };

    switch (intent.kind) {
      case 'attack': {
        resolveAttackHit(intent.value);
        break;
      }
      case 'multi_attack': {
        const hits = intent.hits ?? 2;
        for (let h = 0; h < hits; h++) {
          if (playerHp <= 0 || enemy.hp <= 0) break;
          resolveAttackHit(intent.value);
        }
        break;
      }
      case 'defend': {
        enemy.block += intent.value;
        pushFx('block', enemy.uid, intent.value, `+${intent.value} Block`, 'cyan');
        combatLog.push(`${enemy.name} gained ${intent.value} Block.`);
        break;
      }
      case 'buff_overclock': {
        enemy.statuses.overclock += intent.value;
        pushFx('status', enemy.uid, intent.value, `+${intent.value} Overclock`, 'yellow');
        combatLog.push(`${enemy.name} gained ${intent.value} Overclock.`);
        break;
      }
      case 'debuff_leak': {
        playerStatuses.memory_leak += intent.value;
        pushFx('status', 'player', intent.value, `+${intent.value} Leak`, 'lime');
        combatLog.push(`${enemy.name} inflicted ${intent.value} Memory Leak.`);
        break;
      }
      case 'firewall_stance': {
        enemy.statuses.firewall += intent.value;
        const blockGain = intent.secondaryValue ?? 0;
        if (blockGain > 0) {
          enemy.block += blockGain;
        }
        pushFx(
          'status',
          enemy.uid,
          intent.value,
          `+${intent.value} Firewall`,
          'cyan',
        );
        combatLog.push(
          `${enemy.name} activated ${intent.value} Firewall${blockGain > 0 ? ` and ${blockGain} Block` : ''}.`,
        );
        break;
      }
      case 'attack_and_leak': {
        resolveAttackHit(intent.value);
        if (playerHp > 0) {
          const leakAmt = intent.secondaryValue ?? 2;
          playerStatuses.memory_leak += leakAmt;
          pushFx('status', 'player', leakAmt, `+${leakAmt} Leak`, 'lime');
          combatLog.push(`${enemy.name} also applied ${leakAmt} Memory Leak.`);
        }
        break;
      }
      case 'attack_and_defend': {
        resolveAttackHit(intent.value);
        if (enemy.hp > 0) {
          const blockAmt = intent.secondaryValue ?? intent.value;
          enemy.block += blockAmt;
          pushFx('block', enemy.uid, blockAmt, `+${blockAmt} Block`, 'cyan');
          combatLog.push(`${enemy.name} gained ${blockAmt} Block.`);
        }
        break;
      }
    }

    // Cuối lượt kẻ địch (nếu còn sống): giữ Block theo Firewall, giảm 1 Overclock, xoay intent
    if (enemy.hp > 0) {
      if (enemy.statuses.firewall > 0) {
        enemy.block = Math.min(enemy.block, enemy.statuses.firewall * 3);
      } else {
        enemy.block = 0;
      }
      if (enemy.statuses.overclock > 0) {
        enemy.statuses.overclock = Math.max(0, enemy.statuses.overclock - 1);
      }
      enemy = advanceEnemyIntent(enemy);
    }

    updatedEnemies.push(enemy);
  }

  const allEnemiesDead = updatedEnemies.every((e) => e.hp <= 0);
  const playerDefeated = playerHp <= 0;

  let outcome: CombatState['outcome'] = 'ongoing';
  let isOver = false;
  if (playerDefeated) {
    outcome = 'defeat';
    isOver = true;
  } else if (allEnemiesDead) {
    outcome = 'victory';
    isOver = true;
  }

  return {
    ...combat,
    playerHp: Math.max(0, playerHp),
    playerBlock,
    playerStatuses,
    enemies: updatedEnemies,
    isOver,
    outcome,
    fxQueue,
    combatLog: combatLog.slice(-40),
  };
}
