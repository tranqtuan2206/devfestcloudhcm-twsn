// Danh sách các sự kiện bí ẩn (Mystery Events) trên bản đồ

import type { MysteryEvent } from '../types';

export const MYSTERY_EVENTS: readonly MysteryEvent[] = [
  {
    id: 'rogue_compiler',
    title: 'Rogue Compiler',
    prompt: 'A humming terminal offers an unsigned firmware patch or a raw payload extraction.',
    choices: [
      {
        id: 'patch_firmware',
        label: 'Patch Firmware',
        description: 'Heal 12 HP cleanly.',
      },
      {
        id: 'extract_payload',
        label: 'Extract Payload',
        description: 'Lose 6 HP to add a random Rare card to your deck.',
      },
    ],
  },
  {
    id: 'abandoned_cache',
    title: 'Encrypted Vault',
    prompt: 'You uncover an abandoned cold-storage node guarded by a decaying tripwire.',
    choices: [
      {
        id: 'crack_vault',
        label: 'Crack Vault',
        description: 'Lose 8 HP to gain a random Relic.',
      },
      {
        id: 'wipe_logs',
        label: 'Wipe Logs',
        description: 'Purge a Starter card from your deck and heal 5 HP.',
      },
    ],
  },
  {
    id: 'overclock_shrine',
    title: 'Overclock Shrine',
    prompt: 'Cooling liquid pulses around an ancient motherboard pedestal.',
    choices: [
      {
        id: 'expand_bus',
        label: 'Expand Memory Bus',
        description: 'Gain +6 Max HP and heal 6 HP.',
      },
      {
        id: 'install_module',
        label: 'Install Kernel Module',
        description: 'Add a random Uncommon card to your deck.',
      },
    ],
  },
  {
    id: 'corrupted_terminal',
    title: 'Corrupted Terminal',
    prompt: 'High-voltage bus lines spark inside a breached rack.',
    choices: [
      {
        id: 'overvolt_core',
        label: 'Overvolt Core',
        description: 'Lose 10 HP to gain +1 Max Energy (or +8 Max HP if already 4+).',
      },
      {
        id: 'safe_disconnect',
        label: 'Disconnect Safely',
        description: 'Heal 6 HP and continue.',
      },
    ],
  },
];

export const MYSTERY_EVENTS_BY_ID: Record<string, MysteryEvent> = Object.fromEntries(
  MYSTERY_EVENTS.map((ev) => [ev.id, ev]),
);
