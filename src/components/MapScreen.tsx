import React, { useMemo } from 'react';
import type { MapNode, MapNodeType, RunMap } from '../engine/types';
import { GameIcon } from './GameIcon';

export interface MapScreenProps {
  map: RunMap;
  reachableNodeIds: string[];
  lastNotice: string | null;
  onSelectNode: (nodeId: string) => void;
}

interface NodeStyleMeta {
  label: string;
  icon: string;
  bgClass: string;
}

const NODE_META: Record<MapNodeType, NodeStyleMeta> = {
  combat: { label: 'Combat', icon: 'sword', bgClass: 'bg-accent-pink' },
  elite: { label: 'Elite', icon: 'skull', bgClass: 'bg-accent-yellow' },
  rest: { label: 'Rest', icon: 'flame', bgClass: 'bg-accent-lime' },
  treasure: { label: 'Treasure', icon: 'chest', bgClass: 'bg-accent-cyan' },
  mystery: { label: 'Mystery', icon: 'mystery', bgClass: 'bg-surface-muted' },
  boss: { label: 'Boss', icon: 'crown', bgClass: 'bg-accent-pink' },
};

interface PositionedNode {
  node: MapNode;
  xPct: number;
  yPct: number;
}

// Tính tọa độ phần trăm cố định cho từng nút trên lưới 8 tầng
function computeNodePositions(map: RunMap): Map<string, PositionedNode> {
  const positions = new Map<string, PositionedNode>();
  const totalRows = Math.max(map.rows, 2);

  for (let row = 0; row < map.rows; row++) {
    const rowNodes = map.nodes
      .filter((n) => n.row === row)
      .sort((a, b) => a.col - b.col);
    const count = rowNodes.length;
    const yPct = 8 + (row / (totalRows - 1)) * 84;

    rowNodes.forEach((node, idx) => {
      const xPct = count <= 1 ? 50 : 15 + (idx / (count - 1)) * 70;
      positions.set(node.id, { node, xPct, yPct });
    });
  }

  return positions;
}

// Màn hình bản đồ DAG 8 tầng cho phép chọn nhánh tiến công
export const MapScreen: React.FC<MapScreenProps> = ({
  map,
  reachableNodeIds,
  lastNotice,
  onSelectNode,
}) => {
  const reachableSet = useMemo(() => new Set(reachableNodeIds), [reachableNodeIds]);
  const positions = useMemo(() => computeNodePositions(map), [map]);

  // Tạo danh sách các cạnh nối giữa hai tầng liên tiếp để vẽ bằng SVG
  const edges = useMemo(() => {
    const list: Array<{
      id: string;
      from: PositionedNode;
      to: PositionedNode;
      activePath: boolean;
      visitedPath: boolean;
    }> = [];

    for (const node of map.nodes) {
      const fromPos = positions.get(node.id);
      if (!fromPos) continue;
      for (const nextId of node.nextIds) {
        const toPos = positions.get(nextId);
        if (!toPos) continue;
        const visitedPath = node.visited && toPos.node.visited;
        const activePath =
          (node.id === map.currentNodeId || (!map.currentNodeId && node.row === 0)) &&
          reachableSet.has(nextId);
        list.push({
          id: `${node.id}-${nextId}`,
          from: fromPos,
          to: toPos,
          activePath,
          visitedPath,
        });
      }
    }

    return list;
  }, [map.nodes, map.currentNodeId, positions, reachableSet]);

  return (
    <section
      className="max-w-[1160px] mx-auto px-4 py-6"
      aria-label="Network progression map"
    >
      {/* Tiêu đề màn hình bản đồ và chú giải ký hiệu nút */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-5">
        <div>
          <h2 className="font-display font-bold text-2xl sm:text-3xl text-ink">
            Network Route
          </h2>
          <p className="mt-1 text-sm sm:text-base font-medium text-ink-muted">
            Select a highlighted node to breach deeper toward the Mainframe Monarch.
          </p>
        </div>

        <ul className="flex flex-wrap items-center gap-2" aria-label="Node legend">
          {(['combat', 'elite', 'rest', 'treasure', 'mystery', 'boss'] as MapNodeType[]).map(
            (type) => {
              const meta = NODE_META[type];
              return (
                <li
                  key={type}
                  className={`px-2.5 py-1 ${meta.bgClass} border-[3px] border-ink rounded-full flex items-center gap-1.5 text-xs font-bold text-ink`}
                >
                  <GameIcon name={meta.icon} size={13} className="text-ink" />
                  <span>{meta.label}</span>
                </li>
              );
            },
          )}
        </ul>
      </div>

      {/* Thông báo kết quả sự kiện gần nhất nếu có */}
      {lastNotice && (
        <div
          role="status"
          className="mb-5 px-4 py-3 bg-accent-yellow border-[3px] border-ink rounded-2xl flex items-center gap-2.5 text-sm font-bold text-ink"
        >
          <GameIcon name="sparkles" size={18} className="text-ink" />
          <span>{lastNotice}</span>
        </div>
      )}

      {/* Khung sơ đồ nhánh đặt trực tiếp trên nền chấm bi */}
      <div className="relative w-full h-[640px] sm:h-[680px] border-[3px] border-ink rounded-[22px] bg-paper-dots overflow-hidden">
        {/* Nhãn số tầng ở cạnh trái */}
        <div
          className="absolute left-3 inset-y-0 pointer-events-none select-none"
          aria-hidden="true"
        >
          {Array.from({ length: map.rows }, (_, row) => {
            const yPct = 8 + (row / Math.max(map.rows - 1, 1)) * 84;
            return (
              <span
                key={row}
                style={{ top: `${yPct}%` }}
                className="absolute -translate-y-1/2 font-body font-bold text-xs text-ink-muted bg-paper px-1.5 py-0.5 border-2 border-ink rounded-full tabular-nums"
              >
                F{row + 1}
              </span>
            );
          })}
        </div>

        {/* Đường nối SVG giữa các tầng */}
        <svg
          viewBox="0 0 1000 680"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full pointer-events-none text-ink"
          aria-hidden="true"
        >
          {edges.map((edge) => {
            const x1 = edge.from.xPct * 10;
            const y1 = edge.from.yPct * 6.8;
            const x2 = edge.to.xPct * 10;
            const y2 = edge.to.yPct * 6.8;
            const strokeWidth = edge.activePath || edge.visitedPath ? 4 : 2.5;
            const opacity = edge.activePath ? 1 : edge.visitedPath ? 0.85 : 0.28;
            const dash = edge.activePath || edge.visitedPath ? undefined : '7 7';

            return (
              <line
                key={edge.id}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke="currentColor"
                strokeWidth={strokeWidth}
                strokeDasharray={dash}
                strokeLinecap="round"
                opacity={opacity}
              />
            );
          })}
        </svg>

        {/* Các nút tương tác đặt theo tọa độ đã tính */}
        {Array.from(positions.values()).map(({ node, xPct, yPct }) => {
          const meta = NODE_META[node.type];
          const isReachable = reachableSet.has(node.id);
          const isCurrent = map.currentNodeId === node.id;
          const isBoss = node.type === 'boss';

          const stateStyle = isReachable
            ? `${meta.bgClass} ring-4 ring-ink`
            : isCurrent
              ? `${meta.bgClass} opacity-90`
              : node.visited
                ? 'bg-paper opacity-55'
                : `${meta.bgClass} opacity-65`;

          return (
            <div
              key={node.id}
              style={{ left: `${xPct}%`, top: `${yPct}%` }}
              className="absolute -translate-x-1/2 -translate-y-1/2 z-10"
            >
              <button
                type="button"
                disabled={!isReachable}
                onClick={() => onSelectNode(node.id)}
                aria-label={`Floor ${node.row + 1} ${meta.label} node${
                  isReachable ? ' available' : node.visited ? ' cleared' : ' locked'
                }`}
                className={`nb-pill-btn ${stateStyle} text-ink flex items-center gap-2 font-bold ${
                  isBoss ? 'px-5 py-2.5 text-base' : 'px-3.5 py-2 text-xs sm:text-sm'
                }`}
              >
                <GameIcon
                  name={node.visited && !isCurrent ? 'check' : meta.icon}
                  size={isBoss ? 20 : 16}
                  className="text-ink"
                />
                <span>{isBoss ? 'Mainframe Monarch' : meta.label}</span>
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
};
