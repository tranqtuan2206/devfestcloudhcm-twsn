// Bộ sinh số ngẫu nhiên có seed (Mulberry32) đảm bảo mọi lượt chơi có thể tái lập

export type RngFn = () => number;

// Chuẩn hóa seed về số nguyên dương 32-bit khác 0
export function normalizeSeed(seed?: number): number {
  if (typeof seed !== 'number' || !Number.isFinite(seed)) {
    return (Math.floor(Math.random() * 0xffffffff) >>> 0) || 1;
  }
  const intSeed = Math.floor(seed) >>> 0;
  return intSeed === 0 ? 1 : intSeed;
}

// Tạo hàm PRNG Mulberry32 trả về số thực trong [0, 1)
export function createRng(seed: number): RngFn {
  let state = normalizeSeed(seed);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Trộn nhiều tham số thành một seed 32-bit ổn định (FNV-1a)
export function hashSeed(...parts: Array<number | string>): number {
  let hash = 2166136261;
  for (const part of parts) {
    const str = String(part);
    for (let i = 0; i < str.length; i++) {
      hash ^= str.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    hash ^= 0x9e3779b9;
    hash = Math.imul(hash, 16777619);
  }
  const normalized = hash >>> 0;
  return normalized === 0 ? 1 : normalized;
}

// Sinh số nguyên ngẫu nhiên trong khoảng [min, max] (bao gồm cả hai đầu)
export function nextInt(rng: RngFn, min: number, max: number): number {
  if (max <= min) return min;
  return min + Math.floor(rng() * (max - min + 1));
}

// Xáo trộn mảng theo Fisher-Yates và trả về mảng mới (không làm biến đổi mảng gốc)
export function shuffle<T>(items: readonly T[], rng: RngFn): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = result[i];
    result[i] = result[j];
    result[j] = tmp;
  }
  return result;
}

// Chọn ngẫu nhiên 1 phần tử từ mảng không rỗng
export function pickOne<T>(items: readonly T[], rng: RngFn): T {
  if (items.length === 0) {
    throw new Error('Không thể chọn phần tử từ mảng rỗng');
  }
  const index = Math.floor(rng() * items.length);
  return items[index];
}

// Chọn tối đa count phần tử khác nhau từ mảng
export function pickMany<T>(items: readonly T[], count: number, rng: RngFn): T[] {
  if (count <= 0 || items.length === 0) return [];
  return shuffle(items, rng).slice(0, Math.min(count, items.length));
}
