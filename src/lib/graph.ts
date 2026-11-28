import type { FlowEdge, FlowNode, NodeKind, Snapshot } from '../types/workflow';

export const NODE_WIDTH = 212;
export const NODE_HEIGHT = 126;
export const NODE_ANCHOR_OFFSET = 47;
export const PILL_OFFSET = 4;
export const START_WIDTH = 92;
export const START_HEIGHT = 34;
export const START_ANCHOR_OFFSET = 17;
export const CIRCLE_SIZE = 44;
export const CIRCLE_STEP = 28;

export function nodeSize(node: Pick<FlowNode, 'kind'>): { w: number; h: number } {
  if (node.kind === 'start') return { w: START_WIDTH, h: START_HEIGHT };
  return { w: NODE_WIDTH, h: NODE_HEIGHT };
}

export function anchorOffset(node: Pick<FlowNode, 'kind'>): number {
  return node.kind === 'start' ? START_ANCHOR_OFFSET : NODE_ANCHOR_OFFSET;
}

export function clusterWidth(node: Pick<FlowNode, 'apps'> & { kind?: NodeKind }): number {
  const count = Math.max(1, node.apps.length);
  return CIRCLE_SIZE + (count - 1) * CIRCLE_STEP;
}

export function outAnchor(node: FlowNode): { x: number; y: number } {
  if (node.kind === 'start') {
    return { x: node.x + START_WIDTH, y: node.y + START_ANCHOR_OFFSET };
  }
  const half = clusterWidth(node) / 2;
  return { x: node.x + NODE_WIDTH / 2 + half, y: node.y + NODE_ANCHOR_OFFSET };
}

export function inAnchor(node: FlowNode): { x: number; y: number } {
  if (node.kind === 'start') {
    return { x: node.x, y: node.y + START_ANCHOR_OFFSET };
  }
  const half = clusterWidth(node) / 2;
  return { x: node.x + NODE_WIDTH / 2 - half, y: node.y + NODE_ANCHOR_OFFSET };
}

export function makeNode(
  id: string,
  kind: NodeKind,
  label: string,
  x: number,
  y: number,
  apps: FlowNode['apps'],
): FlowNode {
  return { id, kind, label, x, y, apps };
}

export function nodeMap(snapshot: Snapshot): Record<string, FlowNode> {
  return snapshot.nodes.reduce<Record<string, FlowNode>>((acc, node) => {
    acc[node.id] = node;
    return acc;
  }, {});
}

export function outgoingEdges(snapshot: Snapshot, nodeId: string): FlowEdge[] {
  return snapshot.edges.filter((e) => e.source === nodeId);
}

export function incomingEdges(snapshot: Snapshot, nodeId: string): FlowEdge[] {
  return snapshot.edges.filter((e) => e.target === nodeId);
}

export function cloneSnapshot(snapshot: Snapshot): Snapshot {
  return {
    nodes: snapshot.nodes.map((n) => ({ ...n, apps: [...n.apps] })),
    edges: snapshot.edges.map((e) => ({ ...e })),
  };
}

/** Deep clone that assigns fresh node + edge ids, also returning the old→new node id map. */
export function remapSnapshotWithMap(
  snapshot: Snapshot,
  idFactory: (prefix: string) => string,
): { snapshot: Snapshot; map: Map<string, string> } {
  const map = new Map<string, string>();
  const nodes = snapshot.nodes.map((node) => {
    const nextId = idFactory('node');
    map.set(node.id, nextId);
    return { ...node, id: nextId, apps: [...node.apps] };
  });
  const edges = snapshot.edges
    .filter((edge) => map.has(edge.source) && map.has(edge.target))
    .map((edge) => ({
      ...edge,
      id: idFactory('edge'),
      source: map.get(edge.source) as string,
      target: map.get(edge.target) as string,
    }));
  return { snapshot: { nodes, edges }, map };
}

/** Deep clone that assigns fresh node + edge ids (used for duplication, import and templates). */
export function remapSnapshot(snapshot: Snapshot, idFactory: (prefix: string) => string): Snapshot {
  return remapSnapshotWithMap(snapshot, idFactory).snapshot;
}

export function snapshotsEqual(a: Snapshot, b: Snapshot): boolean {
  if (a.nodes.length !== b.nodes.length || a.edges.length !== b.edges.length) return false;
  const aMap = nodeMap(a);
  const bMap = nodeMap(b);
  for (const [id, node] of Object.entries(aMap)) {
    const other = bMap[id];
    if (!other) return false;
    if (node.kind !== other.kind || node.label !== other.label) return false;
    if (node.x !== other.x || node.y !== other.y) return false;
    if (node.apps.join(',') !== other.apps.join(',')) return false;
  }
  const key = (e: FlowEdge) => `${e.source}->${e.target}:${e.label ?? ''}`;
  const aEdges = a.edges.map(key).sort().join('|');
  const bEdges = b.edges.map(key).sort().join('|');
  return aEdges === bEdges;
}

export function snapshotBounds(snapshot: Snapshot): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
} {
  if (snapshot.nodes.length === 0) {
    return { minX: 0, minY: 0, maxX: 0, maxY: 0, width: 0, height: 0 };
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const node of snapshot.nodes) {
    const { w, h } = nodeSize(node);
    minX = Math.min(minX, node.x);
    minY = Math.min(minY, node.y);
    maxX = Math.max(maxX, node.x + w);
    maxY = Math.max(maxY, node.y + h);
  }
  return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY };
}

export function subsetSnapshot(snapshot: Snapshot, nodeIds: string[]): Snapshot {
  const ids = new Set(nodeIds);
  return cloneSnapshot({
    nodes: snapshot.nodes.filter((n) => ids.has(n.id)),
    edges: snapshot.edges.filter((e) => ids.has(e.source) && ids.has(e.target)),
  });
}

/** Pick a free position near a target using a spiral search. */
export function findFreePosition(
  snapshot: Snapshot,
  preferred: { x: number; y: number },
  size = { w: NODE_WIDTH, h: NODE_HEIGHT },
): { x: number; y: number } {
  const candidates: { x: number; y: number }[] = [preferred];
  const steps = [80, 120, 160, 200];
  for (const radius of steps) {
    for (let angle = 0; angle < 360; angle += 45) {
      const rad = (angle * Math.PI) / 180;
      candidates.push({
        x: preferred.x + Math.cos(rad) * radius,
        y: preferred.y + Math.sin(rad) * radius * 0.7,
      });
    }
  }
  for (const candidate of candidates) {
    if (candidate.x < -40 || candidate.y < -40) continue;
    const overlaps = snapshot.nodes.some((node) => {
      const s = nodeSize(node);
      return !(
        candidate.x + size.w + 20 < node.x ||
        candidate.x > node.x + s.w + 20 ||
        candidate.y + size.h + 20 < node.y ||
        candidate.y > node.y + s.h + 20
      );
    });
    if (!overlaps) return { x: Math.round(candidate.x), y: Math.round(candidate.y) };
  }
  return { x: Math.round(preferred.x), y: Math.round(preferred.y) };
}

/** Returns the SVG path plus the control points (used to place the delete affordance). */
export function edgeGeometry(
  source: FlowNode,
  target: FlowNode,
): { path: string; mid: { x: number; y: number } } {
  const a = outAnchor(source);
  const b = inAnchor(target);
  const dx = Math.max(70, Math.abs(b.x - a.x) * 0.55);
  const c1 = { x: a.x + dx, y: a.y };
  const c2 = { x: b.x - dx, y: b.y };
  const mid = {
    x: (a.x + 3 * c1.x + 3 * c2.x + b.x) / 8,
    y: (a.y + 3 * c1.y + 3 * c2.y + b.y) / 8,
  };
  return {
    path: `M ${a.x} ${a.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${b.x} ${b.y}`,
    mid,
  };
}

export function edgeMidpoint(source: FlowNode, target: FlowNode): { x: number; y: number } {
  return edgeGeometry(source, target).mid;
}

export function labelLineCount(label: string, maxChars = 30): number {
  const words = label.split(/\s+/);
  let lines = 1;
  let current = 0;
  for (const word of words) {
    const next = current === 0 ? word.length : current + 1 + word.length;
    if (next > maxChars) {
      lines += 1;
      current = word.length;
    } else {
      current = next;
    }
  }
  return Math.min(lines, 3);
}
