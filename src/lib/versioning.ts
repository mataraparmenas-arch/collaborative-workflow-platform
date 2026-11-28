import type { DiffChip, DiffResult, FlowEdge, FlowNode, Snapshot, Version, Workflow } from '../types/workflow';
import { cloneSnapshot, snapshotsEqual } from './graph';
import { uid } from './id';

export const EMPTY_SNAPSHOT: Snapshot = { nodes: [], edges: [] };

export function emptySnapshot(): Snapshot {
  return { nodes: [], edges: [] };
}

export function latestVersion(workflow: Workflow): Version | undefined {
  return workflow.versions.length
    ? workflow.versions.reduce((best, v) => (v.number > best.number ? v : best))
    : undefined;
}

export function findVersion(workflow: Workflow, versionId: string | null | undefined): Version | undefined {
  if (!versionId) return undefined;
  return workflow.versions.find((v) => v.id === versionId);
}

export function nextVersionNumber(workflow: Workflow): number {
  const last = latestVersion(workflow);
  return (last?.number ?? 0) + 1;
}

export function versionLabel(version: Version | undefined, workflow: Workflow): string {
  if (!version) return 'Draft';
  const latest = latestVersion(workflow);
  return latest && latest.id === version.id ? `Version ${version.number} (Current)` : `Version ${version.number}`;
}

export function draftDiffersFromLatest(workflow: Workflow): boolean {
  const latest = latestVersion(workflow);
  if (!latest) return workflow.draft.nodes.length > 0;
  return !snapshotsEqual(latest.snapshot, workflow.draft);
}

/** Fills in missing structural data for imported / legacy snapshots. */
export function sanitizeSnapshot(input: unknown): Snapshot {
  const raw = (input ?? {}) as { nodes?: unknown; edges?: unknown };
  const nodes: FlowNode[] = Array.isArray(raw.nodes)
    ? raw.nodes
        .filter((n): n is Record<string, unknown> => typeof n === 'object' && n !== null)
        .map((n, index) => {
          const kind = typeof n.kind === 'string' ? (n.kind as FlowNode['kind']) : 'api';
          const apps = Array.isArray(n.apps) ? (n.apps.filter((a) => typeof a === 'string') as FlowNode['apps']) : [];
          return {
            id: typeof n.id === 'string' && n.id ? n.id : `node_import_${index}`,
            kind,
            label: typeof n.label === 'string' && n.label.trim() ? n.label : 'Untitled step',
            x: Number.isFinite(n.x) ? Number(n.x) : 120 + index * 60,
            y: Number.isFinite(n.y) ? Number(n.y) : 160 + index * 40,
            apps,
          };
        })
    : [];
  const nodeIds = new Set(nodes.map((n) => n.id));
  const edges: FlowEdge[] = Array.isArray(raw.edges)
    ? raw.edges
        .filter((e): e is Record<string, unknown> => typeof e === 'object' && e !== null)
        .filter((e) => typeof e.source === 'string' && typeof e.target === 'string')
        .filter((e) => nodeIds.has(e.source as string) && nodeIds.has(e.target as string) && e.source !== e.target)
        .map((e, index) => ({
          id: typeof e.id === 'string' && e.id ? e.id : `edge_import_${index}`,
          source: e.source as string,
          target: e.target as string,
          label: typeof e.label === 'string' && e.label ? e.label : undefined,
        }))
    : [];
  return { nodes, edges };
}

export function createVersion(
  workflow: Workflow,
  input: { message: string; authorId: string; snapshot?: Snapshot; now?: number },
): Workflow {
  const now = input.now ?? Date.now();
  const version: Version = {
    id: uid('ver'),
    number: nextVersionNumber(workflow),
    authorId: input.authorId,
    createdAt: new Date(now).toISOString(),
    message: input.message.trim() || 'Updated flow',
    snapshot: cloneSnapshot(input.snapshot ?? workflow.draft),
  };
  return {
    ...workflow,
    versions: [...workflow.versions, version],
    updatedAt: new Date(now).toISOString(),
    lastEditedBy: input.authorId,
  };
}

export function restoreVersion(
  workflow: Workflow,
  versionId: string,
  authorId: string,
  now: number = Date.now(),
): Workflow | null {
  const target = findVersion(workflow, versionId);
  if (!target) return null;
  const restored = createVersion(workflow, {
    message: `Restored Version ${target.number}`,
    authorId,
    snapshot: target.snapshot,
    now,
  });
  return { ...restored, draft: cloneSnapshot(target.snapshot) };
}

function keyEdge(edge: FlowEdge): string {
  return `${edge.source}->${edge.target}::${edge.label ?? ''}`;
}

export function diffVersions(before: Snapshot, after: Snapshot): DiffResult {
  const beforeNodes = new Map(before.nodes.map((n) => [n.id, n]));
  const afterNodes = new Map(after.nodes.map((n) => [n.id, n]));
  const nodesAdded: FlowNode[] = [];
  const nodesRemoved: FlowNode[] = [];
  const nodesChanged: FlowNode[] = [];

  for (const node of after.nodes) {
    const previous = beforeNodes.get(node.id);
    if (!previous) {
      nodesAdded.push(node);
    } else if (
      previous.label !== node.label ||
      previous.kind !== node.kind ||
      previous.apps.join(',') !== node.apps.join(',')
    ) {
      nodesChanged.push(node);
    }
  }
  for (const node of before.nodes) {
    if (!afterNodes.has(node.id)) nodesRemoved.push(node);
  }

  const beforeEdgeKeys = new Set(before.edges.map(keyEdge));
  const afterEdgeKeys = new Set(after.edges.map(keyEdge));
  const edgesAdded = after.edges.filter((edge) => !beforeEdgeKeys.has(keyEdge(edge)));
  const edgesRemoved = before.edges.filter((edge) => !afterEdgeKeys.has(keyEdge(edge)));

  return { nodesAdded, nodesRemoved, nodesChanged, edgesAdded, edgesRemoved };
}

export function diffIsEmpty(diff: DiffResult): boolean {
  return (
    diff.nodesAdded.length === 0 &&
    diff.nodesRemoved.length === 0 &&
    diff.nodesChanged.length === 0 &&
    diff.edgesAdded.length === 0 &&
    diff.edgesRemoved.length === 0
  );
}

function plural(count: number, singular: string, pluralForm?: string): string {
  return count === 1 ? singular : (pluralForm ?? `${singular}s`);
}

export function summarizeDiff(diff: DiffResult): string {
  const parts: string[] = [];
  if (diff.nodesAdded.length) parts.push(`+${diff.nodesAdded.length} ${plural(diff.nodesAdded.length, 'node')}`);
  if (diff.nodesRemoved.length) parts.push(`−${diff.nodesRemoved.length} ${plural(diff.nodesRemoved.length, 'node')}`);
  if (diff.nodesChanged.length) parts.push(`~${diff.nodesChanged.length} ${plural(diff.nodesChanged.length, 'node')}`);
  if (diff.edgesAdded.length) parts.push(`+${diff.edgesAdded.length} ${plural(diff.edgesAdded.length, 'edge')}`);
  if (diff.edgesRemoved.length) parts.push(`−${diff.edgesRemoved.length} ${plural(diff.edgesRemoved.length, 'edge')}`);
  if (parts.length === 0) return 'No changes';
  return parts.join(', ');
}

export function diffChips(diff: DiffResult): DiffChip[] {
  const chips: DiffChip[] = [];
  if (diff.nodesAdded.length) {
    chips.push({ label: `+${diff.nodesAdded.length} ${plural(diff.nodesAdded.length, 'node')}`, tone: 'add' });
  }
  if (diff.nodesRemoved.length) {
    chips.push({ label: `−${diff.nodesRemoved.length} ${plural(diff.nodesRemoved.length, 'node')}`, tone: 'remove' });
  }
  if (diff.nodesChanged.length) {
    chips.push({ label: `~${diff.nodesChanged.length} changed`, tone: 'neutral' });
  }
  if (diff.edgesAdded.length) {
    chips.push({ label: `+${diff.edgesAdded.length} ${plural(diff.edgesAdded.length, 'edge')}`, tone: 'add' });
  }
  if (diff.edgesRemoved.length) {
    chips.push({ label: `−${diff.edgesRemoved.length} ${plural(diff.edgesRemoved.length, 'edge')}`, tone: 'remove' });
  }
  if (chips.length === 0) chips.push({ label: 'No changes', tone: 'neutral' });
  return chips;
}

/** For every version, the diff against its predecessor (first version diffs against empty). */
export function versionDeltaMap(workflow: Workflow): Record<string, DiffResult> {
  const map: Record<string, DiffResult> = {};
  const sorted = [...workflow.versions].sort((a, b) => a.number - b.number);
  let previous = EMPTY_SNAPSHOT;
  for (const version of sorted) {
    map[version.id] = diffVersions(previous, version.snapshot);
    previous = version.snapshot;
  }
  return map;
}

export function previousVersionOf(workflow: Workflow, versionId: string): Version | undefined {
  const sorted = [...workflow.versions].sort((a, b) => a.number - b.number);
  const index = sorted.findIndex((v) => v.id === versionId);
  if (index <= 0) return undefined;
  return sorted[index - 1];
}

export function compareVersions(
  workflow: Workflow,
  fromId: string,
  toId: string,
): DiffResult | null {
  const from = findVersion(workflow, fromId);
  const to = findVersion(workflow, toId);
  if (!from || !to) return null;
  return diffVersions(from.snapshot, to.snapshot);
}

export function searchVersions(workflow: Workflow, query: string): Version[] {
  const q = query.trim().toLowerCase();
  const sorted = [...workflow.versions].sort((a, b) => b.number - a.number);
  if (!q) return sorted;
  return sorted.filter(
    (v) => String(v.number).includes(q) || v.message.toLowerCase().includes(q),
  );
}
