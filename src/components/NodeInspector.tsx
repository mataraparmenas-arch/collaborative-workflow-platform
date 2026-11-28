import { useEffect, useMemo, useState } from 'react';
import { Box, Copy, MessageSquare, Plus, Trash2, X } from 'lucide-react';
import clsx from 'clsx';
import type { AppKey, FlowNode } from '../types/workflow';
import { useWorkflowStore } from '../store/workflowStore';
import { APP_META, NODE_KINDS } from '../lib/catalog';
import { formatRelative } from '../lib/time';
import { Glyph } from './ui/Bits';
import { Avatar } from './ui/Avatar';

interface Props {
  node: FlowNode;
  editable: boolean;
  onClose: () => void;
}

export function NodeInspector({ node, editable, onClose }: Props) {
  const updateNode = useWorkflowStore((s) => s.updateNode);
  const deleteNode = useWorkflowStore((s) => s.deleteNode);
  const duplicateNode = useWorkflowStore((s) => s.duplicateNode);
  const setCommentsOpen = useWorkflowStore((s) => s.setCommentsOpen);
  const addComment = useWorkflowStore((s) => s.addComment);
  const users = useWorkflowStore((s) => s.users);
  const currentUser = useWorkflowStore((s) => s.currentUser);
  const workflow = useWorkflowStore((s) => {
    if (s.view.name !== 'workflow') return undefined;
    const id = s.view.workflowId;
    return s.workflows.find((w) => w.id === id);
  });
  const selectNode = useWorkflowStore((s) => s.selectNode);

  const [label, setLabel] = useState(node.label);
  const [comment, setComment] = useState('');
  const [composerOpen, setComposerOpen] = useState(false);

  useEffect(() => {
    setLabel(node.label);
    setComposerOpen(false);
    setComment('');
  }, [node.id, node.label]);

  const meta = NODE_KINDS[node.kind];
  const comments = useMemo(
    () => (workflow?.comments ?? []).filter((c) => c.nodeId === node.id && !c.resolved),
    [workflow?.comments, node.id],
  );

  const commitLabel = () => {
    if (!editable) return;
    if (label.trim() && label !== node.label) updateNode(node.id, { label: label.trim() });
    else setLabel(node.label);
  };

  const toggleApp = (app: AppKey) => {
    if (!editable) return;
    const has = node.apps.includes(app);
    const next = has ? node.apps.filter((a) => a !== app) : [...node.apps, app];
    updateNode(node.id, { apps: next });
  };

  return (
    <div className="pointer-events-auto absolute inset-y-0 right-0 z-[54] flex w-full max-w-[352px] flex-col border-l border-line bg-white/97 shadow-drawer backdrop-blur-md animate-slideIn">
      <div className="flex items-start justify-between gap-2 border-b border-line px-4 py-3">
        <div className="min-w-0">
          <p className="label-caps">Step inspector</p>
          <h2 className="mt-1 truncate text-[13.5px] font-semibold text-ink">{meta.menuLabel} node</h2>
        </div>
        <button type="button" className="icon-btn h-7 w-7" onClick={() => { selectNode(null); onClose(); }} aria-label="Close inspector">
          <X size={15} />
        </button>
      </div>

      <div className="thin-scroll flex-1 space-y-5 overflow-y-auto px-4 py-4">
        <div>
          <label className="label-caps" htmlFor="node-label">
            Label
          </label>
          <textarea
            id="node-label"
            value={label}
            onChange={(event) => setLabel(event.target.value)}
            onBlur={commitLabel}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault();
                commitLabel();
                (event.target as HTMLTextAreaElement).blur();
              }
            }}
            disabled={!editable}
            rows={2}
            className="field mt-1.5 resize-none text-[12.5px] leading-5 disabled:bg-panel disabled:text-ink-muted"
          />
          <p className="mt-1 text-[10.5px] text-ink-faint">
            {editable ? 'App names like Salesforce or Customer are colour-coded automatically.' : 'Read-only access.'}
          </p>
        </div>

        <div>
          <p className="label-caps">Step type</p>
          <div className="mt-1.5 grid grid-cols-2 gap-1.5">
            {(Object.keys(NODE_KINDS) as (keyof typeof NODE_KINDS)[])
              .filter((kind) => kind !== 'start' || node.kind === 'start')
              .map((kind) => (
                <button
                  key={kind}
                  type="button"
                  disabled={!editable}
                  onClick={() => updateNode(node.id, { kind })}
                  className={clsx(
                    'rounded-lg border px-2 py-1.5 text-[11.5px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-60',
                    node.kind === kind
                      ? 'border-accent/40 bg-accent-soft/60 text-accent'
                      : 'border-line bg-white text-ink-muted hover:border-ink-faint/40 hover:text-ink',
                  )}
                >
                  {NODE_KINDS[kind].menuLabel}
                </button>
              ))}
          </div>
        </div>

        <div>
          <p className="label-caps">Connected apps</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {(Object.keys(APP_META) as AppKey[]).map((app) => {
              const activeApp = node.apps.includes(app);
              return (
                <button
                  key={app}
                  type="button"
                  disabled={!editable}
                  onClick={() => toggleApp(app)}
                  className={clsx(
                    'inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-[11px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-70',
                    activeApp ? 'border-transparent text-white' : 'border-line bg-white text-ink-muted hover:border-ink-faint/40',
                  )}
                  style={activeApp ? { backgroundColor: APP_META[app].bg } : undefined}
                >
                  <span
                    className="flex h-4 w-4 items-center justify-center rounded-full"
                    style={{ backgroundColor: activeApp ? 'rgba(255,255,255,0.22)' : APP_META[app].tint, color: activeApp ? '#fff' : APP_META[app].bg }}
                  >
                    <Glyph name={APP_META[app].glyph} size={10} strokeWidth={2.3} />
                  </span>
                  {APP_META[app].name}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between">
            <p className="label-caps">Comments ({comments.length})</p>
            <button
              type="button"
              onClick={() => setComposerOpen((v) => !v)}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-accent hover:text-accent-deep"
            >
              <Plus size={11} /> Add comment
            </button>
          </div>
          {composerOpen && (
            <div className="mt-1.5">
              <textarea
                autoFocus
                value={comment}
                onChange={(event) => setComment(event.target.value)}
                rows={2}
                placeholder="What needs attention on this step?"
                className="field resize-none text-[12px] leading-5"
              />
              <div className="mt-1.5 flex justify-end gap-1.5">
                <button type="button" className="ghost-btn h-7 px-2 text-[11.5px]" onClick={() => setComposerOpen(false)}>
                  Cancel
                </button>
                <button
                  type="button"
                  className="primary-btn h-7 px-2.5 text-[11.5px]"
                  disabled={!comment.trim()}
                  onClick={() => {
                    addComment(node.id, comment);
                    setComment('');
                    setComposerOpen(false);
                  }}
                >
                  Post
                </button>
              </div>
            </div>
          )}
          <div className="mt-2 space-y-1.5">
            {comments.length === 0 && !composerOpen && (
              <p className="rounded-lg bg-panel px-2.5 py-2 text-[11px] text-ink-muted">No open comments on this step.</p>
            )}
            {comments.map((thread) => {
              const author = users.find((u) => u.id === thread.authorId);
              return (
                <button
                  key={thread.id}
                  type="button"
                  onClick={() => setCommentsOpen(true, thread.id)}
                  className="flex w-full items-start gap-2 rounded-lg border border-line bg-white px-2.5 py-2 text-left transition hover:border-accent/30 hover:bg-accent-soft/20"
                >
                  {author && <Avatar user={author} size={20} />}
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-ink">{author?.name ?? 'Unknown'}</span>
                      <span className="text-[9.5px] text-ink-faint">{formatRelative(thread.createdAt)}</span>
                    </span>
                    <span className="mt-0.5 block line-clamp-2 text-[11px] leading-4 text-ink-soft">{thread.text}</span>
                    {thread.replies.length > 0 && (
                      <span className="mt-0.5 block text-[9.5px] font-medium text-ink-faint">{thread.replies.length} replies</span>
                    )}
                  </span>
                  <MessageSquare size={12} className="mt-0.5 shrink-0 text-ink-faint" />
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <p className="label-caps">Meta</p>
          <dl className="mt-1.5 grid grid-cols-2 gap-1.5 text-[11px]">
            <div className="rounded-lg bg-panel px-2.5 py-1.5">
              <dt className="text-ink-faint">Position</dt>
              <dd className="font-semibold tabular-nums text-ink-soft">
                {Math.round(node.x)} · {Math.round(node.y)}
              </dd>
            </div>
            <div className="rounded-lg bg-panel px-2.5 py-1.5">
              <dt className="text-ink-faint">Node ID</dt>
              <dd className="truncate font-mono text-[10px] text-ink-soft">{node.id.slice(-10)}</dd>
            </div>
          </dl>
        </div>

        <div className="rounded-xl border border-line bg-panel/60 p-2.5">
          <p className="flex items-center gap-1.5 text-[10.5px] font-semibold text-ink-soft">
            <Box size={11} /> Last edited by {users.find((u) => u.id === workflow?.lastEditedBy)?.name.split(' ')[0] ?? currentUser.name.split(' ')[0]} · autosaved
          </p>
        </div>
      </div>

      {editable && (
        <div className="flex items-center gap-2 border-t border-line px-4 py-3">
          <button type="button" className="ghost-btn h-8 flex-1 text-[12px]" onClick={() => duplicateNode(node.id)}>
            <Copy size={13} /> Duplicate
          </button>
          <button
            type="button"
            className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-xl border border-rose-100 bg-rose-50 text-[12px] font-semibold text-rose-500 transition hover:bg-rose-100"
            onClick={() => {
              deleteNode(node.id);
              onClose();
            }}
          >
            <Trash2 size={13} /> Delete
          </button>
        </div>
      )}
    </div>
  );
}
