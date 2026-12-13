'use client';
/* oxlint-disable react/react-compiler -- Loads bundled geographic data and handles map gestures. */
/* oxlint-disable jsx-a11y/no-noninteractive-element-interactions, jsx-a11y/no-noninteractive-tabindex -- The keyboard-operable map surface contains separately labelled marker buttons. */
import {
  useState,
  useEffect,
  useMemo,
  useRef,
  useId,
  useCallback,
} from 'react';
import { Plus, Minus, RotateCcw, Globe } from 'lucide-react';
import { PrivatePortrait } from './keepsake-ui';
import type { Encounter } from '@/lib/keepsakes';
import type { Locale } from '@/lib/i18n';
import { collectionMessages } from '@/lib/collection-i18n';
import { constrainMapCamera, mapCopyForPoint } from '@/lib/map-camera';
import {
  countryIndex,
  normalizeCountry,
  countryName,
  type WorldMapData,
  type MapPoint,
} from '@/lib/map-countries';

type Point = { x: number; y: number };
type Camera = Point & { zoom: number };
const initialCamera: Camera = { x: 0, y: 0, zoom: 1 };
const limit = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value));

export function EncounterMap({
  records,
  locale,
  revision,
  onEdit,
  compact = false,
}: {
  records: Encounter[];
  locale: Locale;
  revision: number;
  onEdit: (record: Encounter) => void;
  compact?: boolean;
}) {
  const t = collectionMessages[locale];
  const [data, setData] = useState<WorldMapData | null>(null);
  const [failed, setFailed] = useState(false);
  const [camera, setCamera] = useState<Camera>(initialCamera);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [dragging, setDragging] = useState(false);
  const viewport = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, Point>());
  const dragOrigin = useRef<Point | null>(null);
  const suppressClickUntil = useRef(0);
  const centered = useRef(false);
  const gridId = useId();
  const worldWidth = Math.max(size.width, size.height * (1000 / 510));
  const worldHeight = worldWidth * 0.51;
  const geometry = useRef({
    width: 0,
    height: 0,
    worldWidth: 0,
    worldHeight: 0,
  });
  geometry.current = { ...size, worldWidth, worldHeight };

  const constrain = useCallback((next: Camera): Camera => {
    return constrainMapCamera(next, geometry.current);
  }, []);
  const zoomAt = useCallback(
    function zoomAt(factor: number, point: Point = { x: 0, y: 0 }) {
      setCamera((current) => {
        const zoom = limit(current.zoom * factor, 1, 5);
        const ratio = zoom / current.zoom;
        return constrain({
          zoom,
          x: point.x - (point.x - current.x) * ratio,
          y: point.y - (point.y - current.y) * ratio,
        });
      });
    },
    [constrain],
  );
  useEffect(() => {
    let alive = true;
    void fetch('/world-map.json')
      .then((r) => {
        if (!r.ok) throw new Error();
        return r.json();
      })
      .then((d) => {
        if (alive) setData(d as WorldMapData);
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, []);
  useEffect(() => {
    if (!viewport.current) return;
    const observer = new ResizeObserver(([entry]) => {
      setSize({
        width: entry.contentRect.width,
        height: entry.contentRect.height,
      });
    });
    observer.observe(viewport.current);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const element = viewport.current;
    if (!element) return;
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = element.getBoundingClientRect();
      zoomAt(Math.exp(limit(-event.deltaY * 0.002, -0.22, 0.22)), {
        x: event.clientX - rect.left - rect.width / 2,
        y: event.clientY - rect.top - rect.height / 2,
      });
    };
    element.addEventListener('wheel', wheel, { passive: false });
    return () => element.removeEventListener('wheel', wheel);
  }, [zoomAt]);
  useEffect(() => {
    // Keep a bounded equivalent longitude and the vertical bounds after resizing.
    setCamera((current) => constrain(current));
  }, [size, constrain]);
  const groups = useMemo(() => {
    const index = countryIndex(data?.points || []);
    const grouped = new Map<
      string,
      { point?: MapPoint; records: Encounter[] }
    >();
    for (const r of records) {
      const p = index.get(normalizeCountry(r.country));
      const code = p?.code || '?';
      const group = grouped.get(code) || { point: p, records: [] };
      group.records.push(r);
      grouped.set(code, group);
    }
    return [...grouped].sort(
      (a, b) => b[1].records.length - a[1].records.length,
    );
  }, [data, records]);
  const reset = useCallback(() => {
    const located = groups.filter(([, group]) => group.point);
    const x = located.length
      ? located.reduce((sum, [, group]) => sum + group.point!.xy[0], 0) /
        located.length
      : 500;
    const y = located.length
      ? located.reduce((sum, [, group]) => sum + group.point!.xy[1], 0) /
        located.length
      : 255;
    setCamera(
      constrain({
        zoom: 1,
        x: (0.5 - x / 1000) * worldWidth,
        y: (0.5 - y / 510) * worldHeight,
      }),
    );
  }, [constrain, groups, worldWidth, worldHeight]);
  useEffect(() => {
    if (
      !centered.current &&
      size.width &&
      data &&
      groups.some(([, group]) => group.point)
    ) {
      centered.current = true;
      reset();
    }
  }, [data, groups, size, reset]);
  const unlocated = data
    ? groups.find(([code]) => code === '?')?.[1].records || []
    : [];
  const marker = (record: Encounter, country?: string) => (
    <button
      key={record.id}
      type="button"
      className="atlas-person"
      aria-label={[record.name, country, t.encounters]
        .filter(Boolean)
        .join(' · ')}
      title={record.name}
      onClick={() => onEdit(record)}
    >
      <PrivatePortrait
        key={record.id + ':' + revision}
        record={record}
        nameFallback
      />
    </button>
  );
  return (
    <section
      className={'encounter-atlas' + (compact ? ' compact-atlas' : '')}
      aria-label={t.mapTitle}
    >
      {!compact && (
        <div className="atlas-heading">
          <h2>{t.mapTitle}</h2>
          <span className="atlas-count">
            <strong>{groups.filter(([c]) => c !== '?').length}</strong>
            {t.countries}
          </span>
        </div>
      )}
      <div className="atlas-controls">
        <div>
          <button
            type="button"
            className="icon-button"
            aria-label={t.zoomIn}
            disabled={camera.zoom >= 5}
            onClick={() => zoomAt(1.4)}
          >
            <Plus size={20} />
          </button>
          <button
            type="button"
            className="icon-button"
            aria-label={t.zoomOut}
            disabled={camera.zoom <= 1}
            onClick={() => zoomAt(1 / 1.4)}
          >
            <Minus size={20} />
          </button>
          <button
            type="button"
            className="icon-button"
            aria-label={t.reset}
            onClick={reset}
          >
            <RotateCcw size={18} />
          </button>
        </div>
      </div>
      <div
        ref={viewport}
        className={'atlas-scroll' + (dragging ? ' is-dragging' : '')}
        aria-label={t.mapTitle}
        role="application"
        tabIndex={0}
        onClickCapture={(event) => {
          if (performance.now() < suppressClickUntil.current) {
            event.preventDefault();
            event.stopPropagation();
          }
        }}
        onDoubleClick={(event) => {
          if ((event.target as HTMLElement).closest('button')) return;
          const rect = event.currentTarget.getBoundingClientRect();
          zoomAt(1.7, {
            x: event.clientX - rect.left - rect.width / 2,
            y: event.clientY - rect.top - rect.height / 2,
          });
        }}
        onKeyDown={(event) => {
          if (event.target !== event.currentTarget) return;
          const deltas: Record<string, Point> = {
            ArrowLeft: { x: 70, y: 0 },
            ArrowRight: { x: -70, y: 0 },
            ArrowUp: { x: 0, y: 70 },
            ArrowDown: { x: 0, y: -70 },
          };
          if (deltas[event.key]) {
            event.preventDefault();
            setCamera((current) =>
              constrain({
                ...current,
                x: current.x + deltas[event.key].x,
                y: current.y + deltas[event.key].y,
              }),
            );
          } else if (event.key === '+' || event.key === '=') {
            event.preventDefault();
            zoomAt(1.4);
          } else if (event.key === '-') {
            event.preventDefault();
            zoomAt(1 / 1.4);
          } else if (event.key === 'Home') {
            event.preventDefault();
            reset();
          }
        }}
        onPointerDown={(event) => {
          if (event.pointerType === 'mouse' && event.button !== 0) return;
          pointers.current.set(event.pointerId, {
            x: event.clientX,
            y: event.clientY,
          });
          if (pointers.current.size === 1)
            dragOrigin.current = { x: event.clientX, y: event.clientY };
          if (!(event.target as HTMLElement).closest('button'))
            event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          if (!pointers.current.has(event.pointerId)) return;
          const previous = [...pointers.current.values()];
          const old = pointers.current.get(event.pointerId)!;
          pointers.current.set(event.pointerId, {
            x: event.clientX,
            y: event.clientY,
          });
          const current = [...pointers.current.values()];
          if (current.length >= 2) {
            const before = Math.hypot(
              previous[0].x - previous[1].x,
              previous[0].y - previous[1].y,
            );
            const after = Math.hypot(
              current[0].x - current[1].x,
              current[0].y - current[1].y,
            );
            if (before < 1) return;
            const rect = event.currentTarget.getBoundingClientRect();
            const oldMid = {
              x:
                (previous[0].x + previous[1].x) / 2 -
                rect.left -
                rect.width / 2,
              y:
                (previous[0].y + previous[1].y) / 2 -
                rect.top -
                rect.height / 2,
            };
            const newMid = {
              x: (current[0].x + current[1].x) / 2 - rect.left - rect.width / 2,
              y: (current[0].y + current[1].y) / 2 - rect.top - rect.height / 2,
            };
            setCamera((value) => {
              const zoom = limit((value.zoom * after) / before, 1, 5);
              const ratio = zoom / value.zoom;
              return constrain({
                zoom,
                x: newMid.x - (oldMid.x - value.x) * ratio,
                y: newMid.y - (oldMid.y - value.y) * ratio,
              });
            });
          } else {
            const origin = dragOrigin.current;
            if (
              origin &&
              Math.hypot(event.clientX - origin.x, event.clientY - origin.y) < 5
            )
              return;
            setCamera((value) =>
              constrain({
                ...value,
                x: value.x + event.clientX - old.x,
                y: value.y + event.clientY - old.y,
              }),
            );
          }
          suppressClickUntil.current = performance.now() + 400;
          setDragging(true);
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerUp={(event) => {
          pointers.current.delete(event.pointerId);
          dragOrigin.current = [...pointers.current.values()][0] || null;
          if (!pointers.current.size) setDragging(false);
        }}
        onPointerCancel={(event) => {
          pointers.current.delete(event.pointerId);
          dragOrigin.current = [...pointers.current.values()][0] || null;
          if (!pointers.current.size) setDragging(false);
        }}
      >
        {[-1, 0, 1]
          .filter((copy) => data || copy === 0)
          .map((copy) => (
            <div
              key={copy}
              data-map-copy={copy}
              className="atlas-canvas"
              style={{
                width: worldWidth * camera.zoom,
                height: worldHeight * camera.zoom,
                left:
                  (size.width - worldWidth * camera.zoom) / 2 +
                  camera.x +
                  copy * worldWidth * camera.zoom,
                top: (size.height - worldHeight * camera.zoom) / 2 + camera.y,
              }}
            >
              {data ? (
                <svg viewBox="0 0 1000 510" aria-hidden="true">
                  <defs>
                    <pattern
                      id={`${gridId}-${copy}`}
                      width="50"
                      height="50"
                      patternUnits="userSpaceOnUse"
                    >
                      <path
                        d="M 50 0 L 0 0 0 50"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="0.5"
                      />
                    </pattern>
                  </defs>
                  <rect
                    width="1000"
                    height="510"
                    fill={`url(#${gridId}-${copy})`}
                    className="atlas-grid"
                  />
                  {data.shapes.map((p, i) => (
                    <path
                      key={p.id + ':' + i}
                      d={p.d}
                      className={
                        groups.some(([, g]) => g.point?.numeric === p.id)
                          ? 'map-land map-visited'
                          : 'map-land'
                      }
                    />
                  ))}
                </svg>
              ) : (
                <div className="map-wait">
                  <Globe size={36} />
                  {failed ? t.noMatches : '…'}
                </div>
              )}
              {groups.map(
                ([code, g]) =>
                  g.point &&
                  mapCopyForPoint(
                    g.point.xy[0] / 1000,
                    camera.x,
                    worldWidth * camera.zoom,
                  ) === copy && (
                    <fieldset
                      key={code}
                      className={
                        'atlas-marker-group' +
                        (g.records.length > 9 ? ' many-people' : '')
                      }
                      style={{
                        left: `${g.point.xy[0] / 10}%`,
                        top: `${g.point.xy[1] / 5.1}%`,
                      }}
                      aria-label={countryName(g.point, locale)}
                    >
                      {g.records.map((record) =>
                        marker(record, countryName(g.point!, locale)),
                      )}
                    </fieldset>
                  ),
              )}
            </div>
          ))}
      </div>
      {unlocated.length > 0 && (
        <div className="atlas-unlocated">
          <p>{t.unknown}</p>
          <div>{unlocated.map((record) => marker(record))}</div>
        </div>
      )}
    </section>
  );
}
