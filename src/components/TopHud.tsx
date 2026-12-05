import React from 'react';
import type { RelicDefinition, RunState } from '../engine/types';
import { GameIcon } from './GameIcon';
import { TONE_BG_CLASS } from './CardTile';

export interface TopHudProps {
  run: RunState;
  getRelicDef: (relicId: string) => RelicDefinition | undefined;
  onOpenDeck: () => void;
  onNewRun: () => void;
}

// Thanh trạng thái trên cùng hiển thị máu, tầng hiện tại, di vật, bộ bài và seed
export const TopHud: React.FC<TopHudProps> = ({
  run,
  getRelicDef,
  onOpenDeck,
  onNewRun,
}) => {
  // Lấy HP hiện tại từ combat nếu đang trong trận, ngược lại lấy từ run
  const currentHp = run.combat ? run.combat.playerHp : run.playerHp;
  const maxHp = run.combat ? run.combat.playerMaxHp : run.playerMaxHp;
  const hpRatio = maxHp > 0 ? Math.max(0, Math.min(1, currentHp / maxHp)) : 0;

  // Tính tầng hiện tại dựa trên nút đã chọn trên bản đồ
  const currentNode = run.map.currentNodeId
    ? run.map.nodes.find((n) => n.id === run.map.currentNodeId)
    : null;
  const currentFloor = currentNode ? currentNode.row + 1 : 0;

  return (
    <header className="sticky top-0 z-30 bg-paper border-b-[3px] border-ink">
      <div className="max-w-[1360px] mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        {/* Khối trái: tên game, tầng hiện tại và seed */}
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <div className="flex items-center gap-2.5">
            <span
              className="w-9 h-9 rounded-full bg-accent-yellow border-[3px] border-ink flex items-center justify-center shrink-0"
              aria-hidden="true"
            >
              <GameIcon name="bolt" size={18} className="text-ink" />
            </span>
            <h1 className="font-display font-bold text-xl sm:text-2xl text-ink leading-none">
              Stack Breaker
            </h1>
          </div>

          <div className="flex items-center gap-2 px-3 py-1 bg-surface-muted border-[3px] border-ink rounded-full">
            <span className="text-xs font-bold text-ink-muted">Floor</span>
            <span className="font-mono font-bold text-sm text-ink tabular-nums">
              {currentFloor}/{run.map.rows}
            </span>
          </div>

          <div className="hidden md:flex items-center gap-2 px-3 py-1 bg-paper border-[3px] border-ink rounded-full">
            <GameIcon name="seed" size={14} className="text-ink-muted" />
            <span className="text-xs font-semibold text-ink-muted">Seed</span>
            <span className="font-mono font-bold text-xs text-ink tabular-nums">
              {run.seed}
            </span>
          </div>
        </div>

        {/* Khối giữa: thanh máu scaleX và danh sách di vật có tooltip */}
        <div className="flex flex-wrap items-center gap-3">
          <div
            className="flex items-center gap-2.5 px-3 py-1.5 bg-surface-pink border-[3px] border-ink rounded-full"
            aria-label={`Player health ${currentHp} of ${maxHp}`}
          >
            <GameIcon name="heart" size={16} className="text-ink" />
            <span className="font-mono font-bold text-sm text-ink tabular-nums">
              {currentHp}/{maxHp}
            </span>
            <div className="hp-bar-track w-24 sm:w-32 h-3.5">
              <div
                className="hp-bar-fill bg-accent-pink"
                style={{ transform: `scaleX(${hpRatio})` }}
              />
            </div>
          </div>

          {run.relics.length > 0 && (
            <div
              className="flex flex-wrap items-center gap-2"
              aria-label="Active relics"
            >
              {run.relics.map((relicId) => {
                const relic = getRelicDef(relicId);
                if (!relic) return null;
                const toneClass = TONE_BG_CLASS[relic.color] || 'bg-accent-lime';
                return (
                  <div key={relic.id} className="relic-trigger relative">
                    <button
                      type="button"
                      className={`nb-chip-btn ${toneClass} text-ink px-2.5 py-1 flex items-center gap-1.5 text-xs font-bold`}
                      aria-describedby={`relic-tip-${relic.id}`}
                    >
                      <GameIcon name={relic.icon} size={14} className="text-ink" />
                      <span>{relic.name}</span>
                    </button>
                    <div
                      id={`relic-tip-${relic.id}`}
                      role="tooltip"
                      className="relic-tooltip absolute left-0 top-full mt-2 w-60 p-3 bg-paper border-[3px] border-ink rounded-2xl z-50 text-left"
                    >
                      <p className="font-display font-bold text-sm text-ink">
                        {relic.name}
                      </p>
                      <p className="mt-1 text-xs font-medium text-ink-muted leading-snug">
                        {relic.description}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Khối phải: nút mở bộ bài và nút bắt đầu lượt chạy mới */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenDeck}
            className="nb-chip-btn bg-accent-cyan text-ink px-3.5 py-1.5 flex items-center gap-1.5 text-sm font-bold"
          >
            <GameIcon name="deck" size={16} className="text-ink" />
            <span>Deck</span>
            <span className="font-mono font-bold text-sm tabular-nums">
              {run.deck.length}
            </span>
          </button>

          <button
            type="button"
            onClick={onNewRun}
            className="nb-chip-btn bg-accent-yellow text-ink px-3.5 py-1.5 flex items-center gap-1.5 text-sm font-bold"
          >
            <GameIcon name="refresh" size={16} className="text-ink" />
            <span>New Run</span>
          </button>
        </div>
      </div>
    </header>
  );
};
