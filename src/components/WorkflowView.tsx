import { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  Eye,
  Download,
  MessageSquare,
  MoreHorizontal,
  Pencil,
  Save,
  Share2,
  Star,
  Trash2,
  Users,
} from 'lucide-react';
import clsx from 'clsx';
import type { Workflow } from '../types/workflow';
import { useWorkflowStore, presenceUsers } from '../store/workflowStore';
import { canEdit, canManage, roleFor } from '../lib/permissions';
import { draftDiffersFromLatest, latestVersion } from '../lib/versioning';
import { formatRelative } from '../lib/time';
import { useTicker } from '../lib/hooks';
import { Avatar, AvatarStack } from './ui/Avatar';
import { SavedIndicator } from './ui/Bits';
import { Menu } from './ui/Menu';
import { Canvas } from './Canvas';
import { VersionSwitcher } from './VersionSwitcher';
import { VersionDetailCard } from './VersionDetailCard';
import { NodeInspector } from './NodeInspector';
import { ShareModal } from './ShareModal';
import { SaveVersionModal } from './SaveVersionModal';
import { ExportModal } from './ExportModal';
import { useSimulation } from '../lib/useSimulation';

export function WorkflowView({ workflow }: { workflow: Workflow }) {
  const users = useWorkflowStore((s) => s.users);
  const currentUser = useWorkflowStore((s) => s.currentUser);
  const goDashboard = useWorkflowStore((s) => s.goDashboard);
  const selectedNodeId = useWorkflowStore((s) => s.selectedNodeId);
  const activeVersionId = useWorkflowStore((s) => s.activeVersionId);
  const saveStatus = useWorkflowStore((s) => s.saveStatus);
  const lastSavedAt = useWorkflowStore((s) => s.lastSavedAt);
  const commentsOpen = useWorkflowStore((s) => s.commentsOpen);
  const setCommentsOpen = useWorkflowStore((s) => s.setCommentsOpen);
  const activityOpen = useWorkflowStore((s) => s.activityOpen);
  const setActivityOpen = useWorkflowStore((s) => s.setActivityOpen);
  const toggleStar = useWorkflowStore((s) => s.toggleStar);
  const renameWorkflow = useWorkflowStore((s) => s.renameWorkflow);
  const deleteWorkflow = useWorkflowStore((s) => s.deleteWorkflow);
  const duplicateWorkflow = useWorkflowStore((s) => s.duplicateWorkflow);
  const simulateCollaborator = useWorkflowStore((s) => s.simulateCollaborator);
  const setSimulateCollaborator = useWorkflowStore((s) => s.setSimulateCollaborator);
  const simulateCollaboratorEdit = useWorkflowStore((s) => s.simulateCollaboratorEdit);

  const [shareOpen, setShareOpen] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [titleDraft, setTitleDraft] = useState(workflow.title);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const now = useTicker(1000);
  useSimulation(simulateCollaborator);

  const role = roleFor(workflow, currentUser.id);
  const editable = canEdit(role);
  const isOwner = canManage(role);
  const latest = latestVersion(workflow);
  const activeVersion = workflow.versions.find((v) => v.id === activeVersionId) ?? latest;
  const isViewingHistory = Boolean(activeVersion && latest && activeVersion.id !== latest.id);
  const selectedNode = selectedNodeId ? workflow.draft.nodes.find((n) => n.id === selectedNodeId) : undefined;
  const presence = useMemo(() => presenceUsers(workflow, users, currentUser.id), [workflow, users, currentUser.id]);
  const openComments = workflow.comments.filter((c) => !c.resolved).length;
  const starred = workflow.starredBy.includes(currentUser.id);
  const hasDraftChanges = draftDiffersFromLatest(workflow);

  useEffect(() => {
    setTitleDraft(workflow.title);
  }, [workflow.title]);

  const savedLabel = (() => {
    const seconds = Math.max(0, Math.round((now - lastSavedAt) / 1000));
    if (saveStatus === 'saving') return 'Saving…';
    if (seconds < 3) return 'Saved just now';
    if (seconds < 60) return `Saved • ${seconds}s ago`;
    return `Saved ${formatRelative(new Date(lastSavedAt).toISOString(), now)}`;
  })();

  return (
    <div className="flex h-full flex-col bg-white">
      {/* Top bar */}
      <header className="relative z-[70] flex h-[62px] shrink-0 items-center justify-between gap-3 border-b border-line bg-white px-4">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={goDashboard}
            className="icon-btn h-8 w-8 shrink-0"
            title="Back to dashboard"
          >
            <ChevronLeft size={17} />
          </button>
          <div className="min-w-0">
            {renaming ? (
              <input
                autoFocus
                value={titleDraft}
                onChange={(event) => setTitleDraft(event.target.value)}
                onBlur={() => {
                  if (titleDraft.trim() && titleDraft !== workflow.title) renameWorkflow(workflow.id, titleDraft);
                  setRenaming(false);
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    if (titleDraft.trim() && titleDraft !== workflow.title) renameWorkflow(workflow.id, titleDraft);
                    setRenaming(false);
                  }
                  if (event.key === 'Escape') {
                    setTitleDraft(workflow.title);
                    setRenaming(false);
                  }
                }}
                className="w-[240px] rounded-lg border border-accent/40 px-2 py-1 text-[14px] font-semibold text-ink outline-none ring-4 ring-accent/10"
              />
            ) : (
              <button
                type="button"
                disabled={!editable}
                onClick={() => setRenaming(true)}
                className={clsx(
                  'group flex items-center gap-1.5 rounded-lg px-1 py-0.5 text-left transition',
                  editable ? 'hover:bg-panel' : 'cursor-default',
                )}
                title={editable ? 'Rename workflow' : 'View only'}
              >
                <h1 className="truncate text-[14px] font-semibold tracking-[-0.01em] text-ink">{workflow.title}</h1>
                {editable && <Pencil size={11} className="shrink-0 text-ink-faint opacity-0 transition group-hover:opacity-100" />}
              </button>
            )}
            <div className="flex items-center gap-1.5 pl-1">
              <SavedIndicator status={saveStatus} label={savedLabel} />
              <span className="h-1 w-1 rounded-full bg-ink-faint/50" />
              <span className="text-[11px] text-ink-faint">
                {workflow.draft.nodes.length} steps · {workflow.versions.length} versions
              </span>
              {hasDraftChanges && editable && (
                <>
                  <span className="h-1 w-1 rounded-full bg-amber-400" />
                  <span className="text-[11px] font-medium text-amber-600">draft has changes</span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="absolute left-1/2 hidden -translate-x-1/2 md:block">
          <VersionSwitcher workflow={workflow} />
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <AvatarStack users={presence} max={3} size={26} className="hidden sm:flex" />
          <Avatar user={currentUser} size={26} />
          <span className="mx-0.5 hidden h-5 w-px bg-line sm:block" />
          <button
            type="button"
            onClick={() => setShareOpen(true)}
            className="ghost-btn h-8 gap-1.5 px-2.5 text-[12px]"
          >
            <Share2 size={13} /> Share
          </button>
          <button
            type="button"
            onClick={() => setCommentsOpen(!commentsOpen)}
            className={clsx('ghost-btn relative h-8 gap-1.5 px-2.5 text-[12px]', commentsOpen && 'border-accent/40 bg-accent-soft/50 text-accent')}
          >
            <MessageSquare size={13} /> Comments
            {openComments > 0 && (
              <span className="ml-0.5 rounded-full bg-rose-500 px-1.5 text-[9.5px] font-bold text-white">{openComments}</span>
            )}
          </button>
          <Menu
            width={230}
            trigger={({ toggle, open }) => (
              <button type="button" onClick={toggle} className={clsx('icon-btn h-8 w-8', open && 'bg-panel text-ink')} aria-label="More actions">
                <MoreHorizontal size={17} />
              </button>
            )}
          >
            {({ close }) => (
              <div>
                <button
                  type="button"
                  className="menu-item"
                  onClick={() => {
                    toggleStar(workflow.id);
                    close();
                  }}
                >
                  <Star size={14} className="text-ink-faint" fill={starred ? 'currentColor' : 'none'} />
                  {starred ? 'Remove from starred' : 'Add to starred'}
                </button>
                <button
                  type="button"
                  className="menu-item"
                  onClick={() => {
                    setRenaming(true);
                    close();
                  }}
                  disabled={!editable}
                >
                  <Pencil size={14} className="text-ink-faint" /> Rename workflow
                </button>
                <button
                  type="button"
                  className="menu-item"
                  onClick={() => {
                    duplicateWorkflow(workflow.id);
                    close();
                  }}
                >
                  <Download size={14} className="text-ink-faint" /> Duplicate
                </button>
                <div className="my-1 h-px bg-line" />
                <button
                  type="button"
                  className="menu-item"
                  disabled={!editable}
                  onClick={() => {
                    setSaveOpen(true);
                    close();
                  }}
                >
                  <Save size={14} className="text-ink-faint" /> Save version
                </button>
                <button
                  type="button"
                  className="menu-item"
                  onClick={() => {
                    setExportOpen(true);
                    close();
                  }}
                >
                  <Download size={14} className="text-ink-faint" /> Export…
                </button>
                <div className="my-1 h-px bg-line" />
                <button
                  type="button"
                  className="menu-item"
                  onClick={() => {
                    setActivityOpen(!activityOpen);
                    close();
                  }}
                >
                  <Users size={14} className="text-ink-faint" /> Activity feed
                </button>
                <button
                  type="button"
                  className="menu-item text-rose-500 hover:bg-rose-50 hover:text-rose-600"
                  disabled={!isOwner}
                  onClick={() => {
                    setConfirmDelete(true);
                    close();
                  }}
                >
                  <Trash2 size={14} /> Delete workflow
                </button>
              </div>
            )}
          </Menu>
          {editable ? (
            <button
              type="button"
              className="primary-btn h-8 px-3 text-[12px]"
              onClick={() => {
                if (isViewingHistory) {
                  useWorkflowStore.getState().viewVersion(null);
                  return;
                }
                setSaveOpen(true);
              }}
            >
              <Save size={13} /> {isViewingHistory ? 'Back to current' : 'Save version'}
            </button>
          ) : (
            <button
              type="button"
              className="ghost-btn h-8 gap-1.5 px-3 text-[12px]"
              onClick={() => setShareOpen(true)}
              title="Viewers can comment but not edit — ask the owner for editor access"
            >
              <Eye size={13} className="text-ink-muted" /> View only
            </button>
          )}
        </div>
      </header>

      {/* Collaborator simulation bar */}
      <div className="flex h-9 shrink-0 items-center justify-between gap-2 border-b border-line bg-panel/60 px-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSimulateCollaborator(!simulateCollaborator)}
            className={clsx(
              'group flex items-center gap-2 rounded-full border px-2 py-[3px] text-[11px] font-semibold transition',
              simulateCollaborator
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                : 'border-line bg-white text-ink-muted hover:text-ink',
            )}
            title="Simulate a collaborator editing this workflow"
          >
            <span className={clsx('relative flex h-3.5 w-6 items-center rounded-full transition', simulateCollaborator ? 'bg-emerald-500' : 'bg-ink-faint/40')}>
              <span
                className={clsx(
                  'absolute h-2.5 w-2.5 rounded-full bg-white shadow-sm transition-all',
                  simulateCollaborator ? 'left-[13px]' : 'left-[2px]',
                )}
              />
            </span>
            Simulate collaborator
          </button>
          {simulateCollaborator && (
            <>
              <span className="hidden items-center gap-1 text-[10.5px] text-ink-faint sm:flex">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulseSoft" /> Albert is editing…
              </span>
              <button
                type="button"
                onClick={simulateCollaboratorEdit}
                className="rounded-full bg-white px-2 py-[3px] text-[10.5px] font-semibold text-ink-muted shadow-pill transition hover:text-ink"
              >
                Trigger now
              </button>
            </>
          )}
        </div>
        <div className="flex items-center gap-3">
          <span className="hidden items-center gap-1.5 text-[10.5px] font-medium text-ink-muted sm:flex">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            {presence.length + 1} online
          </span>
          <span className="text-[10.5px] text-ink-faint">
            Auto-saved locally · {workflow.versions.length} versions
          </span>
        </div>
      </div>

      {/* Canvas + panels */}
      <div className="relative flex min-h-0 flex-1 flex-col bg-app px-3 pb-3 pt-2">
        {/* Stacked version-card frame — echoes the layered history in the product design */}
        <div className="relative flex min-h-0 flex-1 flex-col">
          <div className="pointer-events-none absolute inset-x-6 -top-1.5 h-3 rounded-t-[22px] border border-white/70 bg-white/45" />
          <div className="pointer-events-none absolute inset-x-3 -top-[3px] h-3 rounded-t-[22px] border border-white/70 bg-white/65" />
          <div className="relative flex min-h-0 flex-1 overflow-hidden rounded-[22px] border border-line bg-white shadow-card">
            <Canvas workflowId={workflow.id} />
            {selectedNode && !commentsOpen && !activityOpen && (
              <NodeInspector node={selectedNode} editable={editable} onClose={() => useWorkflowStore.getState().selectNode(null)} />
            )}
            {!selectedNode && !commentsOpen && !activityOpen && activeVersion && (
              <VersionDetailCard workflow={workflow} version={activeVersion} />
            )}
          </div>
        </div>
      </div>

      <ShareModal open={shareOpen} onClose={() => setShareOpen(false)} workflow={workflow} />
      <SaveVersionModal open={saveOpen} onClose={() => setSaveOpen(false)} workflow={workflow} />
      <ExportModal open={exportOpen} onClose={() => setExportOpen(false)} workflow={workflow} />
      {confirmDelete && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-[#17172B]/35 backdrop-blur-[3px]" onClick={() => setConfirmDelete(false)} />
          <div className="relative z-10 w-full max-w-[400px] rounded-3xl bg-white p-6 shadow-float animate-popIn">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 text-rose-500">
              <Trash2 size={18} />
            </span>
            <h2 className="mt-3 text-[16px] font-semibold text-ink">Delete “{workflow.title}”?</h2>
            <p className="mt-1 text-[12.5px] leading-5 text-ink-muted">
              All {workflow.versions.length} versions, comments and activity will be removed. This can't be undone.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" className="ghost-btn" onClick={() => setConfirmDelete(false)}>
                Cancel
              </button>
              <button
                type="button"
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500 px-3.5 py-2 text-[13px] font-semibold text-white transition hover:bg-rose-600"
                onClick={() => {
                  deleteWorkflow(workflow.id);
                  setConfirmDelete(false);
                  goDashboard();
                }}
              >
                <Trash2 size={14} /> Delete workflow
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
