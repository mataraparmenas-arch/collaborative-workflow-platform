import { useMemo, useRef } from 'react';
import type { Snapshot } from '../types/workflow';
import { nodeSize, snapshotBounds } from '../lib/graph';
import { APP_META } from '../lib/catalog';

interface Props {
  snapshot: Snapshot;
  viewport: { x: number; y: number; zoom: number };
  containerRef: React.RefObject<HTMLDivElement>;
  onJump: (x: number, y: number) => void;
}

const WIDTH = 168;
const HEIGHT = 104;

export function MiniMap({ snapshot, viewport, containerRef, onJump }: Props) {
  const ref = useRef<HTMLDivElement>(null);

  const bounds = useMemo(() => {
    const b = snapshotBounds(snapshot);
    if (snapshot.nodes.length === 0) return { ...b, width: 800, height: 500, minX: 0, minY: 0 };
    return b;
  }, [snapshot]);

  const el = containerRef.current;
  const viewW = el?.clientWidth ?? 900;
  const viewH = el?.clientHeight ?? 600;
  const worldViewW = viewW / viewport.zoom;
  const worldViewH = viewH / viewport.zoom;
  const worldViewX = -viewport.x / viewport.zoom;
  const worldViewY = -viewport.y / viewport.zoom;

  const totalW = Math.max(bounds.width, worldViewW);
  const totalH = Math.max(bounds.height, worldViewH);
  const scale = Math.min(WIDTH / (totalW + 60), HEIGHT / (totalH + 60));
  const offsetX = (WIDTH - totalW * scale) / 2 - bounds.minX * scale;
  const offsetY = (HEIGHT - totalH * scale) / 2 - bounds.minY * scale;

  const handleClick = (event: React.MouseEvent) => {
    const rect = ref.current?.getBoundingClientRect();
    if (!rect) return;
    const localX = (event.clientX - rect.left - offsetX) / scale;
    const localY = (event.clientY - rect.top - offsetY) / scale;
    onJump(viewW / 2 - localX * viewport.zoom, viewH / 2 - localY * viewport.zoom);
  };

  return (
    <div
      ref={ref}
      onClick={handleClick}
      className="relative cursor-crosshair overflow-hidden rounded-xl border border-line bg-white/85 shadow-float backdrop-blur"
      style={{ width: WIDTH, height: HEIGHT }}
      title="Click to navigate"
    >
      <svg width={WIDTH} height={HEIGHT} className="absolute inset-0">
        {snapshot.edges.map((edge) => {
          const source = snapshot.nodes.find((n) => n.id === edge.source);
          const target = snapshot.nodes.find((n) => n.id === edge.target);
          if (!source || !target) return null;
          const { w, h } = nodeSize(source);
          return (
            <line
              key={edge.id}
              x1={source.x * scale + offsetX + w * scale}
              y1={source.y * scale + offsetY + h * 0.35 * scale}
              x2={target.x * scale + offsetX}
              y2={target.y * scale + offsetY + h * 0.35 * scale}
              stroke="#D6D6E0"
              strokeWidth={0.8}
            />
          );
        })}
        {snapshot.nodes.map((node) => {
          const size = nodeSize(node);
          const color = node.apps.length ? APP_META[node.apps[0]].bg : '#C4C4D2';
          return (
            <rect
              key={node.id}
              x={node.x * scale + offsetX}
              y={node.y * scale + offsetY}
              width={Math.max(3, size.w * scale)}
              height={Math.max(2.5, size.h * scale)}
              rx={2}
              fill={node.kind === 'start' ? '#C4C4D2' : color}
              opacity={node.kind === 'start' ? 0.9 : 0.55}
            />
          );
        })}
        <rect
          x={worldViewX * scale + offsetX}
          y={worldViewY * scale + offsetY}
          width={worldViewW * scale}
          height={worldViewH * scale}
          fill="rgba(79,70,229,0.06)"
          stroke="#4F46E5"
          strokeWidth={1}
          rx={3}
        />
      </svg>
    </div>
  );
}
