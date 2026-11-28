import { useCallback, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  FileJson,
  FolderOpen,
  Grid2x2,
  LayoutGrid,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Star,
  Upload,
  Users,
  X,
} from 'lucide-react';
import clsx from 'clsx';
import type { DashboardFilter, DashboardSort, Workflow } from '../types/workflow';
import { useWorkflowStore } from '../store/workflowStore';
import { WORKFLOW_TEMPLATES } from '../data/templates';
import { roleFor } from '../lib/permissions';
import { formatRelative } from '../lib/time';
import { parseWorkflowFile, readFileAsText, workflowFilename } from '../lib/exportImport';
import { WorkflowCard } from './WorkflowCard';
import { AvatarStack } from './ui/Avatar';
import { EmptyState } from './ui/Bits';
import { Modal } from './ui/Modal';
import { Menu } from './ui/Menu';
import { ExportModal } from './ExportModal';
import { WorkflowPreview } from './WorkflowPreview';

const FILTERS: { id: DashboardFilter; label: string; icon?: typeof LayoutGrid }[] = [
  { id: 'all', label: 'All workflows' },
  { id: 'mine', label: 'My workflows' },
  { id: 'shared', label: 'Shared with me' },
  { id: 'starred', label: 'Starred', icon: Star },
];

const SORTS: { id: DashboardSort; label: string }[] = [
  { id: 'recent', label: 'Last edited' },
  { id: 'title', label: 'Title' },
  { id: 'versions', label: 'Most versions' },
];

export function Dashboard() {
  const workflows = useWorkflowStore((s) => s.workflows);
  const users = useWorkflowStore((s) => s.users);
  const currentUser = useWorkflowStore((s) => s.currentUser);
  const openWorkflow = useWorkflowStore((s) => s.openWorkflow);
  const createWorkflow = useWorkflowStore((s) => s.createWorkflow);
  const importWorkflow = useWorkflowStore((s) => s.importWorkflow);
  const renameWorkflow = useWorkflowStore((s) => s.renameWorkflow);
  const pushToast = useWorkflowStore((s) => s.pushToast);

  const [filter, setFilter] = useState<DashboardFilter>('all');
  const [sort, setSort] = useState<DashboardSort>('recent');
  const [query, setQuery] = useState('');
  const [newOpen, setNewOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [renameTarget, setRenameTarget] = useState<Workflow | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [exportTarget, setExportTarget] = useState<Workflow | null>(null);
  const [importing, setImporting] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [previewTemplate, setPreviewTemplate] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const handleImportFile = useCallback(
    async (file: File) => {
      setImporting(true);
      try {
        const text = await readFileAsText(file);
        const parsed = parseWorkflowFile(text);
        if (!parsed.ok) {
          pushToast({ title: 'Import failed', description: parsed.error, tone: 'error', icon: 'alert' });
          return;
        }
        importWorkflow(parsed.data);
      } catch {
        pushToast({ title: 'Import failed', description: 'Unable to read that file.', tone: 'error' });
      } finally {
        setImporting(false);
      }
    },
    [importWorkflow, pushToast],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = workflows.filter((workflow) => {
      const role = roleFor(workflow, currentUser.id);
      if (!role) return false;
      if (filter === 'mine') return role === 'owner';
      if (filter === 'shared') return role !== 'owner';
      if (filter === 'starred') return workflow.starredBy.includes(currentUser.id);
      return true;
    });
    if (q) {
      list = list.filter((workflow) => {
        const owner = users.find((u) => u.id === workflow.ownerId)?.name ?? '';
        return (
          workflow.title.toLowerCase().includes(q) ||
          (workflow.description ?? '').toLowerCase().includes(q) ||
          owner.toLowerCase().includes(q)
        );
      });
    }
    return [...list].sort((a, b) => {
      if (sort === 'title') return a.title.localeCompare(b.title);
      if (sort === 'versions') return b.versions.length - a.versions.length;
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });
  }, [workflows, users, currentUser.id, filter, query, sort]);

  const counts = useMemo(() => {
    const mine = workflows.filter((w) => roleFor(w, currentUser.id) === 'owner').length;
    const shared = workflows.filter((w) => {
      const role = roleFor(w, currentUser.id);
      return role !== null && role !== 'owner';
    }).length;
    const starred = workflows.filter((w) => w.starredBy.includes(currentUser.id)).length;
    return { all: workflows.length, mine, shared, starred };
  }, [workflows, currentUser.id]);

  const recent = useMemo(
    () =>
      [...workflows]
        .filter((w) => roleFor(w, currentUser.id))
        .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
        .slice(0, 3),
    [workflows, currentUser.id],
  );

  const activeTemplate = WORKFLOW_TEMPLATES.find((t) => t.id === previewTemplate) ?? null;

  return (
    <div
      className="relative min-h-full"
      onDragOver={(event) => {
        if (event.dataTransfer.types.includes('Files')) {
          event.preventDefault();
          setDragging(true);
        }
      }}
      onDragLeave={(event) => {
        if (event.currentTarget === event.target) setDragging(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        const file = event.dataTransfer.files?.[0];
        if (file) void handleImportFile(file);
      }}
    >
      {dragging && (
        <div className="pointer-events-none fixed inset-0 z-[80] flex items-center justify-center bg-app/70 backdrop-blur-sm animate-fadeIn">
          <div className="flex flex-col items-center gap-3 rounded-3xl border-2 border-dashed border-accent/50 bg-white/95 px-16 py-14 shadow-float">
            <FileJson size={36} className="text-accent" />
            <p className="text-[15px] font-semibold text-ink">Drop to import workflow</p>
            <p className="text-[12px] text-ink-muted">JSON files exported from Flow work best</p>
          </div>
        </div>
      )}

      <div className="mx-auto w-full max-w-[1180px] px-6 pb-20 pt-8 lg:px-10">
        {/* Hero */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[12px] font-semibold uppercase tracking-[0.16em] text-ink-faint">Workspace</p>
            <h1 className="mt-1.5 text-[30px] font-semibold tracking-[-0.03em] text-ink">
              Good morning, {currentUser.name.split(' ')[0]}
            </h1>
            <p className="mt-1.5 max-w-[520px] text-[13.5px] leading-6 text-ink-muted">
              {counts.all} workflows · {counts.shared} shared with you · every change auto-saved
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="ghost-btn h-10 px-3.5"
              onClick={() => fileInput.current?.click()}
              disabled={importing}
            >
              {importing ? <Loader2 size={15} className="animate-spin" /> : <Upload size={15} />}
              Import JSON
            </button>
            <button type="button" className="primary-btn h-10 px-4" onClick={() => setNewOpen(true)}>
              <Plus size={16} /> New workflow
            </button>
            <input
              ref={fileInput}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void handleImportFile(file);
                event.target.value = '';
              }}
            />
          </div>
        </div>

        {/* Recent strip */}
        {recent.length > 0 && (
          <div className="mt-7 grid gap-3 sm:grid-cols-3">
            {recent.map((workflow, index) => {
              const owner = users.find((u) => u.id === workflow.ownerId);
              return (
                <button
                  key={workflow.id}
                  type="button"
                  onClick={() => openWorkflow(workflow.id)}
                  className="group flex items-center gap-3 rounded-2xl border border-line bg-white p-3 text-left shadow-card transition hover:-translate-y-0.5 hover:shadow-cardHover"
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-app text-[12px] font-semibold text-ink-soft">
                    {index === 0 ? <Sparkles size={16} className="text-accent" /> : index === 1 ? <FolderOpen size={16} className="text-ink-muted" /> : <LayoutGrid size={16} className="text-ink-muted" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-semibold text-ink group-hover:text-accent">{workflow.title}</p>
                    <p className="mt-0.5 truncate text-[11.5px] text-ink-muted">
                      {owner?.name ?? 'Unknown'} · {formatRelative(workflow.updatedAt)}
                    </p>
                  </div>
                  <ArrowRight size={15} className="shrink-0 text-ink-faint transition group-hover:translate-x-0.5 group-hover:text-accent" />
                </button>
              );
            })}
          </div>
        )}

        {/* Toolbar */}
        <div className="sticky top-0 z-20 -mx-2 mt-8 rounded-2xl bg-app/85 px-2 py-2 backdrop-blur">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-xl bg-white p-1 shadow-pill">
              {FILTERS.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setFilter(item.id)}
                    className={clsx(
                      'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12.5px] font-semibold transition',
                      filter === item.id
                        ? 'bg-ink text-white shadow-[0_4px_10px_-6px_rgba(25,25,34,0.8)]'
                        : 'text-ink-muted hover:bg-panel hover:text-ink',
                    )}
                  >
                    {Icon && <Icon size={12.5} fill={filter === item.id && item.id === 'starred' ? 'currentColor' : 'none'} />}
                    {item.label}
                    <span
                      className={clsx(
                        'rounded-full px-1.5 text-[10px] font-semibold tabular-nums',
                        filter === item.id ? 'bg-white/20 text-white' : 'bg-panel text-ink-faint',
                      )}
                    >
                      {counts[item.id === 'all' ? 'all' : item.id === 'mine' ? 'mine' : item.id === 'shared' ? 'shared' : 'starred']}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="relative min-w-[190px] flex-1">
              <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search workflows, owners…"
                className="field h-9 pl-8 pr-8"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-0.5 text-ink-faint hover:bg-panel hover:text-ink"
                  aria-label="Clear search"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            <Menu
              width={186}
              trigger={({ toggle, open }) => (
                <button
                  type="button"
                  onClick={toggle}
                  className={clsx('ghost-btn h-9 gap-1.5', open && 'border-accent/40 text-ink')}
                >
                  <Grid2x2 size={14} className="text-ink-faint" />
                  {SORTS.find((s) => s.id === sort)?.label}
                  <ChevronDown size={13} className="text-ink-faint" />
                </button>
              )}
            >
              {({ close }) => (
                <div>
                  {SORTS.map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      className="menu-item justify-between"
                      onClick={() => {
                        setSort(option.id);
                        close();
                      }}
                    >
                      {option.label}
                      {sort === option.id && <Check size={14} className="text-accent" />}
                    </button>
                  ))}
                </div>
              )}
            </Menu>
          </div>
        </div>

        {/* Grid */}
        <div className="mt-5">
          {filtered.length === 0 ? (
            <EmptyState
              icon={filter === 'starred' ? <Star size={20} /> : filter === 'shared' ? <Users size={20} /> : <FolderOpen size={20} />}
              title={
                query
                  ? `No workflows match “${query}”`
                  : filter === 'starred'
                    ? 'Nothing starred yet'
                    : filter === 'shared'
                      ? 'No workflows shared with you'
                      : 'No workflows yet'
              }
              description={
                query
                  ? 'Try a different search term or clear the filters.'
                  : 'Create a workflow from scratch or start with one of the templates below.'
              }
              action={
                <button type="button" className="primary-btn" onClick={() => setNewOpen(true)}>
                  <Plus size={15} /> New workflow
                </button>
              }
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {filtered.map((workflow) => (
                <WorkflowCard
                  key={workflow.id}
                  workflow={workflow}
                  users={users}
                  onOpen={() => openWorkflow(workflow.id)}
                  onRename={() => {
                    setRenameTarget(workflow);
                    setRenameValue(workflow.title);
                  }}
                  onExport={() => setExportTarget(workflow)}
                />
              ))}
            </div>
          )}
        </div>

        {/* Templates */}
        <div className="mt-12">
          <div className="flex items-end justify-between">
            <div>
              <h2 className="text-[16px] font-semibold tracking-[-0.01em] text-ink">Start from a template</h2>
              <p className="mt-1 text-[12.5px] text-ink-muted">
                Pre-built flows wired to Salesforce, Marketing Cloud, Elwin and Lindorff.
              </p>
            </div>
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            {WORKFLOW_TEMPLATES.map((template) => (
              <div
                key={template.id}
                className="group flex flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-card transition hover:-translate-y-0.5 hover:shadow-cardHover"
              >
                <div className="relative h-[132px] border-b border-line bg-[#F6F6F8]">
                  <div className="pointer-events-none absolute inset-0 opacity-60 canvas-dots" />
                  <WorkflowPreview snapshot={template.snapshot} className="absolute inset-0 p-3" />
                  <span
                    className="absolute left-3 top-3 rounded-full bg-white/90 px-2 py-[3px] text-[10px] font-semibold shadow-pill backdrop-blur"
                    style={{ color: template.accent }}
                  >
                    {template.category}
                  </span>
                </div>
                <div className="flex flex-1 flex-col p-4">
                  <h3 className="text-[13.5px] font-semibold text-ink">{template.name}</h3>
                  <p className="mt-1 flex-1 text-[11.5px] leading-[17px] text-ink-muted">{template.description}</p>
                  <div className="mt-3 flex items-center gap-1.5">
                    <button
                      type="button"
                      className="primary-btn h-8 flex-1 px-2 text-[12px]"
                      onClick={() => createWorkflow({ templateId: template.id })}
                    >
                      Use template
                    </button>
                    <button
                      type="button"
                      className="ghost-btn h-8 px-2 text-[12px]"
                      onClick={() => setPreviewTemplate(template.id)}
                    >
                      Preview
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Footer meta */}
        <div className="mt-12 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white px-5 py-4 shadow-card">
          <div className="flex items-center gap-3">
            <AvatarStack users={users.slice(0, 4)} max={4} size={26} />
            <div>
              <p className="text-[12.5px] font-semibold text-ink">Workspace members</p>
              <p className="text-[11.5px] text-ink-muted">{users.length} people can access this workspace</p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-[11.5px] text-ink-muted">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-600">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Auto-save on
            </span>
            <span>Stored locally in your browser</span>
          </div>
        </div>
      </div>

      {/* New workflow modal */}
      <Modal
        open={newOpen}
        onClose={() => setNewOpen(false)}
        title="New workflow"
        description="Give it a name, then start with a blank canvas or a template."
        icon={<Plus size={18} />}
        footer={
          <div className="flex items-center justify-between gap-3">
            <p className="text-[11.5px] text-ink-muted">You can rename it any time.</p>
            <div className="flex gap-2">
              <button type="button" className="ghost-btn" onClick={() => setNewOpen(false)}>
                Cancel
              </button>
              <button
                type="button"
                className="primary-btn"
                onClick={() => {
                  const raw = newTitle.trim();
                  let finalTitle = raw;
                  if (raw) {
                    const taken = new Set(workflows.map((w) => w.title.toLowerCase()));
                    let index = 2;
                    while (taken.has(finalTitle.toLowerCase())) {
                      finalTitle = `${raw} ${index}`;
                      index += 1;
                    }
                  }
                  createWorkflow({ title: finalTitle || 'Untitled workflow' });
                  setNewTitle('');
                  setNewOpen(false);
                }}
              >
                Create workflow
              </button>
            </div>
          </div>
        }
      >
        <label className="label-caps" htmlFor="new-workflow-title">
          Workflow name
        </label>
        <input
          id="new-workflow-title"
          autoFocus
          value={newTitle}
          onChange={(event) => setNewTitle(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              createWorkflow({ title: newTitle.trim() || 'Untitled workflow' });
              setNewTitle('');
              setNewOpen(false);
            }
          }}
          placeholder="e.g. Customer lifecycle sync"
          className="field mt-1.5 h-10"
        />
        <div className="mt-5">
          <p className="label-caps">Or start from a template</p>
          <div className="mt-2 grid gap-2">
            {WORKFLOW_TEMPLATES.map((template) => (
              <button
                key={template.id}
                type="button"
                className="flex items-center gap-3 rounded-xl border border-line bg-white p-2.5 text-left transition hover:border-accent/40 hover:bg-accent-soft/40"
                onClick={() => {
                  createWorkflow({ title: newTitle.trim() || template.name, templateId: template.id });
                  setNewTitle('');
                  setNewOpen(false);
                }}
              >
                <span
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-white"
                  style={{ backgroundColor: template.accent }}
                >
                  <Sparkles size={14} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[12.5px] font-semibold text-ink">{template.name}</span>
                  <span className="block truncate text-[11px] text-ink-muted">{template.description}</span>
                </span>
                <ArrowRight size={14} className="text-ink-faint" />
              </button>
            ))}
          </div>
        </div>
      </Modal>

      {/* Rename modal */}
      <Modal
        open={Boolean(renameTarget)}
        onClose={() => setRenameTarget(null)}
        title="Rename workflow"
        icon={<PencilIcon />}
        footer={
          <div className="flex justify-end gap-2">
            <button type="button" className="ghost-btn" onClick={() => setRenameTarget(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="primary-btn"
              onClick={() => {
                if (renameTarget && renameValue.trim()) {
                  renameWorkflow(renameTarget.id, renameValue);
                  setRenameTarget(null);
                }
              }}
            >
              Save name
            </button>
          </div>
        }
      >
        <input
          autoFocus
          value={renameValue}
          onChange={(event) => setRenameValue(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && renameTarget && renameValue.trim()) {
              renameWorkflow(renameTarget.id, renameValue);
              setRenameTarget(null);
            }
          }}
          className="field h-10"
        />
      </Modal>

      {/* Template preview */}
      <Modal
        open={Boolean(activeTemplate)}
        onClose={() => setPreviewTemplate(null)}
        title={activeTemplate?.name}
        description={activeTemplate?.description}
        width="lg"
        icon={<Sparkles size={18} />}
        footer={
          <div className="flex justify-end gap-2">
            <button type="button" className="ghost-btn" onClick={() => setPreviewTemplate(null)}>
              Close
            </button>
            <button
              type="button"
              className="primary-btn"
              onClick={() => {
                if (activeTemplate) createWorkflow({ templateId: activeTemplate.id });
                setPreviewTemplate(null);
              }}
            >
              Use this template
            </button>
          </div>
        }
      >
        <div className="relative h-[340px] overflow-hidden rounded-2xl border border-line bg-[#F6F6F8]">
          <div className="pointer-events-none absolute inset-0 opacity-70 canvas-dots" />
          {activeTemplate && <WorkflowPreview snapshot={activeTemplate.snapshot} className="absolute inset-0 p-4" />}
        </div>
        <div className="mt-3 flex items-center gap-2 text-[11.5px] text-ink-muted">
          <span className="chip bg-app text-ink-soft">{activeTemplate?.snapshot.nodes.length} steps</span>
          <span className="chip bg-app text-ink-soft">{activeTemplate?.snapshot.edges.length} connections</span>
          <span className="chip bg-app text-ink-soft">{activeTemplate?.category}</span>
        </div>
      </Modal>

      {exportTarget && (
        <ExportModal
          workflow={exportTarget}
          open={Boolean(exportTarget)}
          onClose={() => setExportTarget(null)}
          filenameBase={workflowFilename(exportTarget, 'json').replace('.json', '')}
        />
      )}
    </div>
  );
}

function PencilIcon() {
  return <FileJson size={18} />;
}
