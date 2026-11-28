import { useMemo } from 'react';
import type { Snapshot } from '../types/workflow';
import { snapshotBounds } from '../lib/graph';
import { snapshotToSvg } from '../lib/renderSvg';

/** Lightweight, non-interactive SVG preview of a snapshot used on dashboard cards. */
export function WorkflowPreview({ snapshot, className }: { snapshot: Snapshot; className?: string }) {
  const dataUrl = useMemo(() => {
    if (snapshot.nodes.length === 0) return '';
    const svg = snapshotToSvg(snapshot, { padding: 26, mode: 'inline' });
    const bounds = snapshotBounds(snapshot);
    const svgWidth = Math.max(560, bounds.width + 52);
    const svgHeight = Math.max(320, bounds.height + 52);
    const encoded = `data:image/svg+xml;utf8,${encodeURIComponent(
      svg.replace('width="100%" height="100%"', `width="${svgWidth}" height="${svgHeight}"`),
    )}`;
    return encoded;
  }, [snapshot]);

  if (!dataUrl) {
    return (
      <div className={className}>
        <div className="flex h-full items-center justify-center text-[11px] font-medium text-ink-faint">Empty canvas</div>
      </div>
    );
  }

  return (
    <div className={className}>
      <img src={dataUrl} alt="" className="h-full w-full object-contain" draggable={false} />
    </div>
  );
}
