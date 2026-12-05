import React, { useState } from 'react';
import {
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
  type RunState,
} from './engine';
import { BattleArena } from './components/BattleArena';
import { DraftScreen } from './components/DraftScreen';
import { MapScreen } from './components/MapScreen';
import { NodeOverlay, type PileViewKind } from './components/NodeOverlay';
import { TopHud } from './components/TopHud';

// Tạo lượt chơi mới, hỗ trợ đọc ?seed=... trên URL nếu người dùng muốn chơi lại seed cụ thể
function initRunFromUrl(): RunState {
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    const seedParam = params.get('seed');
    if (seedParam) {
      const parsed = Number(seedParam);
      if (Number.isFinite(parsed) && parsed > 0) {
        return createRun(Math.floor(parsed));
      }
    }
  }
  return createRun();
}

// Thành phần gốc điều phối toàn bộ vòng lặp game và các màn hình giao diện
export const App: React.FC = () => {
  const [run, setRun] = useState<RunState>(() => initRunFromUrl());
  const [activePile, setActivePile] = useState<PileViewKind | null>(null);

  const handleNewRun = () => {
    setActivePile(null);
    setRun(createRun());
  };

  const handleSelectNode = (nodeId: string) => {
    setActivePile(null);
    setRun((prev) => selectMapNode(prev, nodeId));
  };

  const handlePlayCard = (cardUid: string, targetEnemyUid?: string) => {
    setRun((prev) => playCard(prev, cardUid, targetEnemyUid));
  };

  const handleEndTurn = () => {
    setRun((prev) => endPlayerTurn(prev));
  };

  const handlePickDraft = (cardDefId: string) => {
    setRun((prev) => pickDraftCard(prev, cardDefId));
  };

  const handleSkipDraft = () => {
    setRun((prev) => skipDraft(prev));
  };

  const handleRestAction = (action: 'heal' | 'purge', cardUid?: string) => {
    setRun((prev) => resolveRestAction(prev, action, cardUid));
  };

  const handleClaimTreasure = () => {
    setRun((prev) => claimTreasure(prev));
  };

  const handleMysteryChoice = (choiceId: string) => {
    setRun((prev) => resolveMysteryChoice(prev, choiceId));
  };

  return (
    <div className="min-h-dvh bg-polka-canvas text-ink flex flex-col">
      <TopHud
        run={run}
        getRelicDef={getRelicDefinition}
        onOpenDeck={() => setActivePile('deck')}
        onNewRun={handleNewRun}
      />

      <main className="flex-1">
        {run.phase === 'map' && (
          <MapScreen
            map={run.map}
            reachableNodeIds={getReachableNodeIds(run.map)}
            lastNotice={run.lastNotice}
            onSelectNode={handleSelectNode}
          />
        )}

        {run.phase === 'combat' && run.combat && (
          <BattleArena
            combat={run.combat}
            getCardDef={getCardDefinition}
            canPlayCard={canPlayCard}
            onPlayCard={handlePlayCard}
            onEndTurn={handleEndTurn}
            onOpenPile={(pile) => setActivePile(pile)}
          />
        )}

        {run.phase === 'draft' && run.draft && (
          <DraftScreen
            draft={run.draft}
            onPickCard={handlePickDraft}
            onSkipDraft={handleSkipDraft}
          />
        )}

        <NodeOverlay
          run={run}
          getCardDef={getCardDefinition}
          onRestAction={handleRestAction}
          onClaimTreasure={handleClaimTreasure}
          onMysteryChoice={handleMysteryChoice}
          onNewRun={handleNewRun}
          activePile={activePile}
          onClosePile={() => setActivePile(null)}
        />
      </main>
    </div>
  );
};

export default App;
