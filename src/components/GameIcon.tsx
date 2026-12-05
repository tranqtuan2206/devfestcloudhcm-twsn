import React from 'react';

export interface GameIconProps {
  name: string;
  size?: number;
  className?: string;
}

// Tập hợp biểu tượng SVG sắc nét (<= 24px), dùng currentColor theo token của giao diện
export const GameIcon: React.FC<GameIconProps> = ({
  name,
  size = 18,
  className = '',
}) => {
  // Giới hạn kích thước tối đa 24px để tuân thủ chuẩn biểu tượng giao diện
  const clampedSize = Math.min(Math.max(size, 12), 24);
  const key = name.toLowerCase();

  const renderPaths = () => {
    switch (key) {
      case 'sword':
      case 'attack':
      case 'combat':
      case 'strike':
        return (
          <>
            <path d="M14.5 3.5L20.5 3.5L20.5 9.5L10 20L4 14L14.5 3.5Z" />
            <path d="M6.5 11.5L12.5 17.5" />
            <path d="M3 21L6.5 17.5" />
          </>
        );

      case 'shield':
      case 'block':
      case 'defend':
      case 'firewall':
        return (
          <path d="M12 3L4 6.5V12C4 16.8 7.4 20.4 12 22C16.6 20.4 20 16.8 20 12V6.5L12 3Z" />
        );

      case 'zap':
      case 'bolt':
      case 'energy':
      case 'overclock':
      case 'pulse':
        return (
          <path d="M13 2L4.5 13.5H11.5L10.5 22L19.5 10.5H12.5L13 2Z" />
        );

      case 'bug':
      case 'virus':
      case 'leak':
      case 'memory_leak':
      case 'debuff':
        return (
          <>
            <rect x="7" y="7" width="10" height="12" rx="5" />
            <path d="M9 7V5.5C9 4.1 10.3 3 12 3C13.7 3 15 4.1 15 5.5V7" />
            <path d="M4 10H7M17 10H20M4 14H7M17 14H20M5 18L7.5 16.5M19 18L16.5 16.5" />
          </>
        );

      case 'heart':
      case 'heal':
      case 'hp':
        return (
          <path d="M12 20.5C12 20.5 4 15.2 4 9.2C4 6.5 6.1 4.5 8.6 4.5C10.2 4.5 11.4 5.3 12 6.5C12.6 5.3 13.8 4.5 15.4 4.5C17.9 4.5 20 6.5 20 9.2C20 15.2 12 20.5 12 20.5Z" />
        );

      case 'skull':
      case 'elite':
      case 'defeat':
        return (
          <>
            <path d="M12 3C7.6 3 4 6.4 4 10.6C4 13.2 5.4 15.4 7.5 16.7V20H16.5V16.7C18.6 15.4 20 13.2 20 10.6C20 6.4 16.4 3 12 3Z" />
            <circle cx="9.2" cy="11" r="1.4" />
            <circle cx="14.8" cy="11" r="1.4" />
            <path d="M10.5 17V20M13.5 17V20" />
          </>
        );

      case 'crown':
      case 'boss':
      case 'victory':
        return (
          <>
            <path d="M3 18L5 7L9.5 11.5L12 5L14.5 11.5L19 7L21 18H3Z" />
            <path d="M4 21H20" />
          </>
        );

      case 'flame':
      case 'rest':
      case 'campfire':
        return (
          <>
            <path d="M12 3C12 3 17 7.2 17 12.2C17 15.2 14.8 17.5 12 17.5C9.2 17.5 7 15.2 7 12.2C7 10.1 8.1 8.4 9.2 7.2C9.4 8.8 10.5 9.8 11.5 9.8C11.2 7.5 12 3 12 3Z" />
            <path d="M5 20.5L19 18.5M5 18.5L19 20.5" />
          </>
        );

      case 'chest':
      case 'treasure':
      case 'relic':
        return (
          <>
            <rect x="3.5" y="7" width="17" height="13" rx="2.5" />
            <path d="M3.5 12H20.5" />
            <rect x="10.2" y="10.2" width="3.6" height="4.2" rx="1" />
          </>
        );

      case 'mystery':
      case 'question':
        return (
          <>
            <circle cx="12" cy="12" r="9" />
            <path d="M9.5 9.2C9.5 7.9 10.6 7 12 7C13.5 7 14.5 7.9 14.5 9.2C14.5 10.4 13.5 11 12.6 11.6C12.1 11.9 12 12.3 12 13V13.6" />
            <circle cx="12" cy="16.8" r="0.9" />
          </>
        );

      case 'cpu':
      case 'chip':
      case 'power':
      case 'terminal':
        return (
          <>
            <rect x="6" y="6" width="12" height="12" rx="2" />
            <rect x="9.5" y="9.5" width="5" height="5" rx="0.5" />
            <path d="M9 3V6M15 3V6M9 18V21M15 18V21M3 9H6M3 15H6M18 9H21M18 15H21" />
          </>
        );

      case 'deck':
      case 'layers':
      case 'draw':
      case 'discard':
        return (
          <>
            <rect x="5" y="4" width="14" height="10" rx="2" />
            <path d="M4 17H20M6 20.5H18" />
          </>
        );

      case 'refresh':
      case 'new':
      case 'cycle':
        return (
          <>
            <path d="M20 7V3M20 7H16M4 17V21M4 17H8" />
            <path d="M5.5 10C6.4 6.8 9.2 4.5 12.5 4.5C15.5 4.5 18 6.3 19.2 8.9" />
            <path d="M18.5 14C17.6 17.2 14.8 19.5 11.5 19.5C8.5 19.5 6 17.7 4.8 15.1" />
          </>
        );

      case 'sparkles':
      case 'star':
      case 'special':
      case 'double':
        return (
          <path d="M12 2.5L14.4 8.6L20.8 9.4L16 13.8L17.4 20.2L12 17L6.6 20.2L8 13.8L3.2 9.4L9.6 8.6L12 2.5Z" />
        );

      case 'purge':
      case 'exhaust':
      case 'trash':
        return (
          <>
            <path d="M4 7H20M9 7V4.5H15V7M6.5 7L7.5 19.5H16.5L17.5 7" />
            <path d="M10 11V16M14 11V16" />
          </>
        );

      case 'slam':
      case 'multi':
        return (
          <>
            <path d="M4 8L11 3L10 9L17 5L14 12L20 13L13 18L15 21L8 17L4 19L6 13L2 11L4 8Z" />
          </>
        );

      case 'close':
        return <path d="M6 6L18 18M18 6L6 18" />;

      case 'check':
        return <path d="M5 12.5L9.5 17L19 7" />;

      case 'seed':
      case 'map':
        return (
          <>
            <path d="M3.5 6.5L9 4L15 6.5L20.5 4V17.5L15 20L9 17.5L3.5 20V6.5Z" />
            <path d="M9 4V17.5M15 6.5V20" />
          </>
        );

      default:
        return (
          <>
            <rect x="5" y="5" width="14" height="14" rx="3" />
            <circle cx="12" cy="12" r="2.5" />
          </>
        );
    }
  };

  return (
    <svg
      width={clampedSize}
      height={clampedSize}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.4}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={`shrink-0 ${className}`}
    >
      {renderPaths()}
    </svg>
  );
};
