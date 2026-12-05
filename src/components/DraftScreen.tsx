import React from 'react';
import type { DraftReward } from '../engine/types';
import { CardTile, TONE_BG_CLASS } from './CardTile';
import { GameIcon } from './GameIcon';

export interface DraftScreenProps {
  draft: DraftReward;
  onPickCard: (cardDefId: string) => void;
  onSkipDraft: () => void;
}

// Màn hình chọn thưởng sau chiến thắng: chọn 1 trong 3 lá bài hoặc bỏ qua để hồi máu
export const DraftScreen: React.FC<DraftScreenProps> = ({
  draft,
  onPickCard,
  onSkipDraft,
}) => {
  const relicTone = draft.relic
    ? TONE_BG_CLASS[draft.relic.color] || 'bg-accent-lime'
    : 'bg-accent-lime';

  return (
    <section
      className="max-w-[1040px] mx-auto px-4 py-8 space-y-6"
      aria-label="Combat rewards"
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="font-display font-bold text-3xl text-ink">
            Combat Cleared
          </h2>
          <p className="mt-1 text-sm sm:text-base font-medium text-ink-muted">
            Select one card to add to your deck, or skip to recover{' '}
            <span className="font-mono font-bold text-ink tabular-nums">
              +{draft.bonusHpOnSkip}
            </span>{' '}
            HP.
          </p>
        </div>

        <button
          type="button"
          onClick={onSkipDraft}
          className="nb-pill-btn bg-accent-yellow text-ink font-display font-bold px-6 py-2.5 text-sm sm:text-base self-start sm:self-auto"
        >
          Skip (+{draft.bonusHpOnSkip} HP)
        </button>
      </div>

      {/* Hiển thị di vật thưởng thêm nếu vừa vượt qua nút Elite */}
      {draft.relic && (
        <div
          className={`${relicTone} border-[3px] border-ink rounded-2xl p-4 flex items-center gap-3.5`}
        >
          <span className="w-10 h-10 rounded-full bg-paper border-[3px] border-ink flex items-center justify-center shrink-0">
            <GameIcon name={draft.relic.icon} size={20} className="text-ink" />
          </span>
          <div className="min-w-0">
            <p className="font-display font-bold text-base text-ink">
              Relic Acquired: {draft.relic.name}
            </p>
            <p className="text-sm font-medium text-ink leading-snug">
              {draft.relic.description}
            </p>
          </div>
        </div>
      )}

      {/* Lưới 3 lá bài lựa chọn */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
        {draft.cards.map((card) => (
          <CardTile
            key={card.id}
            card={card}
            playable
            actionLabel="Add to deck"
            onClick={() => onPickCard(card.id)}
          />
        ))}
      </div>
    </section>
  );
};
