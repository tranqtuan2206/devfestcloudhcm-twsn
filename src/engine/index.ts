// Điểm xuất công khai duy nhất của game engine cho UI và simulator

export * from './types';
export { ALL_CARDS, CARDS_BY_ID, STATUS_META } from './data/cards';
export { ALL_RELICS, RELICS_BY_ID } from './data/relics';
export { ENEMIES_BY_ID } from './data/enemies';
export { canPlayCard } from './combat';
export { getReachableNodeIds } from './mapGen';
export {
  claimTreasure,
  createRun,
  endPlayerTurn,
  getCardDefinition,
  getRelicDefinition,
  pickDraftCard,
  playCard,
  resolveMysteryChoice,
  resolveRestAction,
  selectMapNode,
  skipDraft,
} from './run';
