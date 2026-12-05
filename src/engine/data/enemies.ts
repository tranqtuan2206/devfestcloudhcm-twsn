// Danh sách 8 kẻ địch (5 Normal, 2 Elite, 1 Boss) và các tổ hợp chạm trán theo tầng

import type { EnemyDefinition } from '../types';

export const ALL_ENEMIES: readonly EnemyDefinition[] = [
  // === NORMAL (5) ===
  {
    id: 'glitch_mite',
    name: 'Glitch Mite',
    tier: 'normal',
    maxHp: 28,
    spriteKey: 'glitch_mite',
    color: 'pink',
    pattern: [
      { kind: 'attack', value: 6, label: 'Bit Bite 6' },
      { kind: 'attack_and_leak', value: 4, secondaryValue: 2, label: 'Corrupt Claw 4 + 2 Leak' },
      { kind: 'defend', value: 6, label: 'Shell Guard 6' },
    ],
  },
  {
    id: 'spam_bot',
    name: 'Spam Bot',
    tier: 'normal',
    maxHp: 34,
    spriteKey: 'spam_bot',
    color: 'yellow',
    pattern: [
      { kind: 'multi_attack', value: 3, hits: 2, label: 'Ping Flood 3x2' },
      { kind: 'debuff_leak', value: 3, label: 'Memory Flood 3 Leak' },
      { kind: 'attack', value: 8, label: 'Payload Slam 8' },
    ],
  },
  {
    id: 'packet_hound',
    name: 'Packet Hound',
    tier: 'normal',
    maxHp: 40,
    spriteKey: 'packet_hound',
    color: 'pink',
    pattern: [
      { kind: 'buff_overclock', value: 2, label: 'Clock Surge +2 Overclock' },
      { kind: 'attack', value: 8, label: 'Sniff Strike 8' },
      { kind: 'attack_and_defend', value: 6, secondaryValue: 5, label: 'Guard Fang 6 + 5 Block' },
    ],
  },
  {
    id: 'cache_golem',
    name: 'Cache Golem',
    tier: 'normal',
    maxHp: 46,
    spriteKey: 'cache_golem',
    color: 'cyan',
    pattern: [
      { kind: 'firewall_stance', value: 3, secondaryValue: 6, label: 'Bastion Mode 3 Firewall + 6 Block' },
      { kind: 'attack_and_defend', value: 7, secondaryValue: 6, label: 'Heavy Bus 7 + 6 Block' },
      { kind: 'attack', value: 10, label: 'Buffer Crush 10' },
    ],
  },
  {
    id: 'proxy_wisp',
    name: 'Proxy Wisp',
    tier: 'normal',
    maxHp: 36,
    spriteKey: 'proxy_wisp',
    color: 'lime',
    pattern: [
      { kind: 'debuff_leak', value: 3, label: 'Hex Leak 3' },
      { kind: 'multi_attack', value: 4, hits: 2, label: 'Arc Bolt 4x2' },
      { kind: 'firewall_stance', value: 2, secondaryValue: 5, label: 'Mirror Ward 2 Firewall + 5 Block' },
    ],
  },

  // === ELITE (2) ===
  {
    id: 'sentinel_daemon',
    name: 'Sentinel Daemon',
    tier: 'elite',
    maxHp: 68,
    spriteKey: 'sentinel_daemon',
    color: 'cyan',
    pattern: [
      { kind: 'firewall_stance', value: 3, secondaryValue: 8, label: 'Aegis Protocol 3 Firewall + 8 Block' },
      { kind: 'multi_attack', value: 5, hits: 2, label: 'Dual Laser 5x2' },
      { kind: 'attack_and_defend', value: 9, secondaryValue: 8, label: 'Lockdown 9 + 8 Block' },
      { kind: 'buff_overclock', value: 2, label: 'Turbo Core +2 Overclock' },
    ],
  },
  {
    id: 'overflow_hydra',
    name: 'Overflow Hydra',
    tier: 'elite',
    maxHp: 74,
    spriteKey: 'overflow_hydra',
    color: 'lime',
    pattern: [
      { kind: 'attack_and_leak', value: 7, secondaryValue: 3, label: 'Stack Spill 7 + 3 Leak' },
      { kind: 'multi_attack', value: 4, hits: 3, label: 'Triple Bite 4x3' },
      { kind: 'buff_overclock', value: 3, label: 'Hyper Thread +3 Overclock' },
      { kind: 'attack', value: 12, label: 'Heap Crash 12' },
    ],
  },

  // === BOSS (1) ===
  {
    id: 'mainframe_monarch',
    name: 'Mainframe Monarch',
    tier: 'boss',
    maxHp: 125,
    spriteKey: 'mainframe_monarch',
    color: 'pink',
    pattern: [
      { kind: 'firewall_stance', value: 4, secondaryValue: 10, label: 'Sovereign Wall 4 Firewall + 10 Block' },
      { kind: 'multi_attack', value: 6, hits: 3, label: 'Root Barrage 6x3' },
      { kind: 'attack_and_leak', value: 10, secondaryValue: 3, label: 'Kernel Purge 10 + 3 Leak' },
      { kind: 'buff_overclock', value: 3, label: 'Monarch Clock +3 Overclock' },
      { kind: 'attack_and_defend', value: 13, secondaryValue: 10, label: 'Crown Execution 13 + 10 Block' },
    ],
  },
];

// Bảng tra cứu nhanh kẻ địch theo ID
export const ENEMIES_BY_ID: Record<string, EnemyDefinition> = Object.fromEntries(
  ALL_ENEMIES.map((enemy) => [enemy.id, enemy]),
);

// Nhóm đội hình kẻ địch theo độ khó để map generator/run chọn theo tầng
export const ENCOUNTER_POOLS = {
  earlyNormal: [
    ['glitch_mite'],
    ['spam_bot'],
    ['packet_hound'],
    ['glitch_mite', 'spam_bot'],
  ],
  lateNormal: [
    ['cache_golem', 'glitch_mite'],
    ['proxy_wisp', 'spam_bot'],
    ['packet_hound', 'proxy_wisp'],
    ['cache_golem', 'packet_hound'],
  ],
  elite: [
    ['sentinel_daemon'],
    ['overflow_hydra'],
  ],
  boss: [
    ['mainframe_monarch'],
  ],
} as const;
