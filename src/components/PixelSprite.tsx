import React, { useEffect, useRef } from 'react';
import type { CardColorToken } from '../engine/types';

export interface PixelSpriteProps {
  spriteKey: string;
  tone?: CardColorToken;
  size?: number;
  flip?: boolean;
  alt?: string;
  className?: string;
}

// Ánh xạ ký tự sang tên biến CSS trong :root để không chứa mã màu cứng trong TSX
const PALETTE_VAR_MAP: Record<string, string> = {
  K: '--color-ink',
  W: '--color-pixel-white',
  P: '--color-accent-pink',
  L: '--color-accent-lime',
  Y: '--color-accent-yellow',
  C: '--color-accent-cyan',
  V: '--color-pixel-violet',
  O: '--color-pixel-orange',
  R: '--color-pixel-red',
  T: '--color-pixel-teal',
};

// Bộ sprite pixel-art 16x16 cho nhân vật người chơi và toàn bộ các nhóm quái vật
const SPRITE_GRIDS: Record<string, string[]> = {
  player: [
    '......KKKK......',
    '....KKCCCCKK....',
    '...KCCCCCCCCK...',
    '..KCCKKKKKKCCK..',
    '..KCKWWCCWWKCK..',
    '..KCKWYYYYWKCK..',
    '..KCCKKKKKKCCK..',
    '...KKPPPPPPKK...',
    '..KPPPPPPPPPPK..',
    '.KPPKCCCCCCKPPK.',
    '.KPPKCCCCCCKPPK.',
    '..KKKLLLLLLKKK..',
    '....KLLKKLLK....',
    '....KLL..LLK....',
    '...KYYK..KYYK...',
    '...KKK....KKK...',
  ],
  syntax_slime: [
    '................',
    '.....KKKKKK.....',
    '...KKLLLLLLKK...',
    '..KLLLLLLLLLLK..',
    '.KLLWWLLLLWWLLK.',
    '.KLLWKLLLLWKLLK.',
    '.KLLLLLLLLLLLLK.',
    '.KLLKKKKKKKKLLK.',
    '.KLLKWWYYWWKLLK.',
    '.KLLLLLLLLLLLLK.',
    '..KLLLLLLLLLLK..',
    '..KLLKKLLKKLLK..',
    '...KK..KK..KK...',
    '................',
    '................',
    '................',
  ],
  null_bug: [
    '....K......K....',
    '.....K....K.....',
    '....KKKKKKKK....',
    '...KPPPPPPPPK...',
    '..KPPKKPPKKPPK..',
    '..KPPWYPPYWPPK..',
    '.KKPPPPPPPPPPKK.',
    'KPPKPPPPPPPPKPPK',
    'K..KPPKKKKPPK..K',
    '...KPPPPPPPPK...',
    '..K.KPPPPPPK.K..',
    '.K..KPPKKPPK..K.',
    '....KPP..PPK....',
    '...KYYK..KYYK...',
    '................',
    '................',
  ],
  drone: [
    '......KKKK......',
    '....KKCCCCKK....',
    '..KKCCCCCCCCKK..',
    '.KCCWWWWWWWWCCK.',
    '.KCCKRRRRRRKCCK.',
    '.KCCKRWWWWKRCCK.',
    '.KCCKRRRRRRKCCK.',
    '..KKCCCCCCCCKK..',
    '....KKYYYYKK....',
    '..KK..KKKK..KK..',
    '.KCCK......KCCK.',
    '.KCCK......KCCK.',
    '..KK........KK..',
    '................',
    '................',
    '................',
  ],
  sentinel: [
    '...KKKKKKKKKK...',
    '..KCCCCCCCCCCK..',
    '.KCCKKKKKKKKCCK.',
    '.KCKTTTTTTTTKCK.',
    '.KCKTWWKKWWTKCK.',
    '.KCKTTTTTTTTKCK.',
    '.KCCKKKKKKKKCCK.',
    '..KCCYYYYYYCCK..',
    '.KCCCKKKKKKCCCK.',
    '.KCCKCCCCCCKCCK.',
    '.KCCKCCCCCCKCCK.',
    '..KKKCCCCCCKKK..',
    '....KCC..CCK....',
    '...KCCK..KCCK...',
    '...KKK....KKK...',
    '................',
  ],
  worm: [
    '................',
    '.......KKKKKK...',
    '.....KKOOOOOOK..',
    '....KOOOKKOOKOK.',
    '...KOOOOWKOOWOK.',
    '...KOOOOOOOOOOK.',
    '....KKOOOOOOKK..',
    '....KOOOOOOOOOK.',
    '...KOOOKKKKOOOK.',
    '..KOOOOOOOOOOOK.',
    '.KOOOOOKKKOOOOK.',
    '.KOOOOOK..KKKK..',
    '..KKKKK.........',
    '................',
    '................',
    '................',
  ],
  daemon: [
    '..KK........KK..',
    '.KRRK......KRRK.',
    '.KRRKKKKKKKKRRK.',
    '..KRRRRRRRRRRK..',
    '..KRRKKRRKKRRK..',
    '..KRRWYRRWYRKK..',
    '..KRRRRRRRRRRK..',
    '..KRRKKKKKKRRK..',
    '.KRRRRYYYYRRRRK.',
    '.KRRKRRRRRRKRRK.',
    '.KRRKRRRRRRKRRK.',
    '..KK.KRRRRK.KK..',
    '.....KRKKRK.....',
    '....KRR..RRK....',
    '....KKK..KKK....',
    '................',
  ],
  elite_warden: [
    '...KK..KK..KK...',
    '..KYYKKYYKKYYK..',
    '..KYYYYYYYYYYK..',
    '.KVVKKKKKKKKVVK.',
    '.KVKCCCCCCCCKVK.',
    '.KVKCWWRRWWCKVK.',
    '.KVKCCCCCCCCKVK.',
    '.KVVKKKKKKKKVVK.',
    'KVVVCCCCCCCCVVVK',
    'KVV.KCCCCCCK.VVK',
    'KVV.KYYYYYYK.VVK',
    '.KK.KCCCCCCK.KK.',
    '....KCCKKCCK....',
    '...KVV....VVK...',
    '...KKK....KKK...',
    '................',
  ],
  mainframe_monarch: [
    '.KK..KKKKKK..KK.',
    'KYYKKYYYYYYKKYYK',
    'KYYKYYYYYYYYKYYK',
    '.KKKKKKKKKKKKKK.',
    '.KPPPPPPPPPPPPK.',
    'KPPKKKKKKKKKKPPK',
    'KPKRRWWPPWWRRKPK',
    'KPKRRRRYYRRRRKPK',
    'KPPKKKKKKKKKKPPK',
    '.KPPCCCCCCCCPPK.',
    'KPPPKCCCCCCKPPPK',
    'KPP.KYYYYYYK.PPK',
    '.KK.KCCCCCCK.KK.',
    '....KPPKKPPK....',
    '...KYYK..KYYK...',
    '...KKK....KKK...',
  ],
};

// Chọn mẫu sprite phù hợp theo spriteKey hoặc màu sắc của kẻ địch
function resolveSpriteGrid(spriteKey: string, tone: CardColorToken): string[] {
  const normalized = spriteKey.toLowerCase();
  if (SPRITE_GRIDS[normalized]) {
    return SPRITE_GRIDS[normalized];
  }
  if (normalized.includes('player') || normalized.includes('runner')) {
    return SPRITE_GRIDS.player;
  }
  if (normalized.includes('boss') || normalized.includes('monarch')) {
    return SPRITE_GRIDS.mainframe_monarch;
  }
  if (normalized.includes('warden') || normalized.includes('elite') || normalized.includes('titan')) {
    return SPRITE_GRIDS.elite_warden;
  }
  if (normalized.includes('slime') || normalized.includes('ooze')) {
    return SPRITE_GRIDS.syntax_slime;
  }
  if (normalized.includes('bug') || normalized.includes('rat') || normalized.includes('mite')) {
    return SPRITE_GRIDS.null_bug;
  }
  if (normalized.includes('shield') || normalized.includes('sentinel') || normalized.includes('firewall') || normalized.includes('knight')) {
    return SPRITE_GRIDS.sentinel;
  }
  if (normalized.includes('worm') || normalized.includes('leak') || normalized.includes('hound')) {
    return SPRITE_GRIDS.worm;
  }
  if (normalized.includes('daemon') || normalized.includes('overclock') || normalized.includes('pyro')) {
    return SPRITE_GRIDS.daemon;
  }
  if (normalized.includes('drone') || normalized.includes('turret') || normalized.includes('bot')) {
    return SPRITE_GRIDS.drone;
  }

  // Dự phòng theo tông màu thẻ nếu engine dùng tên spriteKey mới
  if (tone === 'lime') return SPRITE_GRIDS.syntax_slime;
  if (tone === 'cyan') return SPRITE_GRIDS.sentinel;
  if (tone === 'yellow') return SPRITE_GRIDS.drone;
  return SPRITE_GRIDS.null_bug;
}

// Thành phần vẽ linh vật pixel-art 16x16 sắc nét bằng thẻ canvas
export const PixelSprite: React.FC<PixelSpriteProps> = ({
  spriteKey,
  tone = 'pink',
  size = 88,
  flip = false,
  alt,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Đọc giá trị màu trực tiếp từ CSS custom properties ở :root
    const rootStyles = getComputedStyle(document.documentElement);
    const resolvedColors: Record<string, string> = {};
    for (const [symbol, cssVar] of Object.entries(PALETTE_VAR_MAP)) {
      resolvedColors[symbol] = rootStyles.getPropertyValue(cssVar).trim();
    }

    const grid = resolveSpriteGrid(spriteKey, tone);
    ctx.clearRect(0, 0, 16, 16);

    for (let y = 0; y < 16; y++) {
      const row = grid[y] ?? '';
      for (let x = 0; x < 16; x++) {
        const ch = row[x];
        if (!ch || ch === '.') continue;
        const fill = resolvedColors[ch] || resolvedColors.K;
        if (!fill) continue;
        ctx.fillStyle = fill;
        const drawX = flip ? 15 - x : x;
        ctx.fillRect(drawX, y, 1, 1);
      }
    }
  }, [spriteKey, tone, flip]);

  return (
    <canvas
      ref={canvasRef}
      width={16}
      height={16}
      style={{ width: size, height: size }}
      className={`pixel-canvas block shrink-0 ${className}`}
      role={alt ? 'img' : undefined}
      aria-label={alt}
      aria-hidden={alt ? undefined : true}
    />
  );
};
