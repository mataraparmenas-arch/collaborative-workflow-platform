import { useMemo, useState } from 'react';
import { ArrowLeftRight, Check, Clock, GitBranch, RotateCcw, Save, Search, X } from 'lucide-react';
import clsx from 'clsx';
import type { Version, Workflow } from '../types/workflow';
import { useWorkflowStore } from '../store/workflowStore';
import {
  compareVersions,
  diffChips,
  draftDiffersFromLatest,
  latestVersion,
  summarizeDiff,
  versionDeltaMap,
} from '../lib/versioning';
import { formatDayLabel, formatTime } from '../lib/time';
import { diffVersions } from '../lib/versioning';
import { canEdit, roleFor } from '../lib/permissions';
import { Avatar } from './ui/Avatar';
import { DiffBadges } from './ui/Bits';
import { Modal } from './ui/Modal';

export function VersionPanel({ workflow, open, onClose }: { workflow: Workflow; open: boolean; onClose: () => void }) {
  const users = useWorkflowStore((s) => s.users);
  const currentUser = useWorkflowStore((s) => s.currentUser);
  const activeVersionId = useWorkflowStore((s) => s.activeVersionId);
  const viewVersion = useWorkflowStore((s) => s.viewVersion);
  const restoreVersion = useWorkflowStore((s) => s.restoreVersion);
  const saveVersion = useWorkflowStore((s) => s.saveVersion);
  const [query, setQuery] = useState('');
  const [compareMode, setCompareMode] = useState(false);
  const [compareFrom, setCompareFrom] = useState<string | null>(null);
  const [compareTo, setCompareTo] = useState<string | null>(null);
  const [saveOpen, setSaveOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [confirmRestore, setConfirmRestore] = useState<Version | null>(null);

  const role = roleFor(workflow, currentUser.id);
  const editable = canEdit(role);
  const latest = latestVersion(workflow);
  const deltas = versionDeltaMap(workflow);
  const sorted = useMemo(() => [...workflow.versions].sort((a, b) => b.number - a.number), [workflow.versions]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return sorted;
    return sorted.filter((v) => String(v.number).includes(q) || v.message.toLowerCase().includes(q));
  }, [sorted, query]);

  const compareResult = compareMode && compareFrom && compareTo ? compareVersions(workflow, compareFrom, compareTo) : null;
  const draftChanged = draftDiffersFromLatest(workflow);
  const draftDelta = latest ? diffVersions(latest.snapshot, workflow.draft) : null;

  if (!open) return null;

  return (
    <div className="pointer-events-none absolute inset-0 z-[60] flex items-end justify-center pb-4 sm:items-center">
      <div className="pointer-events-auto absolute inset-0 bg-[#17172B]/10" onMouseDown={onClose} />
      <div className="pointer-events-auto relative z-10 flex max-h-[78%] w-[min(760px,94%)] flex-col overflow-hidden rounded-3xl border border-line bg-white shadow-float animate-popIn">
        <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-app text-accent">
              <GitBranch size={15} />
            </span>
            <div>
              <h2 className="text-[13.5px] font-semibold text-ink">Version history</h2>
              <p className="text-[11px] text-ink-muted">
                {workflow.versions.length} saved {workflow.versions.length === 1 ? 'version' : 'versions'} · {draftChanged ? 'draft has unsaved changes' : 'draft matches current'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setCompareMode((v) => !v);
                if (!compareMode && latest) {
                  setCompareFrom(sorted[1]?.id ?? latest.id);
                  setCompareTo(latest.id);
                }
              }}
              className={clsx('ghost-btn h-8 px-2.5 text-[12px]', compareMode && 'border-accent/40 bg-accent-soft/50 text-accent')}
            >
              <ArrowLeftRight size={13} /> Compare
            </button>
            {editable && (
              <button
                type="button"
                className="primary-btn h-8 px-3 text-[12px]"
                onClick={() => {
                  setMessage('');
                  setSaveOpen(true);
                }}
              >
                <Save size={13} /> Save version
              </button>
            )}
            <button type="button" className="icon-btn h-8 w-8" onClick={onClose} aria-label="Close version history">
              <X size={15} />
            </button>
          </div>
        </div>

        {compareMode && (
          <div className="border-b border-line bg-panel/60 px-5 py-3">
            <div className="flex flex-wrap items-end gap-2">
              <div className="flex-1">
                <label className="label-caps">From</label>
                <select
                  value={compareFrom ?? ''}
                  onChange={(event) => setCompareFrom(event.target.value)}
                  className="field mt-1 h-8 py-0 text-[12px]"
                >
                  {sorted.map((v) => (
                    <option key={v.id} value={v.id}>
                      Version {v.number}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex-1">
                <label className="label-caps">To</label>
                <select
                  value={compareTo ?? ''}
                  onChange={(event) => setCompareTo(event.target.value)}
                  className="field mt-1 h-8 py-0 text-[12px]"
                >
                  {sorted.map((v) => (
                    <option key={v.id} value={v.id}>
                      Version {v.number}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center gap-2 pb-0.5">
                <button
                  type="button"
                  className="ghost-btn h-8 text-[12px]"
                  onClick={() => {
                    setCompareFrom(compareTo);
                    setCompareTo(compareFrom);
                  }}
                >
                  <ArrowLeftRight size={12} /> Swap
                </button>
              </div>
            </div>
            {compareResult && (
              <div className="mt-2.5 flex flex-wrap items-center gap-2 rounded-xl bg-white px-3 py-2 shadow-pill">
                <span className="text-[11.5px] font-semibold text-ink">{summarizeDiff(compareResult)}</span>
                <DiffBadges chips={diffChips(compareResult)} />
              </div>
            )}
          </div>
        )}

        <div className="border-b border-line px-5 py-2.5">
          <div className="relative">
            <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-faint" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search by version number or change note"
              className="field h-8 pl-7 text-[12px]"
            />
          </div>
        </div>

        <div className="thin-scroll flex-1 overflow-y-auto px-3 py-2">
          {draftChanged && editable && (
            <div className="mb-1 rounded-xl border border-dashed border-amber-200 bg-amber-50/70 px-3 py-2">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-[12px] font-semibold text-amber-800">Unsaved draft</p>
                  <p className="text-[11px] text-amber-700/80">
                    {draftDelta ? summarizeDiff(draftDelta) : 'Working changes'} · save it to keep history
                  </p>
                </div>
                <button
                  type="button"
                  className="rounded-lg bg-white px-2 py-1 text-[11px] font-semibold text-amber-800 shadow-pill"
                  onClick={() => {
                    setMessage('');
                    setSaveOpen(true);
                  }}
                >
                  Save
                </button>
              </div>
            </div>
          )}
          {filtered.length === 0 && (
            <p className="px-3 py-8 text-center text-[12px] text-ink-muted">No versions match “{query}”.</p>
          )}
          {filtered.map((version) => {
            const author = users.find((u) => u.id === version.authorId);
            const isCurrent = latest?.id === version.id;
            const isActive = activeVersionId === version.id;
            return (
              <div
                key={version.id}
                className={clsx(
                  'group relative mb-1 flex items-start gap-3 rounded-xl px-2.5 py-2.5 transition',
                  isActive ? 'bg-accent-soft/60' : 'hover:bg-panel',
                )}
              >
                <div className="relative flex flex-col items-center pt-1">
                  <span
                    className={clsx(
                      'h-2.5 w-2.5 rounded-full ring-4',
                      isCurrent ? 'bg-emerald-500 ring-emerald-100' : isActive ? 'bg-accent ring-accent/15' : 'bg-ink-faint/50 ring-panel',
                    )}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <button
                      type="button"
                      onClick={() => {
                        viewVersion(version.id);
                        onClose();
                      }}
                      className="text-[12.5px] font-semibold text-ink hover:text-accent"
                    >
                      Version {version.number}
                      {isCurrent && <span className="ml-1 text-[11px] font-semibold text-emerald-600">(Current)</span>}
                    </button>
                    <span className="text-[11px] text-ink-faint">·</span>
                    <span className="text-[11px] text-ink-muted">{formatDayLabel(version.createdAt)} {formatTime(version.createdAt)}</span>
                    <span className="text-[11px] text-ink-faint">·</span>
                    <span className="flex items-center gap-1 text-[11px] text-ink-muted">
                      {author && <Avatar user={author} size={14} />}
                      {author?.name ?? 'Unknown'}
                    </span>
                  </div>
                  <p className="mt-1 text-[11.5px] leading-[17px] text-ink-soft">{version.message}</p>
                  <div className="mt-1 flex items-center gap-2">
                    <DiffBadges chips={diffChips(deltas[version.id])} />
                    {compareMode && (
                      <button
                        type="button"
                        className="text-[10.5px] font-semibold text-accent hover:text-accent-deep"
                        onClick={() => {
                          setCompareFrom(version.id);
                          if (compareTo === version.id) setCompareTo(latest?.id ?? null);
                        }}
                      >
                        Compare
                      </button>
                    )}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1 opacity-0 transition group-hover:opacity-100">
                  <button
                    type="button"
                    className="icon-btn h-7 w-7"
                    title="View this version"
                    onClick={() => {
                      viewVersion(version.id);
                      onClose();
                    }}
                  >
                    <Clock size={13} />
                  </button>
                  {editable && !isCurrent && (
                    <button
                      type="button"
                      className="icon-btn h-7 w-7"
                      title="Restore this version"
                      onClick={() => setConfirmRestore(version)}
                    >
                      <RotateCcw size={13} />
                    </button>
                  )}
                </div>
                {isActive && (
                  <span className="absolute right-2 top-2 rounded-full bg-white px-1.5 py-[1px] text-[9.5px] font-semibold text-accent shadow-pill group-hover:hidden">
                    viewing
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <Modal
        open={saveOpen}
        onClose={() => setSaveOpen(false)}
        title="Save a new version"
        description={`Creates Version ${(latest?.number ?? 0) + 1} from the current draft.`}
        icon={<Save size={17} />}
        footer={
          <div className="flex items-center justify-between gap-3">
            <p className="text-[11px] text-ink-muted">Everyone with access will see it in history.</p>
            <div className="flex gap-2">
              <button type="button" className="ghost-btn" onClick={() => setSaveOpen(false)}>
                Cancel
              </button>
              <button
                type="button"
                className="primary-btn"
                onClick={() => {
                  const created = saveVersion(message || 'Updated flow');
                  if (created) {
                    setSaveOpen(false);
                    setMessage('');
                    onClose();
                  }
                }}
              >
                Save Version {(latest?.number ?? 0) + 1}
              </button>
            </div>
          </div>
        }
      >
        <label className="label-caps" htmlFor="version-message">
          What changed?
        </label>
        <textarea
          id="version-message"
          autoFocus
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          rows={3}
          placeholder="Updating flow to follow new guidelines."
          className="field mt-1.5 resize-none leading-5"
        />
        <div className="mt-2 flex flex-wrap gap-1.5">
          {['Updating flow to follow new guidelines.', 'Added billing branch', 'Fixed broken connections', 'Copy and label review'].map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              onClick={() => setMessage(suggestion)}
              className="rounded-full bg-panel px-2.5 py-1 text-[11px] font-medium text-ink-soft transition hover:bg-accent-soft hover:text-accent"
            >
              {suggestion}
            </button>
          ))}
        </div>
        {draftDelta && (
          <div className="mt-3 flex items-center gap-2 rounded-xl bg-panel px-3 py-2">
            <span className="text-[11px] font-semibold text-ink-muted">Diff vs Version {latest?.number}:</span>
            <DiffBadges chips={diffChips(draftDelta)} />
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(confirmRestore)}
        onClose={() => setConfirmRestore(null)}
        title={`Restore Version ${confirmRestore?.number}?`}
        description={`This replaces the draft and creates Version ${(latest?.number ?? 0) + 1}. Nothing is lost — every version stays in history.`}
        icon={<RotateCcw size={17} />}
        width="sm"
        footer={
          <div className="flex justify-end gap-2">
            <button type="button" className="ghost-btn" onClick={() => setConfirmRestore(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="primary-btn"
              onClick={() => {
                if (confirmRestore) restoreVersion(confirmRestore.id);
                setConfirmRestore(null);
                onClose();
              }}
            >
              <Check size={14} /> Restore version
            </button>
          </div>
        }
      >
        <p className="text-[12.5px] leading-5 text-ink-soft">{confirmRestore?.message}</p>
      </Modal>
    </div>
  );
}
