import React, { useEffect, useState } from 'react';
import type { CardDefinition, CardInstance, RunState } from '../engine/types';
import { CardTile } from './CardTile';
import { GameIcon } from './GameIcon';
import { PixelSprite } from './PixelSprite';

export type PileViewKind = 'deck' | 'draw' | 'discard' | 'exhaust';

export interface NodeOverlayProps {
  run: RunState;
  getCardDef: (defId: string) => CardDefinition | undefined;
  onRestAction: (action: 'heal' | 'purge', cardUid?: string) => void;
  onClaimTreasure: () => void;
  onMysteryChoice: (choiceId: string) => void;
  onNewRun: () => void;
  activePile: PileViewKind | null;
  onClosePile: () => void;
}

const PILE_TITLES: Record<PileViewKind, string> = {
  deck: 'Full Deck',
  draw: 'Draw Pile',
  discard: 'Discard Pile',
  exhaust: 'Exhaust Pile',
};

// Lớp hiển thị cho các nút đặc biệt (Rest, Treasure, Mystery, Victory, Defeat) và hộp thoại xem bài
export const NodeOverlay: React.FC<NodeOverlayProps> = ({
  run,
  getCardDef,
  onRestAction,
  onClaimTreasure,
  onMysteryChoice,
  onNewRun,
  activePile,
  onClosePile,
}) => {
  const [purgeMode, setPurgeMode] = useState(false);

  // Đóng hộp thoại xem bài khi nhấn phím Escape
  useEffect(() => {
    if (!activePile) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClosePile();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [activePile, onClosePile]);

  // Đặt lại chế độ xóa bài mỗi khi rời khỏi pha rest
  useEffect(() => {
    if (run.phase !== 'rest') {
      setPurgeMode(false);
    }
  }, [run.phase]);

  const getPileCards = (kind: PileViewKind): CardInstance[] => {
    if (kind === 'deck') return run.deck;
    if (!run.combat) return [];
    if (kind === 'draw') return run.combat.drawPile;
    if (kind === 'discard') return run.combat.discardPile;
    return run.combat.exhaustPile;
  };

  // Hiển thị hộp thoại xem chồng bài nếu đang mở
  if (activePile) {
    const cards = getPileCards(activePile);
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="pile-modal-title"
        className="fixed inset-0 z-50 bg-canvas overflow-y-auto px-4 py-8"
      >
        <div className="max-w-[1120px] mx-auto bg-paper border-[3px] border-ink rounded-[22px] p-5 sm:p-7 space-y-5">
          <div className="flex items-center justify-between gap-4 border-b-[3px] border-ink pb-4">
            <div className="flex items-center gap-2.5">
              <GameIcon name="deck" size={22} className="text-ink" />
              <h2
                id="pile-modal-title"
                className="font-display font-bold text-2xl text-ink"
              >
                {PILE_TITLES[activePile]}
              </h2>
              <span className="px-2.5 py-0.5 bg-accent-yellow border-2 border-ink rounded-full font-mono font-bold text-sm text-ink tabular-nums">
                {cards.length}
              </span>
            </div>

            <button
              type="button"
              onClick={onClosePile}
              className="nb-pill-btn bg-accent-pink text-ink px-4 py-1.5 flex items-center gap-1.5 text-sm font-bold"
            >
              <GameIcon name="close" size={16} className="text-ink" />
              <span>Close</span>
            </button>
          </div>

          {cards.length === 0 ? (
            <p className="py-10 text-center text-base font-semibold text-ink-muted">
              No cards currently in this pile.
            </p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
              {cards.map((inst) => {
                const def = getCardDef(inst.defId);
                if (!def) return null;
                return <CardTile key={inst.uid} card={def} compact />;
              })}
            </div>
          )}
        </div>
      </div>
    );
  }

  // Pha nghỉ ngơi: hồi 30% HP tối đa hoặc loại bỏ 1 lá bài (đặt phẳng trực tiếp trên nền)
  if (run.phase === 'rest') {
    const healAmount = Math.max(1, Math.round(run.playerMaxHp * 0.3));
    return (
      <section
        className="max-w-[960px] mx-auto px-4 py-8 space-y-6"
        aria-label="Rest terminal"
      >
        <div className="flex items-center gap-3">
          <span className="w-11 h-11 rounded-full bg-accent-lime border-[3px] border-ink flex items-center justify-center shrink-0">
            <GameIcon name="flame" size={22} className="text-ink" />
          </span>
          <div>
            <h2 className="font-display font-bold text-2xl sm:text-3xl text-ink">
              Cooling Station
            </h2>
            <p className="text-sm sm:text-base font-medium text-ink-muted">
              Patch your hull or purge an unwanted card from your deck.
            </p>
          </div>
        </div>

        {!purgeMode ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div className="nb-card bg-accent-lime p-6 text-left flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <GameIcon name="heart" size={20} className="text-ink" />
                  <h3 className="font-display font-bold text-xl text-ink">
                    Restore Integrity
                  </h3>
                </div>
                <p className="text-sm font-semibold text-ink">
                  Heal{' '}
                  <span className="font-mono font-bold tabular-nums">
                    +{healAmount}
                  </span>{' '}
                  HP (30% of max HP).
                </p>
              </div>
              <button
                type="button"
                onClick={() => onRestAction('heal')}
                className="nb-pill-btn bg-paper text-ink px-5 py-2 text-sm font-bold self-start"
              >
                Heal +{healAmount} HP
              </button>
            </div>

            <div className="nb-card bg-surface-pink p-6 text-left flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <GameIcon name="purge" size={20} className="text-ink" />
                  <h3 className="font-display font-bold text-xl text-ink">
                    Purge One Card
                  </h3>
                </div>
                <p className="text-sm font-semibold text-ink">
                  Remove 1 card permanently from your deck to keep draws tight.
                </p>
              </div>
              <button
                type="button"
                disabled={run.deck.length <= 1}
                onClick={() => setPurgeMode(true)}
                className="nb-pill-btn bg-paper text-ink px-5 py-2 text-sm font-bold self-start"
              >
                Purge Card
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <p className="font-display font-bold text-lg text-ink">
                Select a card to purge permanently:
              </p>
              <button
                type="button"
                onClick={() => setPurgeMode(false)}
                className="nb-chip-btn bg-paper text-ink px-4 py-1.5 text-sm font-bold"
              >
                Back
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
              {run.deck.map((inst) => {
                const def = getCardDef(inst.defId);
                if (!def) return null;
                return (
                  <CardTile
                    key={inst.uid}
                    card={def}
                    compact
                    playable
                    actionLabel="Purge"
                    onClick={() => onRestAction('purge', inst.uid)}
                  />
                );
              })}
            </div>
          </div>
        )}
      </section>
    );
  }

  // Pha rương báu: nhận di vật mới
  if (run.phase === 'treasure') {
    return (
      <section
        className="max-w-[760px] mx-auto px-4 py-10"
        aria-label="Treasure node"
      >
        <div className="bg-paper border-[3px] border-ink rounded-[22px] p-6 sm:p-8 space-y-5">
          <div className="flex items-center gap-3">
            <span className="w-11 h-11 rounded-full bg-accent-cyan border-[3px] border-ink flex items-center justify-center shrink-0">
              <GameIcon name="chest" size={22} className="text-ink" />
            </span>
            <div>
              <h2 className="font-display font-bold text-2xl sm:text-3xl text-ink">
                Encrypted Vault
              </h2>
              <p className="text-sm sm:text-base font-medium text-ink-muted">
                An unlocked hardware module waits inside the node cache.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClaimTreasure}
            className="nb-pill-btn bg-accent-cyan text-ink font-display font-bold px-6 py-3 text-base"
          >
            Claim Relic
          </button>
        </div>
      </section>
    );
  }

  // Pha sự kiện bí ẩn với 2 lựa chọn đặt phẳng
  if (run.phase === 'mystery' && run.mystery) {
    return (
      <section
        className="max-w-[820px] mx-auto px-4 py-10 space-y-6"
        aria-label="Mystery event"
      >
        <div className="bg-paper border-[3px] border-ink rounded-[22px] p-6 sm:p-8 space-y-4">
          <div className="flex items-center gap-3">
            <span className="w-11 h-11 rounded-full bg-surface-muted border-[3px] border-ink flex items-center justify-center shrink-0">
              <GameIcon name="mystery" size={22} className="text-ink" />
            </span>
            <h2 className="font-display font-bold text-2xl sm:text-3xl text-ink">
              {run.mystery.title}
            </h2>
          </div>

          <p className="text-base font-medium text-ink leading-relaxed max-w-[65ch]">
            {run.mystery.prompt}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          {run.mystery.choices.map((choice, idx) => {
            const toneClass = idx === 0 ? 'bg-accent-yellow' : 'bg-accent-cyan';
            return (
              <div
                key={choice.id}
                className={`nb-card ${toneClass} p-5 text-left flex flex-col justify-between gap-4`}
              >
                <div className="space-y-1.5">
                  <h3 className="font-display font-bold text-lg text-ink">
                    {choice.label}
                  </h3>
                  <p className="text-sm font-semibold text-ink leading-snug">
                    {choice.description}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onMysteryChoice(choice.id)}
                  className="nb-pill-btn bg-paper text-ink px-5 py-2 text-sm font-bold self-start"
                >
                  {choice.label}
                </button>
              </div>
            );
          })}
        </div>
      </section>
    );
  }

  // Pha kết thúc (chiến thắng hoặc thất bại) kèm thống kê RunStats thật
  if (run.phase === 'victory' || run.phase === 'defeat') {
    const isVictory = run.phase === 'victory';
    const statRows = [
      { label: 'Floors Cleared', value: run.stats.floorsCleared },
      { label: 'Enemies Defeated', value: run.stats.enemiesDefeated },
      { label: 'Cards Played', value: run.stats.cardsPlayed },
      { label: 'Total Damage Dealt', value: run.stats.totalDamageDealt },
      { label: 'Best Turn Damage', value: run.stats.highestSingleTurnDamage },
      { label: 'Max Cards in Turn', value: run.stats.maxCardsInOneTurn },
    ];

    return (
      <section
        className="max-w-[840px] mx-auto px-4 py-10 space-y-6"
        aria-label={isVictory ? 'Run victory' : 'Run defeat'}
      >
        <div className="bg-paper border-[3px] border-ink rounded-[22px] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center gap-4 justify-between">
          <div className="flex items-center gap-4">
            <PixelSprite
              spriteKey={isVictory ? 'player' : 'mainframe_monarch'}
              size={80}
              alt={isVictory ? 'Victorious Runner' : 'Mainframe Monarch'}
            />
            <div>
              <div className="flex items-center gap-2">
                <GameIcon
                  name={isVictory ? 'crown' : 'skull'}
                  size={22}
                  className="text-ink"
                />
                <h2 className="font-display font-bold text-2xl sm:text-3xl text-ink">
                  {isVictory ? 'Mainframe Breached' : 'Run Terminated'}
                </h2>
              </div>
              <p className="mt-1 text-sm sm:text-base font-medium text-ink-muted">
                {isVictory
                  ? 'You dismantled the Mainframe Monarch and cleared the stack.'
                  : 'Your Runner hit zero integrity. Boot a fresh seed to try again.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onNewRun}
            className={`nb-pill-btn ${
              isVictory ? 'bg-accent-lime' : 'bg-accent-pink'
            } text-ink font-display font-bold px-6 py-3 text-base self-start sm:self-auto`}
          >
            Start New Run
          </button>
        </div>

        {/* Bảng thông số thực của lượt chơi */}
        <dl className="grid grid-cols-2 sm:grid-cols-3 gap-4">
          {statRows.map((item) => (
            <div
              key={item.label}
              className="p-4 bg-paper border-[3px] border-ink rounded-[18px]"
            >
              <dt className="text-xs font-bold text-ink-muted">{item.label}</dt>
              <dd className="mt-1 font-mono font-bold text-2xl text-ink tabular-nums">
                {item.value}
              </dd>
            </div>
          ))}
        </dl>
      </section>
    );
  }

  return null;
};
