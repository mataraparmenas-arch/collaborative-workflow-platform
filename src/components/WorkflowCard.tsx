import { useState } from 'react';
import {
  Copy,
  Download,
  FileJson,
  MoreHorizontal,
  Pencil,
  Star,
  Trash2,
  Users,
} from 'lucide-react';
import clsx from 'clsx';
import type { User, Workflow } from '../types/workflow';
import { useWorkflowStore } from '../store/workflowStore';
import { roleFor } from '../lib/permissions';
import { formatRelative } from '../lib/time';
import { latestVersion } from '../lib/versioning';
import { AvatarStack } from './ui/Avatar';
import { Menu } from './ui/Menu';
import { WorkflowPreview } from './WorkflowPreview';

interface Props {
  workflow: Workflow;
  users: User[];
  onOpen: () => void;
  onRename: () => void;
  onExport: () => void;
  onImportJson?: () => void;
}

export function WorkflowCard({ workflow, users, onOpen, onRename, onExport }: Props) {
  const currentUser = useWorkflowStore((s) => s.currentUser);
  const duplicate = useWorkflowStore((s) => s.duplicateWorkflow);
  const requestDelete = useWorkflowStore((s) => s.deleteWorkflow);
  const toggleStar = useWorkflowStore((s) => s.toggleStar);
  const [confirming, setConfirming] = useState(false);

  const role = roleFor(workflow, currentUser.id);
  const owner = users.find((u) => u.id === workflow.ownerId);
  const members = [workflow.ownerId, ...workflow.collaborators.map((c) => c.userId)]
    .map((id) => users.find((u) => u.id === id))
    .filter((u): u is User => Boolean(u));
  const starred = workflow.starredBy.includes(currentUser.id);
  const latest = latestVersion(workflow);
  const pendingComments = workflow.comments.filter((c) => !c.resolved).length;
  const isReadOnly = role === 'viewer';

  return (
    <div className="group relative flex flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-card transition duration-200 hover:-translate-y-0.5 hover:border-line hover:shadow-cardHover">
      <button
        type="button"
        onClick={onOpen}
        className="relative block h-[168px] w-full overflow-hidden border-b border-line bg-[#F6F6F8] text-left"
        aria-label={`Open ${workflow.title}`}
      >
        <div className="pointer-events-none absolute inset-0 opacity-70 canvas-dots" />
        <WorkflowPreview snapshot={workflow.draft} className="absolute inset-0 p-3" />
        <div className="absolute left-3 top-3 flex items-center gap-1.5">
          <span
            className={clsx(
              'rounded-full bg-white/90 px-2 py-[3px] text-[10px] font-semibold shadow-pill backdrop-blur',
              role === 'owner' && 'text-accent',
              role === 'editor' && 'text-emerald-600',
              role === 'viewer' && 'text-amber-600',
              !role && 'text-ink-muted',
            )}
          >
            {role === 'owner' ? 'Owner' : role === 'editor' ? 'Editor' : role === 'viewer' ? 'Viewer' : 'No access'}
          </span>
          {latest && (
            <span className="rounded-full bg-white/90 px-2 py-[3px] text-[10px] font-semibold text-ink-muted shadow-pill backdrop-blur">
              v{latest.number}
            </span>
          )}
        </div>
        {pendingComments > 0 && (
          <span className="absolute bottom-3 right-3 rounded-full bg-white/90 px-2 py-[3px] text-[10px] font-semibold text-ink-soft shadow-pill backdrop-blur">
            {pendingComments} open {pendingComments === 1 ? 'comment' : 'comments'}
          </span>
        )}
      </button>

      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start justify-between gap-2">
          <button type="button" onClick={onOpen} className="min-w-0 flex-1 text-left">
            <h3 className="truncate text-[14px] font-semibold tracking-[-0.01em] text-ink transition group-hover:text-accent">
              {workflow.title}
            </h3>
            <p className="mt-0.5 truncate text-[11.5px] text-ink-muted">
              {workflow.description ?? `Owner ${owner?.name ?? 'Unknown'}`}
            </p>
          </button>
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => toggleStar(workflow.id)}
              className={clsx(
                'flex h-7 w-7 items-center justify-center rounded-lg transition',
                starred ? 'text-amber-400 hover:bg-amber-50' : 'text-ink-faint hover:bg-panel hover:text-ink-soft',
              )}
              aria-label={starred ? 'Remove from starred' : 'Add to starred'}
            >
              <Star size={14} fill={starred ? 'currentColor' : 'none'} />
            </button>
            <Menu
              width={218}
              trigger={({ toggle, open }) => (
                <button
                  type="button"
                  onClick={toggle}
                  className={clsx('icon-btn h-7 w-7', open && 'bg-panel text-ink')}
                  aria-label="Workflow actions"
                >
                  <MoreHorizontal size={16} />
                </button>
              )}
            >
              {({ close }) => (
                <div>
                  <button
                    type="button"
                    className="menu-item"
                    onClick={() => {
                      close();
                      onOpen();
                    }}
                  >
                    <Users size={15} className="text-ink-faint" /> Open workflow
                  </button>
                  <button
                    type="button"
                    className="menu-item"
                    onClick={() => {
                      close();
                      duplicate(workflow.id);
                    }}
                  >
                    <Copy size={15} className="text-ink-faint" /> Duplicate
                  </button>
                  <button
                    type="button"
                    className="menu-item"
                    disabled={isReadOnly}
                    onClick={() => {
                      close();
                      onRename();
                    }}
                  >
                    <Pencil size={15} className="text-ink-faint" /> Rename
                  </button>
                  <button
                    type="button"
                    className="menu-item"
                    onClick={() => {
                      close();
                      onExport();
                    }}
                  >
                    <Download size={15} className="text-ink-faint" /> Export…
                  </button>
                  <div className="my-1 h-px bg-line" />
                  {role !== 'owner' ? (
                    <button type="button" className="menu-item" disabled>
                      <Trash2 size={15} /> Delete (owner only)
                    </button>
                  ) : !confirming ? (
                    <button
                      type="button"
                      className="menu-item text-rose-500 hover:bg-rose-50 hover:text-rose-600"
                      onClick={() => setConfirming(true)}
                    >
                      <Trash2 size={15} /> Delete
                    </button>
                  ) : (
                    <div className="rounded-xl bg-rose-50 p-2">
                      <p className="text-[11.5px] font-medium leading-4 text-rose-600">
                        Delete “{workflow.title}” permanently?
                      </p>
                      <div className="mt-2 flex gap-1.5">
                        <button
                          type="button"
                          className="flex-1 rounded-lg bg-rose-500 py-1 text-[11.5px] font-semibold text-white transition hover:bg-rose-600"
                          onClick={() => {
                            close();
                            setConfirming(false);
                            requestDelete(workflow.id);
                          }}
                        >
                          Delete
                        </button>
                        <button
                          type="button"
                          className="flex-1 rounded-lg bg-white py-1 text-[11.5px] font-semibold text-ink-soft shadow-pill"
                          onClick={() => setConfirming(false)}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                  <div className="mt-1 flex items-center gap-1.5 px-2.5 py-1 text-[10.5px] text-ink-faint">
                    <FileJson size={12} /> JSON · PNG · PDF
                  </div>
                </div>
              )}
            </Menu>
          </div>
        </div>

        <div className="mt-3 flex items-center justify-between border-t border-line pt-3">
          <div className="flex items-center gap-2">
            <AvatarStack users={members} max={3} size={22} />
            <span className="text-[11px] text-ink-muted">
              {workflow.versions.length} {workflow.versions.length === 1 ? 'version' : 'versions'}
            </span>
          </div>
          <span className="text-[11px] tabular-nums text-ink-faint">
            {formatRelative(workflow.updatedAt)}
          </span>
        </div>
      </div>
    </div>
  );
}
