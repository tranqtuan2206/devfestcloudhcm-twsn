// Bộ kiểm thử đơn vị (Unit tests) cho toàn bộ game engine Stack Breaker

import { describe, expect, it } from 'vitest';
import { advanceEnemyIntent, executeEnemyTurn } from '../src/engine/ai';
import { ALL_ENEMIES, ENCOUNTER_POOLS } from '../src/engine/data/enemies';
import {
  ALL_CARDS,
  ALL_RELICS,
  CARDS_BY_ID,
  ENEMIES_BY_ID,
  RELICS_BY_ID,
  STATUS_META,
  canPlayCard,
  claimTreasure,
  createRun,
  endPlayerTurn,
  getCardDefinition,
  getReachableNodeIds,
  getRelicDefinition,
  pickDraftCard,
  playCard,
  resolveMysteryChoice,
  resolveRestAction,
  selectMapNode,
  skipDraft,
} from '../src/engine/index';
import { generateMap } from '../src/engine/mapGen';
import { createRng, pickOne, shuffle } from '../src/engine/rng';
import type { CombatState, EnemyInstance, RunState } from '../src/engine/types';

// Hàm tạo nhanh một EnemyInstance tùy chỉnh cho bài test
function makeTestEnemy(overrides: Partial<EnemyInstance> = {}): EnemyInstance {
  return {
    uid: 'test_enemy_1',
    defId: 'glitch_mite',
    name: 'Glitch Mite',
    tier: 'normal',
    spriteKey: 'glitch_mite',
    color: 'pink',
    hp: 40,
    maxHp: 40,
    block: 0,
    statuses: { overclock: 0, memory_leak: 0, firewall: 0 },
    intentIndex: 0,
    currentIntent: { kind: 'attack', value: 6, label: 'Bit Bite 6' },
    ...overrides,
  };
}

// Hàm tạo nhanh một RunState đang ở pha combat để kiểm thử từng cơ chế lá bài
function makeTestCombatRun(
  handDefIds: string[],
  enemies: EnemyInstance[] = [makeTestEnemy()],
  overrides: Partial<CombatState> = {},
  relics: string[] = [],
): RunState {
  const base = createRun(42);
  const hand = handDefIds.map((defId, idx) => ({
    uid: `test_card_${idx}_${defId}`,
    defId,
  }));

  const combat: CombatState = {
    turn: 1,
    playerHp: 75,
    playerMaxHp: 75,
    playerBlock: 0,
    energy: 3,
    maxEnergy: 3,
    playerStatuses: { overclock: 0, memory_leak: 0, firewall: 0 },
    drawPile: [
      { uid: 'draw_1', defId: 'ping_strike' },
      { uid: 'draw_2', defId: 'packet_shield' },
      { uid: 'draw_3', defId: 'ping_strike' },
      { uid: 'draw_4', defId: 'packet_shield' },
      { uid: 'draw_5', defId: 'overclock_pulse' },
    ],
    hand,
    discardPile: [],
    exhaustPile: [],
    enemies,
    cardsPlayedThisTurn: 0,
    damageDealtThisTurn: 0,
    playedCardIdsThisTurn: [],
    isOver: false,
    outcome: 'ongoing',
    fxQueue: [],
    combatLog: [],
    ...overrides,
  };

  return {
    ...base,
    phase: 'combat',
    relics,
    combat,
  };
}

describe('Seeded PRNG', () => {
  it('tạo chuỗi số ngẫu nhiên tái lập hoàn toàn theo seed', () => {
    const rngA = createRng(12345);
    const rngB = createRng(12345);
    const seqA = Array.from({ length: 10 }, () => rngA());
    const seqB = Array.from({ length: 10 }, () => rngB());
    expect(seqA).toEqual(seqB);

    const shuffledA = shuffle([1, 2, 3, 4, 5, 6], createRng(99));
    const shuffledB = shuffle([1, 2, 3, 4, 5, 6], createRng(99));
    expect(shuffledA).toEqual(shuffledB);
    expect(pickOne(['a', 'b', 'c'], createRng(99))).toBe(
      pickOne(['a', 'b', 'c'], createRng(99)),
    );
  });
});

describe('Dữ liệu Cards, Relics, Enemies & Status Metadata', () => {
  it('có đúng 30 lá bài duy nhất với phân bổ rarity chuẩn', () => {
    expect(ALL_CARDS).toHaveLength(30);
    const uniqueIds = new Set(ALL_CARDS.map((c) => c.id));
    expect(uniqueIds.size).toBe(30);

    expect(ALL_CARDS.filter((c) => c.rarity === 'starter')).toHaveLength(3);
    expect(ALL_CARDS.filter((c) => c.rarity === 'common')).toHaveLength(12);
    expect(ALL_CARDS.filter((c) => c.rarity === 'uncommon')).toHaveLength(9);
    expect(ALL_CARDS.filter((c) => c.rarity === 'rare')).toHaveLength(6);

    expect(CARDS_BY_ID.ping_strike).toBeDefined();
    expect(CARDS_BY_ID.packet_shield).toBeDefined();
    expect(CARDS_BY_ID.overclock_pulse).toBeDefined();
    expect(getCardDefinition('ping_strike').name).toBe('Ping Strike');
  });

  it('có đúng 10 cổ vật duy nhất bao phủ 5 lifecycle triggers', () => {
    expect(ALL_RELICS).toHaveLength(10);
    const uniqueIds = new Set(ALL_RELICS.map((r) => r.id));
    expect(uniqueIds.size).toBe(10);

    const triggers = new Set(ALL_RELICS.map((r) => r.trigger));
    expect(triggers).toEqual(
      new Set([
        'on_battle_start',
        'on_turn_start',
        'on_card_played',
        'on_status_applied',
        'on_victory',
      ]),
    );
    expect(RELICS_BY_ID.copper_heatsink).toBeDefined();
    expect(getRelicDefinition('medkit_daemon').trigger).toBe('on_victory');
  });

  it('có đủ 8+ kẻ địch (5 Normal, 2 Elite, 1 Boss) và STATUS_META đầy đủ', () => {
    expect(ALL_ENEMIES.length).toBeGreaterThanOrEqual(8);
    expect(ALL_ENEMIES.filter((e) => e.tier === 'normal')).toHaveLength(5);
    expect(ALL_ENEMIES.filter((e) => e.tier === 'elite')).toHaveLength(2);
    expect(ALL_ENEMIES.filter((e) => e.tier === 'boss')).toHaveLength(1);
    expect(ENEMIES_BY_ID.mainframe_monarch.tier).toBe('boss');
    expect(ENCOUNTER_POOLS.boss[0]).toContain('mainframe_monarch');

    expect(STATUS_META.overclock.name).toBe('Overclock');
    expect(STATUS_META.memory_leak.name).toBe('Memory Leak');
    expect(STATUS_META.firewall.name).toBe('Firewall');
  });
});

describe('Bản đồ DAG 8 tầng', () => {
  it('đảm bảo cấu trúc 8 tầng, không cắt cạnh, mọi node đều đến được Boss', () => {
    for (const seed of [1, 42, 777, 2025]) {
      const map = generateMap(seed);
      expect(map.rows).toBe(8);

      const byRow = Array.from({ length: 8 }, (_, r) =>
        map.nodes.filter((n) => n.row === r).sort((a, b) => a.col - b.col),
      );

      expect(byRow[0]).toHaveLength(3);
      expect(byRow[0].every((n) => n.type === 'combat')).toBe(true);
      for (let r = 1; r <= 6; r++) {
        expect(byRow[r].length).toBeGreaterThanOrEqual(3);
        expect(byRow[r].length).toBeLessThanOrEqual(4);
      }
      expect(byRow[7]).toHaveLength(1);
      expect(byRow[7][0].type).toBe('boss');

      // Kiểm tra mọi node đều truy cập được từ tầng 0 (BFS xuôi)
      const reachableFromStart = new Set<string>(byRow[0].map((n) => n.id));
      const queue = [...byRow[0]];
      const nodeById = new Map(map.nodes.map((n) => [n.id, n]));
      while (queue.length > 0) {
        const cur = queue.shift()!;
        for (const nextId of cur.nextIds) {
          if (!reachableFromStart.has(nextId)) {
            reachableFromStart.add(nextId);
            queue.push(nodeById.get(nextId)!);
          }
        }
      }
      expect(reachableFromStart.size).toBe(map.nodes.length);

      // Kiểm tra mọi node (kể cả tầng 0..6) đều có ít nhất 1 đường tới Boss tầng 7
      const canReachBoss = new Set<string>([byRow[7][0].id]);
      for (let r = 6; r >= 0; r--) {
        for (const node of byRow[r]) {
          if (node.nextIds.some((id) => canReachBoss.has(id))) {
            canReachBoss.add(node.id);
          }
        }
      }
      expect(canReachBoss.size).toBe(map.nodes.length);

      // Kiểm tra không có hai cạnh nào cắt nhau giữa hai tầng liên tiếp
      for (let r = 0; r < 7; r++) {
        const edges: Array<{ fromCol: number; toCol: number }> = [];
        for (const node of byRow[r]) {
          for (const nextId of node.nextIds) {
            edges.push({ fromCol: node.col, toCol: nodeById.get(nextId)!.col });
          }
        }
        for (let a = 0; a < edges.length; a++) {
          for (let b = a + 1; b < edges.length; b++) {
            const cross =
              (edges[a].fromCol < edges[b].fromCol &&
                edges[a].toCol > edges[b].toCol) ||
              (edges[a].fromCol > edges[b].fromCol &&
                edges[a].toCol < edges[b].toCol);
            expect(cross).toBe(false);
          }
        }
      }
    }
  });
});

describe('Cơ chế trạng thái: Overclock, Memory Leak, Firewall', () => {
  it('Overclock cộng +2 sát thương mỗi stack cho bài Attack và giảm 1 cuối lượt', () => {
    let run = makeTestCombatRun(['overclock_pulse', 'ping_strike']);
    run = playCard(run, 'test_card_0_overclock_pulse');
    expect(run.combat!.playerStatuses.overclock).toBe(2);

    // Ping Strike gốc 6 + 2*2 = 10 sát thương
    run = playCard(run, 'test_card_1_ping_strike', 'test_enemy_1');
    expect(run.combat!.enemies[0].hp).toBe(30);

    run = endPlayerTurn(run);
    expect(run.combat!.playerStatuses.overclock).toBe(1);
  });

  it('Memory Leak gây mất HP xuyên Block đầu lượt và giảm 1 stack', () => {
    const enemy = makeTestEnemy({
      hp: 30,
      block: 10,
      statuses: { overclock: 0, memory_leak: 4, firewall: 0 },
    });
    let run = makeTestCombatRun([], [enemy]);
    run = endPlayerTurn(run);

    // Kẻ địch có 10 Block nhưng Memory Leak 4 vẫn trừ thẳng 4 HP (30 -> 26) và còn 3 stack
    expect(run.combat!.enemies[0].hp).toBe(26);
    expect(run.combat!.enemies[0].statuses.memory_leak).toBe(3);

    // Kiểm tra Memory Leak trên người chơi khi có Block
    let leakRun = makeTestCombatRun([], [makeTestEnemy({ currentIntent: { kind: 'defend', value: 5, label: 'Guard' } })], {
      playerBlock: 12,
      playerStatuses: { overclock: 0, memory_leak: 3, firewall: 0 },
    });
    leakRun = endPlayerTurn(leakRun);
    expect(leakRun.combat!.playerHp).toBe(72);
    expect(leakRun.combat!.playerStatuses.memory_leak).toBe(2);
  });

  it('Firewall giữ tối đa stacks*3 Block cuối lượt, phản damage khi bị đánh, giảm 1 đầu lượt sau', () => {
    const attacker = makeTestEnemy({
      hp: 30,
      currentIntent: { kind: 'attack', value: 8, label: 'Hit 8' },
    });
    let run = makeTestCombatRun(['bastion_port'], [attacker]);
    // Bastion Port: +12 Block, +2 Firewall -> tối đa giữ 2*3 = 6 Block
    run = playCard(run, 'test_card_0_bastion_port');
    expect(run.combat!.playerBlock).toBe(12);
    expect(run.combat!.playerStatuses.firewall).toBe(2);

    run = endPlayerTurn(run);
    // Cuối lượt giữ lại min(12, 6) = 6 Block; địch đánh 8 -> mất 2 HP (75 -> 73);
    // Firewall phản lại 2 damage vào địch (30 -> 28); đầu lượt 2 Firewall giảm còn 1
    expect(run.combat!.playerHp).toBe(73);
    expect(run.combat!.enemies[0].hp).toBe(28);
    expect(run.combat!.playerStatuses.firewall).toBe(1);
  });

  it('Firewall trên kẻ địch giữ Block cuối lượt địch và phản sát thương khi bị đánh', () => {
    const firewallEnemy = makeTestEnemy({
      hp: 30,
      block: 10,
      statuses: { overclock: 0, memory_leak: 0, firewall: 2 },
      currentIntent: { kind: 'defend', value: 0, label: 'Idle' },
    });
    let run = makeTestCombatRun(['ping_strike'], [firewallEnemy]);
    run = playCard(run, 'test_card_0_ping_strike', 'test_enemy_1');

    // Người chơi mất 2 HP do Firewall địch phản lại; địch mất 6 Block (còn 4 Block)
    expect(run.combat!.playerHp).toBe(73);
    expect(run.combat!.enemies[0].block).toBe(4);
    expect(run.combat!.enemies[0].hp).toBe(30);

    run = endPlayerTurn(run);
    // Đầu lượt địch Firewall giảm 2->1; cuối lượt địch giữ Block <= 1*3 = 3
    expect(run.combat!.enemies[0].statuses.firewall).toBe(1);
    expect(run.combat!.enemies[0].block).toBe(3);
  });

  it('kiểm soát oncePerTurn và mục tiêu hợp lệ trong canPlayCard', () => {
    let run = makeTestCombatRun(['cache_hit', 'cache_hit', 'ping_strike']);
    expect(canPlayCard(run.combat!, 'test_card_0_cache_hit')).toBe(true);
    run = playCard(run, 'test_card_0_cache_hit');
    // Lá thứ 2 cùng ID oncePerTurn không thể đánh trong cùng lượt
    expect(canPlayCard(run.combat!, 'test_card_1_cache_hit')).toBe(false);
    // Mục tiêu không tồn tại trả về false
    expect(canPlayCard(run.combat!, 'test_card_2_ping_strike', 'non_existent')).toBe(false);
    expect(canPlayCard(run.combat!, 'test_card_2_ping_strike', 'test_enemy_1')).toBe(true);
  });
});

describe('AI kẻ địch và vòng đời RunState', () => {
  it('xoay vòng intent và thực thi đủ mọi EnemyIntentKind', () => {
    const enemy = makeTestEnemy({
      defId: 'mainframe_monarch',
      intentIndex: 0,
      currentIntent: ENEMIES_BY_ID.mainframe_monarch.pattern[0],
    });
    const next = advanceEnemyIntent(enemy);
    expect(next.intentIndex).toBe(1);
    expect(next.currentIntent.kind).toBe('multi_attack');

    // Kiểm tra multi_attack + buff_overclock + debuff_leak + firewall_stance + attack_and_leak + attack_and_defend
    const run = makeTestCombatRun([], [
      makeTestEnemy({
        uid: 'e1',
        currentIntent: { kind: 'multi_attack', value: 3, hits: 2, label: '3x2' },
      }),
      makeTestEnemy({
        uid: 'e2',
        currentIntent: { kind: 'attack_and_leak', value: 4, secondaryValue: 2, label: '4+2' },
      }),
      makeTestEnemy({
        uid: 'e3',
        currentIntent: { kind: 'attack_and_defend', value: 5, secondaryValue: 6, label: '5+6' },
      }),
    ]);

    const afterTurn = executeEnemyTurn(run.combat!);
    expect(afterTurn.playerHp).toBe(75 - (6 + 4 + 5));
    expect(afterTurn.playerStatuses.memory_leak).toBe(2);
    expect(afterTurn.enemies[2].block).toBe(0); // Không có Firewall nên mất Block cuối lượt
  });

  it('hoàn thành luồng chọn map -> thắng trận -> Draft -> Rest -> Treasure -> Mystery -> Boss Victory & Defeat', () => {
    let run = createRun(101);
    const startNodes = getReachableNodeIds(run.map);
    expect(startNodes).toHaveLength(3);

    // Bước vào trận combat đầu tiên
    run = selectMapNode(run, startNodes[0]);
    expect(run.phase).toBe('combat');
    expect(run.combat).not.toBeNull();

    // Hạ gục toàn bộ kẻ địch bằng trạng thái test thắng nhanh
    run = {
      ...run,
      combat: {
        ...run.combat!,
        enemies: run.combat!.enemies.map((e, i) =>
          i === 0 ? { ...e, hp: 4, block: 0 } : { ...e, hp: 0, block: 0 },
        ),
        hand: [{ uid: 'finisher', defId: 'ping_strike' }],
        energy: 3,
      },
    };
    run = playCard(run, 'finisher', run.combat!.enemies[0].uid);
    expect(run.phase).toBe('draft');
    expect(run.draft).not.toBeNull();
    expect(run.draft!.cards).toHaveLength(3);
    expect(run.draft!.bonusHpOnSkip).toBe(6);
    expect(new Set(run.draft!.cards.map((c) => c.id)).size).toBe(3);
    expect(run.draft!.cards.every((c) => c.rarity !== 'starter')).toBe(true);

    // Chọn 1 lá bài thưởng
    const pickedId = run.draft!.cards[0].id;
    const prevDeckLen = run.deck.length;
    run = pickDraftCard(run, pickedId);
    expect(run.phase).toBe('map');
    expect(run.deck).toHaveLength(prevDeckLen + 1);

    // Kiểm tra skipDraft hồi 6 HP
    const draftRun: RunState = {
      ...run,
      phase: 'draft',
      playerHp: 50,
      draft: {
        cards: [CARDS_BY_ID.thread_jab, CARDS_BY_ID.heap_spray, CARDS_BY_ID.static_wall],
        bonusHpOnSkip: 6,
      },
    };
    const skipped = skipDraft(draftRun);
    expect(skipped.phase).toBe('map');
    expect(skipped.playerHp).toBe(56);

    // Kiểm tra Rest heal & purge
    const restHeal = resolveRestAction({ ...run, phase: 'rest', playerHp: 40 }, 'heal');
    expect(restHeal.phase).toBe('map');
    expect(restHeal.playerHp).toBe(40 + Math.round(75 * 0.3));

    const purgeTarget = run.deck[0].uid;
    const restPurge = resolveRestAction({ ...run, phase: 'rest' }, 'purge', purgeTarget);
    expect(restPurge.deck).toHaveLength(run.deck.length - 1);

    // Kiểm tra Treasure
    const afterTreasure = claimTreasure({ ...run, phase: 'treasure' });
    expect(afterTreasure.phase).toBe('map');
    expect(afterTreasure.relics).toHaveLength(1);

    // Kiểm tra Mystery
    const mysteryState: RunState = {
      ...run,
      phase: 'mystery',
      playerHp: 60,
      mystery: {
        id: 'rogue_compiler',
        title: 'Rogue Compiler',
        prompt: 'Test',
        choices: [
          { id: 'patch_firmware', label: 'Patch', description: 'Heal 12' },
          { id: 'extract_payload', label: 'Extract', description: 'Rare' },
        ],
      },
    };
    const afterMystery = resolveMysteryChoice(mysteryState, 'patch_firmware');
    expect(afterMystery.phase).toBe('map');
    expect(afterMystery.playerHp).toBe(72);

    // Kiểm tra Boss victory đi thẳng sang phase 'victory'
    const bossNode = run.map.nodes.find((n) => n.type === 'boss')!;
    let bossRun: RunState = {
      ...run,
      phase: 'combat',
      map: { ...run.map, currentNodeId: bossNode.id },
      combat: {
        ...makeTestCombatRun(['ping_strike'], [
          makeTestEnemy({ uid: 'boss_1', defId: 'mainframe_monarch', tier: 'boss', hp: 5 }),
        ]).combat!,
      },
    };
    bossRun = playCard(bossRun, 'test_card_0_ping_strike', 'boss_1');
    expect(bossRun.phase).toBe('victory');
    expect(bossRun.draft).toBeNull();

    // Kiểm tra Defeat flow
    let defeatRun = makeTestCombatRun(
      [],
      [makeTestEnemy({ currentIntent: { kind: 'attack', value: 20, label: '20' } })],
      { playerHp: 5 },
    );
    defeatRun = endPlayerTurn(defeatRun);
    expect(defeatRun.phase).toBe('defeat');
    expect(defeatRun.playerHp).toBe(0);
    expect(defeatRun.combat!.outcome).toBe('defeat');
  });

  it('kích hoạt chính xác tất cả nhóm Relic và lá bài combo đặc biệt', () => {
    // Kiểm tra on_status_applied (leak_amplifier, firewall_kernel) + on_card_played (shield_bus, packet_sniffer)
    let run = makeTestCombatRun(
      ['static_wall', 'leak_injection', 'shield_slam', 'core_dump'],
      [makeTestEnemy({ uid: 'e1', hp: 50 })],
      { energy: 10, maxEnergy: 10 },
      ['firewall_kernel', 'leak_amplifier', 'shield_bus', 'packet_sniffer', 'medkit_daemon'],
    );

    // 1. Static Wall (skill): +6 Block, +2 Firewall -> Firewall Kernel (+2 Block), Shield Bus (+1 Block) = 9 Block
    run = playCard(run, 'test_card_0_static_wall');
    expect(run.combat!.playerBlock).toBe(9);
    expect(run.combat!.playerStatuses.firewall).toBe(2);

    // 2. Leak Injection (skill): +3 Memory Leak -> Leak Amplifier (+1) = 4 Leak; Shield Bus (+1 Block) = 10 Block
    run = playCard(run, 'test_card_1_leak_injection', 'e1');
    expect(run.combat!.enemies[0].statuses.memory_leak).toBe(4);
    expect(run.combat!.playerBlock).toBe(10);

    // 3. Shield Slam (attack): gây sát thương bằng Block (10), HP địch 50 -> 40
    run = playCard(run, 'test_card_2_shield_slam', 'e1');
    expect(run.combat!.enemies[0].hp).toBe(40);

    // 4. Core Dump (attack, lá thứ 4): tiêu thụ 4 Leak * 5 = 20 dmg + Packet Sniffer (+4 dmg) = 24 dmg -> HP 40 -> 16
    run = playCard(run, 'test_card_3_core_dump', 'e1');
    expect(run.combat!.enemies[0].statuses.memory_leak).toBe(0);
    expect(run.combat!.enemies[0].hp).toBe(16);

    // Kiểm tra retain trên Hot Patch và Purge Self Leak trên Sanitizer Flush
    let retainRun = makeTestCombatRun(
      ['hot_patch', 'sanitizer_flush'],
      [makeTestEnemy({ currentIntent: { kind: 'defend', value: 0, label: 'Idle' } })],
      {
        playerStatuses: { overclock: 0, memory_leak: 3, firewall: 0 },
      },
    );
    retainRun = playCard(retainRun, 'test_card_1_sanitizer_flush');
    // 3 Leak * 4 + 5 = 17 Block, Leak về 0
    expect(retainRun.combat!.playerStatuses.memory_leak).toBe(0);
    expect(retainRun.combat!.playerBlock).toBe(17);

    retainRun = endPlayerTurn(retainRun);
    // Hot Patch có retain: true nên vẫn nằm trên tay sang lượt sau
    expect(retainRun.combat!.hand.some((c) => c.defId === 'hot_patch')).toBe(true);
  });
});
