import { useMemo, useState } from 'react';
import { ArrowRight, Check, ChevronDown, Clock, GitBranch, Save, Search } from 'lucide-react';
import clsx from 'clsx';
import type { Workflow } from '../types/workflow';
import { useWorkflowStore } from '../store/workflowStore';
import { diffChips, latestVersion, versionDeltaMap } from '../lib/versioning';
import { formatRelative } from '../lib/time';
import { DiffBadges } from './ui/Bits';
import { Menu } from './ui/Menu';
import { SaveVersionModal } from './SaveVersionModal';

export function VersionSwitcher({ workflow }: { workflow: Workflow }) {
  const users = useWorkflowStore((s) => s.users);
  const activeVersionId = useWorkflowStore((s) => s.activeVersionId);
  const viewVersion = useWorkflowStore((s) => s.viewVersion);
  const currentUser = useWorkflowStore((s) => s.currentUser);
  const role = workflow.ownerId === currentUser.id ? 'owner' : workflow.collaborators.find((c) => c.userId === currentUser.id)?.role;
  const canSave = role === 'owner' || role === 'editor';
  const [search, setSearch] = useState('');
  const [saveOpen, setSaveOpen] = useState(false);

  const latest = latestVersion(workflow);
  const active = workflow.versions.find((v) => v.id === activeVersionId) ?? latest;
  const isCurrent = Boolean(latest && active && active.id === latest.id);
  const deltas = versionDeltaMap(workflow);
  const sorted = useMemo(() => [...workflow.versions].sort((a, b) => b.number - a.number), [workflow.versions]);
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return sorted;
    return sorted.filter((v) => String(v.number).includes(q) || v.message.toLowerCase().includes(q));
  }, [sorted, search]);

  return (
    <>
      <div className="flex items-center gap-2">
        <Menu
          width={330}
          trigger={({ toggle, open }) => (
            <button
              type="button"
              onClick={toggle}
              className={clsx(
                'flex h-9 min-w-[190px] items-center justify-between gap-2 rounded-xl border px-3 text-[12.5px] font-semibold shadow-pill transition',
                isCurrent ? 'border-line bg-white text-ink hover:border-ink-faint/40' : 'border-amber-200 bg-amber-50 text-amber-700',
                open && 'ring-2 ring-accent/20',
              )}
              aria-label="Switch version"
            >
              <span className="flex items-center gap-1.5">
                <GitBranch size={13} className={isCurrent ? 'text-ink-muted' : 'text-amber-500'} />
                Version {active?.number ?? 1}
                {isCurrent ? <span className="text-ink-muted">(Current)</span> : <span className="text-[10.5px] font-medium">(read-only)</span>}
              </span>
              <ChevronDown size={13} className="text-ink-faint" />
            </button>
          )}
        >
          {({ close }) => (
            <div>
              <div className="px-1.5 pb-2 pt-1">
                <div className="relative">
                  <Search size={12.5} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-faint" />
                  <input
                    autoFocus
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search versions"
                    className="field h-8 pl-7 text-[12px]"
                  />
                </div>
              </div>
              <div className="thin-scroll max-h-[320px] overflow-y-auto">
                {filtered.map((version) => {
                  const author = users.find((u) => u.id === version.authorId);
                  const current = latest?.id === version.id;
                  const selected = active?.id === version.id;
                  return (
                    <button
                      key={version.id}
                      type="button"
                      onClick={() => {
                        viewVersion(version.id);
                        close();
                      }}
                      className={clsx(
                        'flex w-full items-start gap-2 rounded-xl px-2 py-2 text-left transition',
                        selected ? 'bg-accent-soft/60' : 'hover:bg-panel',
                      )}
                    >
                      <span className={clsx('mt-1 h-2 w-2 shrink-0 rounded-full', current ? 'bg-emerald-500' : 'bg-ink-faint/60')} />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5">
                          <span className="text-[12px] font-semibold text-ink">Version {version.number}</span>
                          {current && <span className="text-[10px] font-semibold text-emerald-600">(Current)</span>}
                          {selected && <Check size={11} className="text-accent" />}
                        </span>
                        <span className="mt-0.5 block truncate text-[11px] text-ink-muted">{version.message}</span>
                        <span className="mt-1 flex items-center gap-1.5">
                          <span className="text-[10px] text-ink-faint">
                            {author?.name.split(' ')[0] ?? 'Unknown'} · {formatRelative(version.createdAt)}
                          </span>
                          <DiffBadges chips={diffChips(deltas[version.id])} />
                        </span>
                      </span>
                    </button>
                  );
                })}
                {filtered.length === 0 && <p className="px-3 py-4 text-center text-[11.5px] text-ink-muted">No versions found.</p>}
              </div>
              {canSave && (
                <div className="mt-1 border-t border-line pt-1">
                  <button
                    type="button"
                    className="menu-item"
                    onClick={() => {
                      close();
                      setSaveOpen(true);
                    }}
                  >
                    <Save size={14} className="text-ink-faint" /> Save current draft as version
                  </button>
                </div>
              )}
            </div>
          )}
        </Menu>

        <button
          type="button"
          onClick={() => viewVersion(null)}
          disabled={isCurrent}
          className={clsx(
            'group inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[12.5px] font-medium transition',
            isCurrent ? 'cursor-default text-ink-faint' : 'text-ink-soft hover:text-accent',
          )}
        >
          {!isCurrent && <Clock size={12.5} className="text-ink-faint group-hover:text-accent" />}
          Go to current version
          <ArrowRight size={12.5} className={clsx('transition', !isCurrent && 'group-hover:translate-x-0.5')} />
        </button>
      </div>

      <SaveVersionModal open={saveOpen} onClose={() => setSaveOpen(false)} workflow={workflow} />
    </>
  );
}
