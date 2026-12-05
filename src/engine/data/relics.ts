// Danh sách 10 cổ vật (Relics) gắn với đầy đủ 5 giai đoạn vòng đời chiến đấu

import type { RelicDefinition } from '../types';

export const ALL_RELICS: readonly RelicDefinition[] = [
  {
    id: 'copper_heatsink',
    name: 'Copper Heatsink',
    description: 'Start each combat with 2 Overclock.',
    trigger: 'on_battle_start',
    color: 'yellow',
    icon: 'cpu',
  },
  {
    id: 'ice_daemon',
    name: 'ICE Daemon',
    description: 'Start each combat with 2 Firewall and 4 Block.',
    trigger: 'on_battle_start',
    color: 'cyan',
    icon: 'lock',
  },
  {
    id: 'fault_injector',
    name: 'Fault Injector',
    description: 'At combat start, apply 2 Memory Leak to all enemies.',
    trigger: 'on_battle_start',
    color: 'lime',
    icon: 'bug',
  },
  {
    id: 'backup_capacitor',
    name: 'Backup Capacitor',
    description: 'At the start of each turn, gain 3 Block.',
    trigger: 'on_turn_start',
    color: 'cyan',
    icon: 'shield',
  },
  {
    id: 'turbo_cache',
    name: 'Turbo Cache',
    description: 'On Turn 1 of combat, gain 1 Energy and draw 1 card.',
    trigger: 'on_turn_start',
    color: 'yellow',
    icon: 'zap',
  },
  {
    id: 'packet_sniffer',
    name: 'Packet Sniffer',
    description: 'Every 4th card played in a turn deals 4 damage to the first alive enemy.',
    trigger: 'on_card_played',
    color: 'pink',
    icon: 'activity',
  },
  {
    id: 'shield_bus',
    name: 'Shield Bus',
    description: 'Whenever you play a Skill card, gain 1 Block.',
    trigger: 'on_card_played',
    color: 'cyan',
    icon: 'shield',
  },
  {
    id: 'leak_amplifier',
    name: 'Leak Amplifier',
    description: 'Whenever you apply Memory Leak to an enemy, apply +1 extra stack.',
    trigger: 'on_status_applied',
    color: 'lime',
    icon: 'bug',
  },
  {
    id: 'firewall_kernel',
    name: 'Firewall Kernel',
    description: 'Whenever you gain Firewall, also gain 2 Block.',
    trigger: 'on_status_applied',
    color: 'cyan',
    icon: 'lock',
  },
  {
    id: 'medkit_daemon',
    name: 'Medkit Daemon',
    description: 'After winning a combat, heal 5 HP.',
    trigger: 'on_victory',
    color: 'lime',
    icon: 'heart',
  },
];

// Bảng tra cứu nhanh cổ vật theo ID
export const RELICS_BY_ID: Record<string, RelicDefinition> = Object.fromEntries(
  ALL_RELICS.map((relic) => [relic.id, relic]),
);
