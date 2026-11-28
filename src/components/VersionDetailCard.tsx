import { useMemo, useState } from 'react';
import { ArrowDownRight, Check, ChevronRight, GitBranch, RotateCcw, X } from 'lucide-react';
import clsx from 'clsx';
import type { Version, Workflow } from '../types/workflow';
import { useWorkflowStore } from '../store/workflowStore';
import { formatLongDate, formatRelative } from '../lib/time';
import { diffChips, diffVersions, latestVersion, previousVersionOf, summarizeDiff } from '../lib/versioning';
import { canEdit, roleFor } from '../lib/permissions';
import { DiffBadges } from './ui/Bits';
import { Avatar } from './ui/Avatar';
import { Modal } from './ui/Modal';

export function VersionDetailCard({ workflow, version }: { workflow: Workflow; version: Version }) {
  const users = useWorkflowStore((s) => s.users);
  const currentUser = useWorkflowStore((s) => s.currentUser);
  const viewVersion = useWorkflowStore((s) => s.viewVersion);
  const restoreVersion = useWorkflowStore((s) => s.restoreVersion);
  const setVersionsOpen = useWorkflowStore((s) => s.setVersionsOpen);
  const setCommentsOpen = useWorkflowStore((s) => s.setCommentsOpen);
  const workflowVersionsOpen = useWorkflowStore((s) => s.versionsOpen);

  const [dismissed, setDismissed] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const author = users.find((u) => u.id === version.authorId);
  const latest = latestVersion(workflow);
  const isCurrent = latest?.id === version.id;
  const previous = previousVersionOf(workflow, version.id);
  const delta = useMemo(
    () => diffVersions(previous?.snapshot ?? { nodes: [], edges: [] }, version.snapshot),
    [previous, version],
  );
  const role = roleFor(workflow, currentUser.id);
  const editable = canEdit(role);

  if (workflowVersionsOpen) return null;
  if (dismissed === `${version.id}:${isCurrent}`) return null;

  return (
    <>
      <div className="pointer-events-auto absolute right-4 top-4 z-[50] w-[330px] animate-popIn">
        <div className="overflow-hidden rounded-3xl border border-line bg-white shadow-float">
          <div className="flex items-start justify-between px-5 pt-5">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-app text-ink-soft">
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round">
                <path d="M12 3.2 20.2 7.6v8.8L12 20.8 3.8 16.4V7.6L12 3.2Z" />
                <path d="M12 12 20.2 7.6M12 12v8.8M12 12 3.8 7.6" opacity="0.45" />
              </svg>
            </span>
            <button
              type="button"
              onClick={() => setDismissed(`${version.id}:${isCurrent}`)}
              className="icon-btn h-7 w-7"
              aria-label="Dismiss version details"
            >
              <X size={14} />
            </button>
          </div>

          <div className="px-5 pb-4 pt-4">
            <h3 className="text-[19px] font-semibold tracking-[-0.02em] text-ink">
              Version {version.number}
              {isCurrent && <span className="text-ink-muted"> (Current)</span>}
            </h3>
            <p className="mt-1.5 text-[13.5px] leading-6 text-ink-muted">
              Submitted by {author?.name ?? 'Unknown'} on {formatLongDate(version.createdAt)}
            </p>
          </div>

          <div className="border-t border-line px-5 py-4">
            <p className="text-[13px] font-semibold text-ink">New in this version:</p>
            <p className="mt-1.5 text-[13px] leading-5 text-ink-muted">{version.message}</p>

            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <DiffBadges chips={diffChips(delta)} />
              {previous && (
                <span className="inline-flex items-center gap-1 rounded-full bg-panel px-1.5 py-[2px] text-[10px] font-semibold text-ink-faint">
                  <ArrowDownRight size={10} /> vs v{previous.number}
                </span>
              )}
            </div>

            {(delta.nodesAdded.length > 0 || delta.nodesRemoved.length > 0 || delta.nodesChanged.length > 0) && (
              <ul className="mt-3 space-y-1">
                {delta.nodesAdded.slice(0, 3).map((node) => (
                  <li key={node.id} className="flex items-center gap-1.5 text-[11px] text-ink-soft">
                    <span className="flex h-3.5 w-3.5 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                      <Check size={9} strokeWidth={3} />
                    </span>
                    <span className="truncate">{node.label}</span>
                    <span className="ml-auto shrink-0 text-[9.5px] font-semibold uppercase text-emerald-600">added</span>
                  </li>
                ))}
                {delta.nodesRemoved.slice(0, 2).map((node) => (
                  <li key={node.id} className="flex items-center gap-1.5 text-[11px] text-ink-muted line-through">
                    <span className="flex h-3.5 w-3.5 items-center justify-center rounded-full bg-rose-50 text-rose-500">
                      <X size={9} strokeWidth={3} />
                    </span>
                    <span className="truncate">{node.label}</span>
                  </li>
                ))}
                {delta.nodesChanged.slice(0, 2).map((node) => (
                  <li key={node.id} className="flex items-center gap-1.5 text-[11px] text-ink-soft">
                    <span className="flex h-3.5 w-3.5 items-center justify-center rounded-full bg-amber-50 text-amber-600">~</span>
                    <span className="truncate">{node.label}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex items-center gap-2 border-t border-line bg-panel/50 px-4 py-3">
            {!isCurrent ? (
              <>
                <button type="button" className="primary-btn h-8 flex-1 px-2 text-[12px]" onClick={() => viewVersion(null)}>
                  Back to current
                </button>
                {editable && (
                  <button type="button" className="ghost-btn h-8 px-2.5 text-[12px]" onClick={() => setConfirmOpen(true)}>
                    <RotateCcw size={12} /> Restore
                  </button>
                )}
              </>
            ) : (
              <button
                type="button"
                onClick={() => setVersionsOpen(true)}
                className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-xl text-[12px] font-semibold text-ink-soft transition hover:bg-white"
              >
                <GitBranch size={12} /> View version history
                <ChevronRight size={12} className="text-ink-faint" />
              </button>
            )}
            {!isCurrent && (
              <button
                type="button"
                className="icon-btn h-8 w-8"
                title="Comments"
                onClick={() => setCommentsOpen(true)}
              >
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M20 12a7 7 0 0 1-7 7H8l-4 3V12a7 7 0 0 1 7-7h2a7 7 0 0 1 7 7Z" />
                </svg>
              </button>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setVersionsOpen(true)}
          className="mt-2 flex w-full items-center justify-between rounded-2xl border border-line bg-white/95 px-3.5 py-2.5 text-left shadow-float backdrop-blur transition hover:border-accent/30"
        >
          <span className="flex items-center gap-2">
            <span className="flex items-center gap-0.5">
              {[...workflow.versions]
                .sort((a, b) => a.number - b.number)
                .slice(-4)
                .map((v) => (
                  <span
                    key={v.id}
                    className={clsx(
                      'h-1.5 w-1.5 rounded-full',
                      v.id === version.id ? 'bg-emerald-500' : 'bg-ink-faint/40',
                    )}
                  />
                ))}
            </span>
            <span className="text-[11.5px] font-semibold text-ink">vs Version {previous?.number ?? 'start'}</span>
            <span className="text-[11px] text-ink-muted">{summarizeDiff(delta)}</span>
          </span>
          <ChevronRight size={13} className="text-ink-faint" />
        </button>

        <div className="mt-2 flex items-center gap-2 rounded-full bg-white/80 px-3 py-1.5 shadow-pill backdrop-blur">
          {author && <Avatar user={author} size={16} />}
          <span className="text-[10.5px] font-medium text-ink-muted">
            {formatRelative(version.createdAt)} · saved by {author?.name.split(' ')[0] ?? 'Unknown'}
          </span>
        </div>
      </div>

      <Modal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title={`Restore Version ${version.number}?`}
        description={`Creates Version ${(latest?.number ?? 0) + 1} with this snapshot and makes it current.`}
        icon={<RotateCcw size={17} />}
        width="sm"
        footer={
          <div className="flex justify-end gap-2">
            <button type="button" className="ghost-btn" onClick={() => setConfirmOpen(false)}>
              Cancel
            </button>
            <button
              type="button"
              className="primary-btn"
              onClick={() => {
                restoreVersion(version.id);
                setConfirmOpen(false);
              }}
            >
              Restore version
            </button>
          </div>
        }
      >
        <p className="text-[12.5px] leading-5 text-ink-soft">{version.message}</p>
      </Modal>
    </>
  );
}
