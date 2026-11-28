import { useState } from 'react';
import { ChevronUp, GitBranch, Plus } from 'lucide-react';
import clsx from 'clsx';
import type { Workflow } from '../types/workflow';
import { useWorkflowStore } from '../store/workflowStore';
import { diffChips, latestVersion, versionDeltaMap } from '../lib/versioning';
import { formatRelative } from '../lib/time';
import { DiffBadges } from './ui/Bits';
import { VersionPanel } from './VersionPanel';

export function VersionStack({ workflow, editable }: { workflow: Workflow; editable: boolean }) {
  const activeVersionId = useWorkflowStore((s) => s.activeVersionId);
  const viewVersion = useWorkflowStore((s) => s.viewVersion);
  const versionsOpen = useWorkflowStore((s) => s.versionsOpen);
  const setVersionsOpen = useWorkflowStore((s) => s.setVersionsOpen);

  const latest = latestVersion(workflow);
  const sorted = [...workflow.versions].sort((a, b) => a.number - b.number);
  const deltas = versionDeltaMap(workflow);
  const viewingHistory = Boolean(activeVersionId && latest && activeVersionId !== latest.id);
  const [hovered, setHovered] = useState<string | null>(null);
  const hoveredVersion = sorted.find((v) => v.id === hovered);

  return (
    <>
      <div className="flex items-end gap-2">
        <div className="flex items-center gap-3 rounded-2xl bg-white/95 px-3 py-2 shadow-float backdrop-blur">
          <button
            type="button"
            onClick={() => setVersionsOpen(!versionsOpen)}
            className="flex items-center gap-2 rounded-xl px-1.5 py-1 transition hover:bg-panel"
            title="Open version history"
          >
            <GitBranch size={14} className="text-ink-muted" />
            <span className="text-[13px] font-semibold text-ink">
              {workflow.versions.length} {workflow.versions.length === 1 ? 'version' : 'versions'}
            </span>
            <ChevronUp size={13} className={clsx('text-ink-faint transition', versionsOpen && 'rotate-180')} />
          </button>
          <span className="h-5 w-px bg-line" />
          <div className="flex items-center gap-2.5 px-0.5">
            {sorted.map((version) => {
              const isActive = version.id === activeVersionId;
              const isCurrent = latest?.id === version.id;
              return (
                <button
                  key={version.id}
                  type="button"
                  onMouseEnter={() => setHovered(version.id)}
                  onMouseLeave={() => setHovered((h) => (h === version.id ? null : h))}
                  onClick={() => viewVersion(version.id)}
                  className="group relative flex h-6 w-6 items-center justify-center"
                  aria-label={`Go to Version ${version.number}${isCurrent ? ' (current)' : ''}`}
                >
                  <span
                    className={clsx(
                      'block rounded-full transition-all duration-200',
                      isActive
                        ? 'h-[15px] w-[15px] border-[3.5px] border-white bg-emerald-500 shadow-[0_0_0_2px_rgba(34,197,94,0.35)]'
                        : 'h-[9px] w-[9px] bg-ink-faint/60 group-hover:bg-ink-muted',
                    )}
                  />
                  {isCurrent && !isActive && <span className="absolute h-[13px] w-[13px] rounded-full border border-emerald-400/60" />}
                </button>
              );
            })}
            {editable && (
              <button
                type="button"
                onClick={() => setVersionsOpen(true)}
                className="flex h-[22px] w-[22px] items-center justify-center rounded-full border border-dashed border-ink-faint/60 text-ink-faint transition hover:border-accent/60 hover:text-accent"
                title="Save a new version"
              >
                <Plus size={12} />
              </button>
            )}
          </div>
        </div>

        {viewingHistory && hoveredVersion && (
          <div className="mb-1 w-[300px] rounded-2xl border border-line bg-white/95 p-3 shadow-float backdrop-blur animate-popIn">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-semibold text-ink">Version {hoveredVersion.number}</span>
              <span className="text-[10.5px] text-ink-faint">{formatRelative(hoveredVersion.createdAt)}</span>
            </div>
            <p className="mt-1 line-clamp-2 text-[11px] leading-4 text-ink-muted">{hoveredVersion.message}</p>
            <DiffBadges chips={diffChips(deltas[hoveredVersion.id])} className="mt-1.5" />
          </div>
        )}
      </div>

      <VersionPanel workflow={workflow} open={versionsOpen} onClose={() => setVersionsOpen(false)} />
    </>
  );
}
