import React from 'react';
import type { CardColorToken, CardDefinition, CardRarity, CardType, StatusType } from '../engine/types';
import { GameIcon } from './GameIcon';

// Ánh xạ token màu sang lớp nền Tailwind đã khai báo trong @theme
export const TONE_BG_CLASS: Record<CardColorToken, string> = {
  pink: 'bg-accent-pink',
  cyan: 'bg-accent-cyan',
  lime: 'bg-accent-lime',
  yellow: 'bg-accent-yellow',
};

// Nhãn hiển thị chuẩn Sentence case cho loại bài và độ hiếm
const TYPE_LABEL: Record<CardType, string> = {
  attack: 'Attack',
  skill: 'Skill',
  power: 'Power',
};

const RARITY_LABEL: Record<CardRarity, string> = {
  starter: 'Starter',
  common: 'Common',
  uncommon: 'Uncommon',
  rare: 'Rare',
};

// Thông tin hiển thị dùng chung cho 3 hiệu ứng trạng thái cốt lõi
export const STATUS_UI_INFO: Record<
  StatusType,
  { name: string; summary: string; tone: CardColorToken; icon: string }
> = {
  overclock: {
    name: 'Overclock',
    summary: '+2 attack damage per stack; decays by 1 at end of turn.',
    tone: 'yellow',
    icon: 'zap',
  },
  memory_leak: {
    name: 'Memory Leak',
    summary: 'Loses HP equal to stacks at turn start (bypasses Block), then decays by 1.',
    tone: 'pink',
    icon: 'bug',
  },
  firewall: {
    name: 'Firewall',
    summary: 'Retains 3 Block per stack at turn end and reflects stack damage when hit.',
    tone: 'cyan',
    icon: 'shield',
  },
};

export interface CardTileProps {
  card: CardDefinition;
  playable?: boolean;
  selected?: boolean;
  compact?: boolean;
  actionLabel?: string;
  onClick?: () => void;
}

// Thẻ bài Neo-Brutalist có phần đầu mã màu theo hệ bài, viền dày và bóng cứng
export const CardTile: React.FC<CardTileProps> = ({
  card,
  playable = true,
  selected = false,
  compact = false,
  actionLabel,
  onClick,
}) => {
  const headerTone = TONE_BG_CLASS[card.color] || 'bg-accent-yellow';
  const minHeightClass = compact ? 'min-h-[168px]' : 'min-h-[210px]';
  const selectedRing = selected ? 'ring-4 ring-ink -translate-y-1' : '';

  const content = (
    <>
      {/* Phần đầu thẻ bài chứa biểu tượng, tên bài và chi phí năng lượng */}
      <div
        className={`${headerTone} border-b-[3px] border-ink px-3 py-2 flex items-center justify-between gap-2 rounded-t-[14px]`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <GameIcon name={card.icon} size={18} className="text-ink" />
          <span className="font-display font-bold text-sm leading-tight text-ink truncate">
            {card.name}
          </span>
        </div>
        <span
          className="font-mono font-bold text-sm bg-paper text-ink border-[3px] border-ink rounded-full w-7 h-7 flex items-center justify-center shrink-0"
          aria-label={`Energy cost ${card.cost}`}
        >
          {card.cost}
        </span>
      </div>

      {/* Nội dung mô tả hiệu ứng và nhãn phân loại của lá bài */}
      <div className="p-3 flex-1 flex flex-col justify-between gap-3 text-left">
        <div className="space-y-2">
          <p className="text-xs sm:text-sm font-medium text-ink leading-snug">
            {card.description}
          </p>

          {(card.exhaust || card.retain || card.oncePerTurn) && (
            <div className="flex flex-wrap gap-1.5">
              {card.exhaust && (
                <span className="px-2 py-0.5 bg-surface-pink border-2 border-ink rounded-full text-xs font-semibold text-ink">
                  Exhaust
                </span>
              )}
              {card.retain && (
                <span className="px-2 py-0.5 bg-surface-muted border-2 border-ink rounded-full text-xs font-semibold text-ink">
                  Retain
                </span>
              )}
              {card.oncePerTurn && (
                <span className="px-2 py-0.5 bg-accent-yellow border-2 border-ink rounded-full text-xs font-semibold text-ink">
                  Once per turn
                </span>
              )}
            </div>
          )}
        </div>

        {/* Chân thẻ hiển thị loại bài và độ hiếm theo Sentence case */}
        <div className="pt-2 border-t-2 border-ink flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-ink">
            {TYPE_LABEL[card.type]}
          </span>
          <span className="text-xs font-semibold text-ink-muted">
            {actionLabel ?? RARITY_LABEL[card.rarity]}
          </span>
        </div>
      </div>
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={!playable}
        aria-pressed={selected}
        className={`nb-card-interactive w-full flex flex-col overflow-hidden ${minHeightClass} ${selectedRing}`}
      >
        {content}
      </button>
    );
  }

  return (
    <div
      className={`nb-card w-full flex flex-col overflow-hidden ${minHeightClass} ${selectedRing}`}
    >
      {content}
    </div>
  );
};
