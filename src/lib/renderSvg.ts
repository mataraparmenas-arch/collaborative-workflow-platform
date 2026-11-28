import type { Snapshot } from '../types/workflow';
import { APP_META, GLYPH_PATHS, LABEL_HIGHLIGHTS, NODE_KINDS } from './catalog';
import { anchorOffset, CIRCLE_SIZE, CIRCLE_STEP, edgeGeometry, nodeSize, PILL_OFFSET, snapshotBounds } from './graph';

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function wrapLabel(label: string, maxChars = 30): string[] {
  const words = label.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (next.length > maxChars && current) {
      lines.push(current);
      current = word;
    } else {
      current = next;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, 2).map((line, index, arr) =>
    index === arr.length - 1 && label.length > maxChars * 2 ? `${line.slice(0, maxChars - 1)}…` : line,
  );
}

function glyphSvg(glyph: string, cx: number, cy: number, color: string, scale = 1): string {
  const source = GLYPH_PATHS[glyph as keyof typeof GLYPH_PATHS] ?? GLYPH_PATHS.bolt;
  const size = 22 * scale;
  const offset = size / 2;
  const paths = source.paths
    .map((d) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${2 * scale}" stroke-linecap="round" stroke-linejoin="round"/>`)
    .join('');
  return `<g transform="translate(${cx - offset} ${cy - offset}) scale(${size / 24})">${paths}</g>`;
}

/**
 * Renders a workflow snapshot to a standalone SVG string. Used for PNG export and PDF covers
 * because it is deterministic and does not depend on the DOM/foreignObject support.
 */
export function snapshotToSvg(
  snapshot: Snapshot,
  options?: { padding?: number; mode?: 'file' | 'inline' },
): string {
  const padding = options?.padding ?? 72;
  const inline = options?.mode === 'inline';
  const bounds = snapshotBounds(snapshot);
  const width = Math.max(560, Math.ceil((bounds.width || 480) + padding * 2));
  const height = Math.max(320, Math.ceil((bounds.height || 280) + padding * 2));
  const offsetX = padding - (bounds.minX || 0);
  const offsetY = padding - (bounds.minY || 0);

  const edges = snapshot.edges
    .map((edge) => {
      const source = snapshot.nodes.find((n) => n.id === edge.source);
      const target = snapshot.nodes.find((n) => n.id === edge.target);
      if (!source || !target) return '';
      const geometry = edgeGeometry(source, target);
      const labelHtml = edge.label
        ? `<g>${(() => {
            const w = Math.max(46, edge.label.length * 6.4 + 16);
            return `<rect x="${geometry.mid.x - w / 2}" y="${geometry.mid.y - 20}" width="${w}" height="17" rx="8.5" fill="#FFFFFF" stroke="#E7E7EF"/>`;
          })()}<text x="${geometry.mid.x}" y="${geometry.mid.y - 8}" text-anchor="middle" font-family="Inter, system-ui, sans-serif" font-size="9.5" font-weight="600" fill="#8D8D9C">${escapeXml(edge.label)}</text></g>`
        : '';
      return `<path d="${geometry.path}" fill="none" stroke="#C9C9D4" stroke-width="1.6" stroke-linecap="round"/>${labelHtml}`;
    })
    .join('');

  const nodes = snapshot.nodes
    .map((node) => {
      if (node.kind === 'start') {
        return `<g transform="translate(${node.x + offsetX} ${node.y + offsetY})">
          <rect x="0" y="0" width="${nodeSize(node).w}" height="${nodeSize(node).h}" rx="${nodeSize(node).h / 2}" fill="#FFFFFF" stroke="#E7E7EF"/>
          <text x="${nodeSize(node).w / 2}" y="${nodeSize(node).h / 2 + 3.6}" text-anchor="middle" font-family="Inter, system-ui, sans-serif" font-size="11.5" font-weight="600" fill="#5B5B6B">${escapeXml(node.label)}</text>
        </g>`;
      }
      const kind = NODE_KINDS[node.kind];
      const centerX = nodeSize(node).w / 2;
      const clusterSvg =
        node.apps.length === 0
          ? `<circle cx="${centerX}" cy="0" r="${CIRCLE_SIZE / 2}" fill="${APP_META.api.bg}"/>
             <circle cx="${centerX}" cy="0" r="${CIRCLE_SIZE / 2 - 5}" fill="#FFFFFF"/>
             <text x="${centerX}" y="4" text-anchor="middle" font-family="Inter, system-ui, sans-serif" font-size="14" font-weight="700" fill="${APP_META.api.bg}">+</text>`
          : node.apps
              .map((app, index) => {
                const meta = APP_META[app];
                const cx = centerX + (index - (node.apps.length - 1) / 2) * CIRCLE_STEP;
                return `<circle cx="${cx}" cy="0" r="${CIRCLE_SIZE / 2}" fill="${meta.bg}" stroke="#FFFFFF" stroke-width="2.6"/>${glyphSvg(meta.glyph, cx, 0, '#FFFFFF')}`;
              })
              .join('');
      const pillWidth = Math.max(34, (kind.pill ? kind.pill.text.length + 1 : 2) * 7);
      const pillTop = anchorOffset(node) - PILL_OFFSET - 22 - 18 - 8;
      const pill = kind.pill
        ? `<g>
             <rect x="${(nodeSize(node).w - pillWidth) / 2}" y="${pillTop}" width="${pillWidth}" height="18" rx="9" fill="${kind.pill.bg}"/>
             <text x="${nodeSize(node).w / 2}" y="${pillTop + 12.6}" text-anchor="middle" font-family="Inter, system-ui, sans-serif" font-size="10" font-weight="600" fill="${kind.pill.fg}">${escapeXml(kind.pill.text)}</text>
           </g>`
        : '';
      const lines = wrapLabel(node.label);
      const labelTop = anchorOffset(node) + 22 + 14;
      const labelSvg = lines
        .map((line, index) => {
          const plain = escapeXml(line);
          return `<text x="${nodeSize(node).w / 2}" y="${labelTop + index * 15}" text-anchor="middle" font-family="Inter, system-ui, sans-serif" font-size="10.8" font-weight="500" fill="#6B6B7A">${plain}</text>`;
        })
        .join('');
      return `<g transform="translate(${node.x + offsetX} ${node.y + offsetY})">
        ${pill}
        <g transform="translate(0 ${anchorOffset(node)})">${clusterSvg}</g>
        ${labelSvg}
      </g>`;
    })
    .join('');

  const sizing = inline
    ? 'width="100%" height="100%" preserveAspectRatio="xMidYMid meet"'
    : `width="${width}" height="${height}"`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" ${sizing}>
  <rect width="100%" height="100%" fill="#F6F6F8"/>
  <g>${edges}</g>
  <g>${nodes}</g>
</svg>`;
}

export async function svgToPngDataUrl(svg: string, scale = 2): Promise<string> {
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Unable to render workflow image'));
      img.src = url;
    });
    const match = /viewBox="0 0 (\d+(?:\.\d+)?) (\d+(?:\.\d+)?)"/.exec(svg);
    const width = match ? Number(match[1]) : image.width;
    const height = match ? Number(match[2]) : image.height;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas is not supported in this browser');
    ctx.fillStyle = '#F6F6F8';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function highlightedLabel(label: string): string {
  // Replaces app names with tspans when used inside the exporter (kept for parity with React nodes).
  let result = escapeXml(label);
  for (const highlight of LABEL_HIGHLIGHTS) {
    const meta = APP_META[highlight.key];
    result = result.split(escapeXml(highlight.name)).join(`<tspan fill="${meta.bg}">${escapeXml(highlight.name)}</tspan>`);
  }
  return result;
}
