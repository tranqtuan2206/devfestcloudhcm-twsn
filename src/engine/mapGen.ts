// Bộ sinh bản đồ DAG 8 tầng có seed: không giao cắt cạnh, mọi node đều đến được Boss

import { createRng, hashSeed, nextInt, pickOne } from './rng';
import type { MapNode, MapNodeType, RunMap } from './types';

const TOTAL_ROWS = 8;

// Chọn loại node phù hợp với từng tầng để nhịp độ run cân bằng
function pickNodeTypeForRow(row: number, col: number, rng: () => number): MapNodeType {
  if (row === 0) return 'combat';
  if (row === TOTAL_ROWS - 1) return 'boss';

  // Tầng 1 nhẹ nhàng hơn, chưa thả Elite ngay lập tức
  if (row === 1) {
    const pool: MapNodeType[] = ['combat', 'combat', 'mystery', 'rest'];
    return pickOne(pool, rng);
  }

  // Tầng 6 ngay trước Boss luôn có ít nhất 1 trạm nghỉ (rest) ở giữa hoặc đầu
  if (row === 6) {
    if (col === 1) return 'rest';
    const pool: MapNodeType[] = ['combat', 'elite', 'mystery', 'rest'];
    return pickOne(pool, rng);
  }

  // Tầng 3 đảm bảo có cơ hội nhận kho báu (treasure)
  if (row === 3 && col === 1) {
    return 'treasure';
  }

  const midPool: MapNodeType[] = [
    'combat',
    'combat',
    'combat',
    'elite',
    'mystery',
    'mystery',
    'rest',
    'treasure',
  ];
  return pickOne(midPool, rng);
}

// Nối cạnh đơn điệu giữa 2 tầng liên tiếp: đảm bảo 0 cắt chéo, mọi node đều có đường vào và ra
function connectRowsMonotonic(
  currentRow: MapNode[],
  nextRow: MapNode[],
  rng: () => number,
): void {
  const m = currentRow.length;
  const n = nextRow.length;
  let i = 0;
  let j = 0;

  const addEdge = (fromIdx: number, toIdx: number) => {
    const fromNode = currentRow[fromIdx];
    const toNode = nextRow[toIdx];
    if (!fromNode.nextIds.includes(toNode.id)) {
      fromNode.nextIds.push(toNode.id);
    }
  };

  addEdge(0, 0);

  while (i < m - 1 || j < n - 1) {
    if (i === m - 1) {
      j += 1;
    } else if (j === n - 1) {
      i += 1;
    } else {
      // Chọn bước tiến giữ nguyên thứ tự chỉ số để cạnh không bao giờ giao nhau
      const roll = rng();
      if (roll < 0.34) {
        i += 1;
      } else if (roll < 0.68) {
        j += 1;
      } else {
        i += 1;
        j += 1;
      }
    }
    addEdge(i, j);
  }
}

// Tạo bản đồ 8 tầng (tầng 0 = 3 combat, tầng 1..6 = 3-4 node, tầng 7 = 1 Boss)
export function generateMap(seed: number): RunMap {
  const rng = createRng(hashSeed(seed, 'mapGen'));
  const rowsNodes: MapNode[][] = [];

  for (let row = 0; row < TOTAL_ROWS; row++) {
    let count: number;
    if (row === 0) {
      count = 3;
    } else if (row === TOTAL_ROWS - 1) {
      count = 1;
    } else {
      count = nextInt(rng, 3, 4);
    }

    const rowList: MapNode[] = [];
    for (let col = 0; col < count; col++) {
      rowList.push({
        id: `r${row}_c${col}`,
        row,
        col,
        type: pickNodeTypeForRow(row, col, rng),
        nextIds: [],
        visited: false,
      });
    }

    // Đảm bảo tầng 2..5 có ít nhất 1 node elite để người chơi có cơ hội săn cổ vật
    if (row === 4 && !rowList.some((n) => n.type === 'elite')) {
      rowList[0].type = 'elite';
    }

    rowsNodes.push(rowList);
  }

  for (let row = 0; row < TOTAL_ROWS - 1; row++) {
    connectRowsMonotonic(rowsNodes[row], rowsNodes[row + 1], rng);
  }

  return {
    seed,
    rows: TOTAL_ROWS,
    nodes: rowsNodes.flat(),
    currentNodeId: null,
  };
}

// Trả về danh sách ID các node hợp lệ có thể chọn ở bước tiếp theo
export function getReachableNodeIds(map: RunMap): string[] {
  if (map.currentNodeId === null) {
    return map.nodes.filter((n) => n.row === 0).map((n) => n.id);
  }
  const current = map.nodes.find((n) => n.id === map.currentNodeId);
  return current ? [...current.nextIds] : [];
}
