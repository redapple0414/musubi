import { useId, type CSSProperties } from 'react';
import type { Locale } from '@/lib/i18n';
import type { GiftType } from '@/lib/gift-types';
import { getGift } from '@/lib/gift-catalog';
import './gift-picker-visual.css';

/** Decorative culture art; the adjacent gift name supplies its accessible label. */
export function GiftPickerVisual({
  giftType,
  locale = 'en',
  className = '',
}: {
  giftType: GiftType;
  locale?: Locale;
  className?: string;
}) {
  const art = getGift(giftType, locale).art;
  const clipId = useId();
  const atlas = art.quadrant !== undefined;
  const size = art.imageSize || [1254, 1254];
  const quadrant = art.quadrant || 0;
  const viewport = art.viewport || [
    quadrant % 2 ? size[0] / 2 : 0,
    quadrant > 1 ? size[1] / 2 : 0,
    size[0] / 2,
    size[1] / 2,
  ];
  const style: CSSProperties = atlas
    ? {}
    : { backgroundImage: `url("${art.src}")`, backgroundPosition: 'center' };
  return (
    <span
      className={`gift-picker-visual gift-picker-visual-${giftType} ${atlas ? 'gift-picker-atlas' : 'gift-picker-single'} ${className}`}
      aria-hidden="true"
      style={style}
    >
      {atlas && (
        <svg
          className="gift-picker-atlas-viewport"
          viewBox={viewport.join(' ')}
          preserveAspectRatio="xMidYMid meet"
          focusable="false"
          aria-hidden="true"
        >
          <defs>
            <clipPath id={clipId}>
              <rect
                x={viewport[0]}
                y={viewport[1]}
                width={viewport[2]}
                height={viewport[3]}
              />
            </clipPath>
          </defs>
          <image
            href={art.src}
            x="0"
            y="0"
            width={size[0]}
            height={size[1]}
              clipPath={`url(#${clipId})`}
          />
        </svg>
      )}
    </span>
  );
}
export default GiftPickerVisual;
