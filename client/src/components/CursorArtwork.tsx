import { useEffect, useState } from 'react';
import type { CursorFrame, CursorStyle } from '@the-cursor-dance/shared';

function AnimatedFrames({
  frames,
  sizePx,
}: {
  frames: CursorFrame[];
  sizePx: number;
}) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    setIndex(0);
  }, [frames]);

  useEffect(() => {
    if (frames.length <= 1) return;
    const delay = Math.max(16, frames[index]?.delayMs ?? 80);
    const timer = setTimeout(() => {
      setIndex((i) => (i + 1) % frames.length);
    }, delay);
    return () => clearTimeout(timer);
  }, [frames, index]);

  const current = frames[index] ?? frames[0];
  if (!current) return null;

  return (
    <img
      src={current.url}
      alt=""
      draggable={false}
      width={sizePx}
      height={sizePx}
      style={{
        width: sizePx,
        height: sizePx,
        objectFit: 'contain',
        display: 'block',
        userSelect: 'none',
        filter: 'drop-shadow(0 2px 6px rgba(0, 0, 0, 0.45))',
      }}
    />
  );
}

export function PresetCursorSvg({
  presetId,
  color,
  sizePx = 30,
}: {
  presetId: string;
  color: string;
  sizePx?: number;
}) {
  switch (presetId) {
    case 'firefly':
      return (
        <svg
          width={sizePx * 1.45}
          height={sizePx * 1.45}
          viewBox="0 0 44 44"
          fill="none"
          style={{
            overflow: 'visible',
            filter: `drop-shadow(0 0 10px ${color})`,
          }}
        >
          <circle cx="22" cy="22" r="18" fill={color} fillOpacity="0.16" />
          <circle cx="22" cy="22" r="11" fill={color} fillOpacity="0.32" />
          <g style={{ transformOrigin: '22px 20px', animation: 'wing-flutter 0.9s ease-in-out infinite' }}>
            <ellipse
              cx="15.5"
              cy="19"
              rx="6.2"
              ry="3"
              transform="rotate(-24 15.5 19)"
              fill="#f7f2e6"
              fillOpacity="0.58"
            />
            <ellipse
              cx="28.5"
              cy="19"
              rx="6.2"
              ry="3"
              transform="rotate(24 28.5 19)"
              fill="#f7f2e6"
              fillOpacity="0.58"
            />
          </g>
          <ellipse cx="22" cy="17.5" rx="2.1" ry="2.8" fill="#23221a" />
          <circle cx="22" cy="23.2" r="4.5" fill={color} />
          <circle cx="22" cy="22.8" r="2.2" fill="#fff9e3" />
        </svg>
      );

    case 'moth':
      return (
        <svg
          width={sizePx * 1.35}
          height={sizePx * 1.35}
          viewBox="0 0 40 40"
          fill="none"
          style={{ filter: `drop-shadow(0 0 8px ${color}99)` }}
        >
          <g style={{ transformOrigin: '20px 20px', animation: 'wing-flutter 1.6s ease-in-out infinite' }}>
            <path
              d="M20 18 C13 10, 5 11, 6 19 C7 24, 14 25, 20 22 Z"
              fill={color}
              fillOpacity="0.88"
            />
            <path
              d="M20 18 C27 10, 35 11, 34 19 C33 24, 26 25, 20 22 Z"
              fill={color}
              fillOpacity="0.88"
            />
            <path
              d="M19 22 C14 25, 11 31, 15 33 C17 31, 18 26, 20 24 Z"
              fill={color}
              fillOpacity="0.72"
            />
            <path
              d="M21 22 C26 25, 29 31, 25 33 C23 31, 22 26, 20 24 Z"
              fill={color}
              fillOpacity="0.72"
            />
          </g>
          <ellipse cx="20" cy="20.5" rx="1.6" ry="4.5" fill="#f7f2e6" />
          <circle cx="13" cy="17.5" r="1.4" fill="#fff7dc" fillOpacity="0.8" />
          <circle cx="27" cy="17.5" r="1.4" fill="#fff7dc" fillOpacity="0.8" />
        </svg>
      );

    case 'lantern':
      return (
        <svg
          width={sizePx * 1.25}
          height={sizePx * 1.25}
          viewBox="0 0 36 36"
          fill="none"
          style={{ filter: `drop-shadow(0 0 11px ${color})` }}
        >
          <circle cx="18" cy="19" r="13" fill={color} fillOpacity="0.2" />
          <path d="M14 10 C14 6.5, 22 6.5, 22 10" stroke="#d5cbb6" strokeWidth="1.5" />
          <rect x="12" y="10" width="12" height="2.6" rx="1" fill="#2d2922" />
          <rect x="11.5" y="12.5" width="13" height="14" rx="5" fill={color} fillOpacity="0.88" />
          <ellipse cx="18" cy="19.5" rx="3.4" ry="4.6" fill="#fff7da" />
          <rect x="12.5" y="26" width="11" height="2.6" rx="1" fill="#2d2922" />
        </svg>
      );

    case 'crescent':
      return (
        <svg
          width={sizePx * 1.1}
          height={sizePx * 1.1}
          viewBox="0 0 32 32"
          fill="none"
          style={{ filter: `drop-shadow(0 0 9px ${color}aa)` }}
        >
          <path
            d="M21 5.5a11.5 11.5 0 1 0 5.5 19.6A9.5 9.5 0 1 1 21 5.5z"
            fill={color}
          />
          <circle cx="22.5" cy="10.5" r="1.4" fill="#fff9e3" />
        </svg>
      );

    case 'leaf':
      return (
        <svg
          width={sizePx * 1.1}
          height={sizePx * 1.1}
          viewBox="0 0 32 32"
          fill="none"
          style={{ filter: `drop-shadow(0 2px 7px rgba(0,0,0,0.4))` }}
        >
          <path
            d="M7 6 C18 6, 26 14, 24 25 C13 26, 6 18, 7 6 Z"
            fill={color}
          />
          <path d="M8 7 L22 23" stroke="#18271f" strokeOpacity="0.55" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );

    case 'heart':
      return (
        <svg
          width={sizePx * 1.1}
          height={sizePx * 1.1}
          viewBox="0 0 32 32"
          fill="none"
          style={{ filter: `drop-shadow(0 0 9px ${color}aa)` }}
        >
          <path
            d="M16 27s-9.2-5.7-11.6-11A6.6 6.6 0 0 1 16 9.3 6.6 6.6 0 0 1 27.6 16C25.2 21.3 16 27 16 27z"
            fill={color}
          />
        </svg>
      );

    case 'sparkle':
      return (
        <svg
          width={sizePx * 1.15}
          height={sizePx * 1.15}
          viewBox="0 0 32 32"
          fill="none"
          style={{ filter: `drop-shadow(0 0 10px ${color})` }}
        >
          <path
            d="M16 2 L19.2 12.8 L30 16 L19.2 19.2 L16 30 L12.8 19.2 L2 16 L12.8 12.8 Z"
            fill={color}
          />
          <circle cx="16" cy="16" r="2.6" fill="#fffaf0" />
        </svg>
      );

    case 'orb':
      return (
        <svg
          width={sizePx * 1.1}
          height={sizePx * 1.1}
          viewBox="0 0 32 32"
          fill="none"
          style={{ filter: `drop-shadow(0 0 12px ${color})` }}
        >
          <circle cx="16" cy="16" r="12" fill={color} fillOpacity="0.22" />
          <circle cx="16" cy="16" r="7" fill={color} />
          <circle cx="13.8" cy="13.8" r="2.2" fill="#fff" fillOpacity="0.72" />
        </svg>
      );

    case 'paw':
      return (
        <svg
          width={sizePx * 1.1}
          height={sizePx * 1.1}
          viewBox="0 0 32 32"
          fill="none"
          style={{ filter: `drop-shadow(0 2px 6px rgba(0,0,0,0.42))` }}
        >
          <ellipse cx="16" cy="20.5" rx="6.2" ry="5" fill={color} />
          <circle cx="9.2" cy="13.5" r="2.7" fill={color} />
          <circle cx="13.7" cy="9.5" r="2.6" fill={color} />
          <circle cx="18.8" cy="9.5" r="2.6" fill={color} />
          <circle cx="23" cy="13.5" r="2.7" fill={color} />
        </svg>
      );

    case 'arrow':
    default:
      return (
        <svg
          width={sizePx}
          height={sizePx}
          viewBox="0 0 28 28"
          fill="none"
          style={{ filter: `drop-shadow(0 2px 6px rgba(0,0,0,0.5))` }}
        >
          <path
            d="M4.5 3.5 L22.5 14 L13.8 16.2 L10.6 24.5 Z"
            fill={color}
            stroke="#131915"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
        </svg>
      );
  }
}

export function CursorGraphic({
  cursor,
  baseSize = 30,
}: {
  cursor: CursorStyle;
  baseSize?: number;
}) {
  const sizePx = Math.round(baseSize * (cursor.size || 1));

  if (cursor.frames && cursor.frames.length > 0) {
    return <AnimatedFrames frames={cursor.frames} sizePx={sizePx} />;
  }

  if (cursor.customImageUrl) {
    return (
      <img
        src={cursor.customImageUrl}
        alt=""
        draggable={false}
        style={{
          width: sizePx,
          height: sizePx,
          objectFit: 'contain',
          display: 'block',
          userSelect: 'none',
          filter: 'drop-shadow(0 2px 6px rgba(0,0,0,0.45))',
        }}
      />
    );
  }

  return (
    <PresetCursorSvg
      presetId={cursor.presetId}
      color={cursor.color}
      sizePx={sizePx}
    />
  );
}
