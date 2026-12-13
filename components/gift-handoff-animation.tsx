'use client';
/* oxlint-disable react/react-compiler -- The body portal is mounted after hydration and a cleaned-up timer removes it. */
import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import '@/app/gift-handoff-animation.css';

/** A short, decorative celebration: it never blocks the link or gift beneath it. */
export default function GiftHandoffAnimation({
  onComplete,
  onOpen,
  mode = 'receive',
}: {
  onComplete?: () => void;
  onOpen?: () => void;
  mode?: 'receive' | 'give';
}) {
  const paintId = useId();
  const [visible, setVisible] = useState(false);
  const completed = useRef(onComplete),
    opened = useRef(onOpen);
  useEffect(() => {
    completed.current = onComplete;
    opened.current = onOpen;
  }, [onComplete, onOpen]);
  useEffect(() => {
    setVisible(true);
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const openTimer =
      mode === 'receive'
        ? setTimeout(() => opened.current?.(), reduced ? 0 : 1100)
        : undefined;
    const timer = setTimeout(
      () => {
        setVisible(false);
        completed.current?.();
      },
      reduced ? 120 : mode === 'give' ? 1800 : 1900,
    );
    return () => {
      clearTimeout(timer);
      if (openTimer !== undefined) clearTimeout(openTimer);
    };
  }, [mode]);
  if (!visible || typeof document === 'undefined') return null;
  return createPortal(
    <div
      className={'gift-handoff-animation gift-handoff-' + mode}
      aria-hidden="true"
    >
      <div className="gift-handoff-scene">
        <span className="gift-handoff-glow" />
        <span className="gift-handoff-halo" />
        <svg className="gift-handoff-ribbon" viewBox="0 0 480 360" fill="none">
          <defs>
            <linearGradient
              id={paintId + '-warm-cord'}
              x1="130"
              y1="260"
              x2="246"
              y2="122"
              gradientUnits="userSpaceOnUse"
            >
              <stop stopColor="#A86351" />
              <stop offset=".5" stopColor="#D8997B" />
              <stop offset="1" stopColor="#B5715E" />
            </linearGradient>
            <linearGradient
              id={paintId + '-gold-cord'}
              x1="350"
              y1="260"
              x2="235"
              y2="125"
              gradientUnits="userSpaceOnUse"
            >
              <stop stopColor="#B18A54" />
              <stop offset=".5" stopColor="#E7C58D" />
              <stop offset="1" stopColor="#C39760" />
            </linearGradient>
          </defs>
          <g className="gift-handoff-strings">
            <g className="gift-handoff-string gift-handoff-string-left">
              <path
                className="gift-handoff-cord gift-handoff-cord-body"
                pathLength="1"
                d="M128 268C155 274 172 249 189 225C204 204 222 193 240 180C220 176 185 166 173 141C159 111 180 100 203 119C223 135 237 159 240 180"
                stroke={'url(#' + paintId + '-warm-cord)'}
              />
              <path
                className="gift-handoff-cord gift-handoff-cord-highlight"
                pathLength="1"
                d="M128 266C155 272 172 247 189 223C204 202 222 191 240 178C220 174 185 164 173 139C159 109 180 98 203 117C223 133 237 157 240 178"
              />
            </g>
            <g className="gift-handoff-string gift-handoff-string-right">
              <path
                className="gift-handoff-cord gift-handoff-cord-body"
                pathLength="1"
                d="M352 268C325 274 308 249 291 225C276 204 258 193 240 180C260 176 295 166 307 141C321 111 300 100 277 119C257 135 243 159 240 180"
                stroke={'url(#' + paintId + '-gold-cord)'}
              />
              <path
                className="gift-handoff-cord gift-handoff-cord-highlight"
                pathLength="1"
                d="M352 266C325 272 308 247 291 223C276 202 258 191 240 178C260 174 295 164 307 139C321 109 300 98 277 117C257 133 243 157 240 178"
              />
            </g>
            <g className="gift-handoff-knot">
              <path
                d="M229 176C235 170 246 171 251 179L248 189C240 193 231 188 229 182Z"
                fill="#BD8062"
              />
              <path
                d="M233 175C237 180 243 183 248 184"
                stroke="#F1D2A4"
                strokeWidth="3"
                strokeLinecap="round"
              />
              <path
                d="M231 184C237 184 245 178 248 176"
                stroke="#A76653"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </g>
          </g>
          <g
            className="gift-handoff-glint"
            stroke="#D7AD70"
            strokeLinecap="round"
          >
            <path d="M325 108V124M317 116H333" strokeWidth="2.5" />
            <path d="M155 195V205M150 200H160" strokeWidth="2" />
            <circle cx="288" cy="91" r="2.5" fill="#E6C89C" stroke="none" />
          </g>
        </svg>
      </div>
    </div>,
    document.body,
  );
}
