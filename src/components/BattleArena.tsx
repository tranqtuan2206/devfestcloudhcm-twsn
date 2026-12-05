import React, { useEffect, useState } from 'react';
import type {
  CardDefinition,
  CombatFxEvent,
  CombatState,
  EnemyIntent,
  StatusMap,
  StatusType,
} from '../engine/types';
import { CardTile, STATUS_UI_INFO, TONE_BG_CLASS } from './CardTile';
import { GameIcon } from './GameIcon';
import { PixelSprite } from './PixelSprite';

export interface BattleArenaProps {
  combat: CombatState;
  getCardDef: (defId: string) => CardDefinition | undefined;
  canPlayCard: (combat: CombatState, cardUid: string, targetEnemyUid?: string) => boolean;
  onPlayCard: (cardUid: string, targetEnemyUid?: string) => void;
  onEndTurn: () => void;
  onOpenPile: (pile: 'draw' | 'discard' | 'exhaust') => void;
}

// Xác định màu nền và biểu tượng cho ý định hành động của kẻ địch
function getIntentStyle(intent: EnemyIntent): { bgClass: string; icon: string } {
  switch (intent.kind) {
    case 'attack':
    case 'multi_attack':
    case 'attack_and_leak':
    case 'attack_and_defend':
      return { bgClass: 'bg-accent-pink', icon: 'sword' };
    case 'defend':
    case 'firewall_stance':
      return { bgClass: 'bg-accent-cyan', icon: 'shield' };
    case 'buff_overclock':
      return { bgClass: 'bg-accent-yellow', icon: 'zap' };
    case 'debuff_leak':
      return { bgClass: 'bg-accent-lime', icon: 'bug' };
    default:
      return { bgClass: 'bg-paper', icon: 'warning' };
  }
}

// Hiển thị danh sách các hiệu ứng trạng thái đang hoạt động trên một đơn vị
const StatusBadgeRow: React.FC<{ statuses: StatusMap }> = ({ statuses }) => {
  const active = (Object.keys(statuses) as StatusType[]).filter(
    (key) => statuses[key] > 0,
  );
  if (active.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center justify-center gap-1.5">
      {active.map((statusKey) => {
        const info = STATUS_UI_INFO[statusKey];
        const bg = TONE_BG_CLASS[info.tone];
        return (
          <span
            key={statusKey}
            title={info.summary}
            className={`${bg} border-2 border-ink rounded-full px-2.5 py-0.5 flex items-center gap-1 text-xs font-bold text-ink`}
          >
            <GameIcon name={info.icon} size={13} className="text-ink" />
            <span>{info.name}</span>
            <span className="font-mono font-bold tabular-nums">
              {statuses[statusKey]}
            </span>
          </span>
        );
      })}
    </div>
  );
};

// Hiển thị hiệu ứng chữ bay khi sát thương, giáp hoặc trạng thái xảy ra
const FloatingFxLayer: React.FC<{ events: CombatFxEvent[] }> = ({ events }) => {
  if (events.length === 0) return null;
  return (
    <div
      className="pointer-events-none absolute -top-4 inset-x-0 flex flex-col items-center gap-1 z-20"
      aria-hidden="true"
    >
      {events.slice(-3).map((fx) => {
        const bgClass = TONE_BG_CLASS[fx.tone] || 'bg-accent-yellow';
        return (
          <span
            key={fx.id}
            className={`anim-fx-pop ${bgClass} border-[3px] border-ink rounded-full px-3 py-0.5 font-mono font-bold text-sm text-ink`}
          >
            {fx.label}
          </span>
        );
      })}
    </div>
  );
};

// Màn hình chiến đấu với khu vực nhân vật, kẻ địch có ý định rõ ràng và khay bài dưới đáy
export const BattleArena: React.FC<BattleArenaProps> = ({
  combat,
  getCardDef,
  canPlayCard,
  onPlayCard,
  onEndTurn,
  onOpenPile,
}) => {
  const firstAliveEnemy = combat.enemies.find((e) => e.hp > 0);
  const [selectedTargetUid, setSelectedTargetUid] = useState<string | undefined>(
    firstAliveEnemy?.uid,
  );

  // Tự động chuyển mục tiêu sang kẻ địch còn sống đầu tiên nếu mục tiêu cũ bị hạ
  useEffect(() => {
    const currentAlive = combat.enemies.find(
      (e) => e.uid === selectedTargetUid && e.hp > 0,
    );
    if (!currentAlive) {
      setSelectedTargetUid(combat.enemies.find((e) => e.hp > 0)?.uid);
    }
  }, [combat.enemies, selectedTargetUid]);

  // Kiểm tra trạng thái hoạt ảnh tấn công/bị đánh từ hàng đợi fxQueue gần nhất
  const latestFx = combat.fxQueue[combat.fxQueue.length - 1];
  const playerLunge = latestFx?.kind === 'card_play';
  const playerHit =
    latestFx?.targetId === 'player' &&
    (latestFx.kind === 'enemy_attack' || latestFx.kind === 'damage');

  const lastLog = combat.combatLog[combat.combatLog.length - 1];

  return (
    <section
      className="flex flex-col min-h-[calc(100dvh-74px)] justify-between"
      aria-label="Combat arena"
    >
      {/* Khu vực sân đấu chính đặt phẳng trên nền giấy chấm bi */}
      <div className="flex-1 max-w-[1320px] w-full mx-auto px-4 py-5 flex flex-col justify-between gap-5">
        {/* Dải thông tin lượt đấu và nhật ký hành động mới nhất */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="px-3.5 py-1 bg-paper border-[3px] border-ink rounded-full text-sm font-bold text-ink">
              Turn <span className="font-mono tabular-nums">{combat.turn}</span>
            </span>
            <span className="px-3.5 py-1 bg-accent-yellow border-[3px] border-ink rounded-full flex items-center gap-1.5 text-sm font-bold text-ink">
              <GameIcon name="zap" size={16} className="text-ink" />
              <span>Energy</span>
              <span className="font-mono tabular-nums">
                {combat.energy}/{combat.maxEnergy}
              </span>
            </span>
          </div>

          {lastLog && (
            <p
              role="status"
              className="px-3.5 py-1.5 bg-paper border-[3px] border-ink rounded-full text-xs sm:text-sm font-semibold text-ink max-w-[65ch] truncate"
            >
              {lastLog}
            </p>
          )}
        </div>

        {/* Sân khấu giao chiến: bên trái là Runner, bên phải là 1-3 kẻ địch */}
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.5fr)] gap-6 items-end py-4 px-4 sm:px-6 border-[3px] border-ink rounded-[22px] bg-paper-dots">
          {/* Khu vực người chơi */}
          <div className="relative flex flex-col items-center gap-3 py-2">
            <FloatingFxLayer
              events={combat.fxQueue.filter((fx) => fx.targetId === 'player')}
            />

            <div className="flex items-center gap-2">
              <span className="px-3 py-1 bg-paper border-[3px] border-ink rounded-full font-display font-bold text-base text-ink">
                Runner
              </span>
              {combat.playerBlock > 0 && (
                <span className="px-3 py-1 bg-accent-cyan border-[3px] border-ink rounded-full flex items-center gap-1 text-sm font-bold text-ink">
                  <GameIcon name="shield" size={15} className="text-ink" />
                  <span className="font-mono tabular-nums">{combat.playerBlock}</span>
                </span>
              )}
            </div>

            <div className={playerHit ? 'anim-hit' : playerLunge ? 'anim-lunge' : ''}>
              <PixelSprite spriteKey="player" size={104} alt="Runner sprite" />
            </div>

            {/* Thanh máu người chơi co giãn bằng scaleX */}
            <div className="w-full max-w-[230px] space-y-1.5">
              <div className="hp-bar-track h-4">
                <div
                  className="hp-bar-fill bg-accent-pink"
                  style={{
                    transform: `scaleX(${
                      combat.playerMaxHp > 0
                        ? Math.max(0, Math.min(1, combat.playerHp / combat.playerMaxHp))
                        : 0
                    })`,
                  }}
                />
              </div>
              <p className="text-center font-mono font-bold text-sm text-ink tabular-nums">
                {combat.playerHp}/{combat.playerMaxHp}
              </p>
            </div>

            <StatusBadgeRow statuses={combat.playerStatuses} />
          </div>

          {/* Khu vực kẻ địch: mỗi kẻ địch là một đơn vị chọn mục tiêu trực tiếp */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 items-end justify-items-center">
            {combat.enemies.map((enemy) => {
              const alive = enemy.hp > 0;
              const isSelected = alive && selectedTargetUid === enemy.uid;
              const intentStyle = getIntentStyle(enemy.currentIntent);
              const enemyFx = combat.fxQueue.filter((fx) => fx.targetId === enemy.uid);
              const enemyHit = enemyFx.some((fx) => fx.kind === 'damage');
              const hpRatio =
                enemy.maxHp > 0 ? Math.max(0, Math.min(1, enemy.hp / enemy.maxHp)) : 0;

              return (
                <button
                  key={enemy.uid}
                  type="button"
                  disabled={!alive}
                  onClick={() => alive && setSelectedTargetUid(enemy.uid)}
                  aria-pressed={isSelected}
                  aria-label={`${enemy.name}, ${enemy.hp} of ${enemy.maxHp} HP, intent ${enemy.currentIntent.label}`}
                  className={`relative w-full max-w-[230px] p-3 rounded-[18px] border-[3px] flex flex-col items-center gap-2.5 transition-transform duration-150 ${
                    !alive
                      ? 'border-ink opacity-35 cursor-not-allowed bg-paper'
                      : isSelected
                        ? 'border-ink bg-surface-pink ring-4 ring-ink -translate-y-1'
                        : 'border-ink bg-paper hover:-translate-y-0.5'
                  }`}
                >
                  <FloatingFxLayer events={enemyFx} />

                  {/* Nhãn ý định nổi bật phía trên kẻ địch */}
                  {alive ? (
                    <div
                      className={`${intentStyle.bgClass} border-[3px] border-ink rounded-full px-3 py-1 flex items-center gap-1.5 text-xs font-bold text-ink`}
                    >
                      <GameIcon name={intentStyle.icon} size={14} className="text-ink" />
                      <span>{enemy.currentIntent.label}</span>
                    </div>
                  ) : (
                    <span className="bg-surface-muted border-2 border-ink rounded-full px-3 py-0.5 text-xs font-bold text-ink-muted">
                      Defeated
                    </span>
                  )}

                  <div className={enemyHit ? 'anim-hit' : ''}>
                    <PixelSprite
                      spriteKey={enemy.spriteKey}
                      tone={enemy.color}
                      size={enemy.tier === 'boss' ? 104 : 88}
                      flip
                      alt={`${enemy.name} sprite`}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-1.5">
                    <span className="font-display font-bold text-sm sm:text-base text-ink">
                      {enemy.name}
                    </span>
                    {enemy.tier !== 'normal' && (
                      <span className="px-2 py-0.5 bg-accent-yellow border-2 border-ink rounded-full text-xs font-bold text-ink">
                        {enemy.tier === 'boss' ? 'Boss' : 'Elite'}
                      </span>
                    )}
                    {isSelected && (
                      <span className="px-2 py-0.5 bg-accent-lime border-2 border-ink rounded-full text-xs font-bold text-ink">
                        Target
                      </span>
                    )}
                  </div>

                  {/* Thanh máu kẻ địch và giáp hiện tại */}
                  <div className="w-full space-y-1">
                    <div className="hp-bar-track h-3.5">
                      <div
                        className="hp-bar-fill bg-accent-pink"
                        style={{ transform: `scaleX(${hpRatio})` }}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs font-bold text-ink">
                      <span className="font-mono tabular-nums">
                        {enemy.hp}/{enemy.maxHp}
                      </span>
                      {enemy.block > 0 && (
                        <span className="px-2 py-0.5 bg-accent-cyan border-2 border-ink rounded-full flex items-center gap-1">
                          <GameIcon name="shield" size={12} className="text-ink" />
                          <span className="font-mono tabular-nums">{enemy.block}</span>
                        </span>
                      )}
                    </div>
                  </div>

                  <StatusBadgeRow statuses={enemy.statuses} />
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Khay bài phẳng cố định dưới đáy: tách biệt hoàn toàn, không lồng card trong card */}
      <div className="border-t-[3px] border-ink bg-paper">
        <div className="max-w-[1360px] mx-auto px-4 py-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Các nút xem chồng bài Rút / Bỏ / Loại bỏ */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenPile('draw')}
                className="nb-chip-btn bg-accent-cyan text-ink px-3 py-1.5 flex items-center gap-1.5 text-xs sm:text-sm font-bold"
              >
                <GameIcon name="draw" size={15} className="text-ink" />
                <span>Draw</span>
                <span className="font-mono tabular-nums">{combat.drawPile.length}</span>
              </button>

              <button
                type="button"
                onClick={() => onOpenPile('discard')}
                className="nb-chip-btn bg-surface-muted text-ink px-3 py-1.5 flex items-center gap-1.5 text-xs sm:text-sm font-bold"
              >
                <GameIcon name="discard" size={15} className="text-ink" />
                <span>Discard</span>
                <span className="font-mono tabular-nums">{combat.discardPile.length}</span>
              </button>

              <button
                type="button"
                onClick={() => onOpenPile('exhaust')}
                className="nb-chip-btn bg-surface-pink text-ink px-3 py-1.5 flex items-center gap-1.5 text-xs sm:text-sm font-bold"
              >
                <GameIcon name="purge" size={15} className="text-ink" />
                <span>Exhaust</span>
                <span className="font-mono tabular-nums">{combat.exhaustPile.length}</span>
              </button>
            </div>

            <button
              type="button"
              disabled={combat.isOver}
              onClick={onEndTurn}
              className="nb-pill-btn bg-accent-pink text-ink font-display font-bold px-6 py-2.5 text-sm sm:text-base"
            >
              End Turn
            </button>
          </div>

          {/* Danh sách bài trên tay */}
          {combat.hand.length === 0 ? (
            <p className="py-6 text-center text-sm font-semibold text-ink-muted">
              Hand is empty. Press End Turn to cycle your deck.
            </p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
              {combat.hand.map((inst) => {
                const def = getCardDef(inst.defId);
                if (!def) return null;
                const targetId =
                  def.target === 'enemy' ? selectedTargetUid ?? firstAliveEnemy?.uid : undefined;
                const playable = canPlayCard(combat, inst.uid, targetId);

                return (
                  <CardTile
                    key={inst.uid}
                    card={def}
                    playable={playable}
                    onClick={() => onPlayCard(inst.uid, targetId)}
                  />
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
