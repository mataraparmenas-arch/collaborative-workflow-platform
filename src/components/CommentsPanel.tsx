import { useMemo, useState } from 'react';
import { Check, MessageSquare, Plus, Reply, Trash2, X } from 'lucide-react';
import clsx from 'clsx';
import type { CommentThread, Role, User, Workflow } from '../types/workflow';
import { useWorkflowStore } from '../store/workflowStore';
import { roleFor } from '../lib/permissions';
import { formatRelative } from '../lib/time';
import { NODE_KINDS } from '../lib/catalog';
import { Avatar } from './ui/Avatar';

export function CommentsPanel({ workflow }: { workflow: Workflow }) {
  const users = useWorkflowStore((s) => s.users);
  const currentUser = useWorkflowStore((s) => s.currentUser);
  const open = useWorkflowStore((s) => s.commentsOpen);
  const activeThreadId = useWorkflowStore((s) => s.activeThreadId);
  const setCommentsOpen = useWorkflowStore((s) => s.setCommentsOpen);
  const selectNode = useWorkflowStore((s) => s.selectNode);
  const addComment = useWorkflowStore((s) => s.addComment);
  const addReply = useWorkflowStore((s) => s.addReply);
  const toggleResolve = useWorkflowStore((s) => s.toggleResolve);
  const deleteThread = useWorkflowStore((s) => s.deleteThread);
  const selectedNodeId = useWorkflowStore((s) => s.selectedNodeId);
  const pushToast = useWorkflowStore((s) => s.pushToast);

  const [tab, setTab] = useState<'open' | 'resolved'>('open');
  const [composerOpen, setComposerOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [targetNodeId, setTargetNodeId] = useState<string>('');
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');

  const role = roleFor(workflow, currentUser.id);
  const nodeById = useMemo(() => {
    const map: Record<string, Workflow['draft']['nodes'][number]> = {};
    for (const node of workflow.draft.nodes) map[node.id] = node;
    return map;
  }, [workflow.draft.nodes]);

  const threads = useMemo(() => {
    const sorted = [...workflow.comments].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
    return sorted.filter((thread) => (tab === 'open' ? !thread.resolved : thread.resolved));
  }, [workflow.comments, tab]);

  if (!open) return null;

  const openCount = workflow.comments.filter((c) => !c.resolved).length;
  const resolvedCount = workflow.comments.filter((c) => c.resolved).length;
  const composerTarget = targetNodeId || selectedNodeId || '';

  const submitComment = () => {
    if (!draft.trim()) return;
    const nodeId = composerTarget || workflow.draft.nodes[0]?.id;
    if (!nodeId) {
      pushToast({ title: 'Add a node first', description: 'Comments attach to a step on the canvas.', tone: 'error' });
      return;
    }
    addComment(nodeId, draft);
    setDraft('');
    setComposerOpen(false);
    setTargetNodeId('');
  };

  return (
    <div className="pointer-events-auto absolute inset-y-0 right-0 z-[55] flex w-full max-w-[360px] flex-col border-l border-line bg-white/95 shadow-drawer backdrop-blur-md animate-slideIn">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <div className="flex items-center gap-2">
          <MessageSquare size={15} className="text-ink-muted" />
          <h2 className="text-[13.5px] font-semibold text-ink">Comments</h2>
          <span className="rounded-full bg-panel px-1.5 py-[1px] text-[10.5px] font-semibold text-ink-muted">{openCount} open</span>
        </div>
        <button type="button" className="icon-btn h-7 w-7" onClick={() => setCommentsOpen(false)} aria-label="Close comments">
          <X size={15} />
        </button>
      </div>

      <div className="flex items-center gap-1 px-3 pt-2.5">
        {(['open', 'resolved'] as const).map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => setTab(value)}
            className={clsx(
              'flex-1 rounded-lg py-1.5 text-[12px] font-semibold capitalize transition',
              tab === value ? 'bg-ink text-white' : 'text-ink-muted hover:bg-panel',
            )}
          >
            {value} {value === 'open' ? `(${openCount})` : `(${resolvedCount})`}
          </button>
        ))}
      </div>

      {composerOpen ? (
        <div className="border-b border-line px-3 py-3">
          <select
            value={composerTarget}
            onChange={(event) => setTargetNodeId(event.target.value)}
            className="field h-8 text-[12px]"
          >
            <option value="">Select a step…</option>
            {workflow.draft.nodes.map((node) => (
              <option key={node.id} value={node.id}>
                {NODE_KINDS[node.kind].menuLabel} — {node.label.slice(0, 42)}
              </option>
            ))}
          </select>
          <textarea
            autoFocus
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            rows={3}
            placeholder="Leave feedback for the team…"
            className="field mt-2 resize-none text-[12px] leading-5"
          />
          <div className="mt-2 flex justify-end gap-1.5">
            <button type="button" className="ghost-btn h-8 px-2.5 text-[12px]" onClick={() => setComposerOpen(false)}>
              Cancel
            </button>
            <button type="button" className="primary-btn h-8 px-3 text-[12px]" onClick={submitComment} disabled={!draft.trim()}>
              Post comment
            </button>
          </div>
        </div>
      ) : (
        <div className="px-3 pt-3">
          <button
            type="button"
            onClick={() => {
              if (workflow.draft.nodes.length === 0) {
                pushToast({ title: 'Add a node first', description: 'Comments attach to steps.', tone: 'error' });
                return;
              }
              setComposerOpen(true);
              setTargetNodeId(selectedNodeId ?? '');
            }}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-line bg-panel/60 py-2 text-[12px] font-semibold text-ink-muted transition hover:border-accent/40 hover:text-accent"
          >
            <Plus size={13} /> New comment
          </button>
        </div>
      )}

      <div className="thin-scroll flex-1 space-y-2 overflow-y-auto px-3 py-3">
        {threads.length === 0 && (
          <div className="mt-8 flex flex-col items-center text-center">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-panel text-ink-faint">
              <MessageSquare size={17} />
            </span>
            <p className="mt-2 text-[12px] font-semibold text-ink">{tab === 'open' ? 'No open comments' : 'Nothing resolved yet'}</p>
            <p className="mt-0.5 max-w-[220px] text-[11px] leading-4 text-ink-muted">
              Click a node, add a comment, and the team will see it here.
            </p>
          </div>
        )}
        {threads.map((thread) => (
          <ThreadCard
            key={thread.id}
            thread={thread}
            nodeLabel={nodeById[thread.nodeId]?.label}
            nodeKind={nodeById[thread.nodeId]?.kind}
            users={users}
            currentUserId={currentUser.id}
            role={role}
            active={thread.id === activeThreadId}
            replyOpen={replyTo === thread.id}
            replyText={replyText}
            onReplyOpen={() => {
              setReplyTo(thread.id);
              setReplyText('');
              selectNode(thread.nodeId);
            }}
            onReplyText={setReplyText}
            onSubmitReply={() => {
              if (!replyText.trim()) return;
              addReply(thread.id, replyText);
              setReplyText('');
              setReplyTo(null);
            }}
            onResolve={() => toggleResolve(thread.id)}
            onDelete={() => deleteThread(thread.id)}
            onFocusNode={() => selectNode(thread.nodeId)}
          />
        ))}
      </div>
    </div>
  );
}

function ThreadCard({
  thread,
  nodeLabel,
  nodeKind,
  users,
  currentUserId,
  role,
  active,
  replyOpen,
  replyText,
  onReplyOpen,
  onReplyText,
  onSubmitReply,
  onResolve,
  onDelete,
  onFocusNode,
}: {
  thread: CommentThread;
  nodeLabel?: string;
  nodeKind?: keyof typeof NODE_KINDS;
  users: User[];
  currentUserId: string;
  role: Role | null;
  active: boolean;
  replyOpen: boolean;
  replyText: string;
  onReplyOpen: () => void;
  onReplyText: (value: string) => void;
  onSubmitReply: () => void;
  onResolve: () => void;
  onDelete: () => void;
  onFocusNode: () => void;
}) {
  const author = users.find((u) => u.id === thread.authorId);
  const canDelete = thread.authorId === currentUserId || role === 'owner';

  return (
    <div
      className={clsx(
        'rounded-xl border p-2.5 transition',
        active ? 'border-accent/40 bg-accent-soft/40 shadow-pill' : 'border-line bg-white',
      )}
    >
      <button type="button" onClick={onFocusNode} className="flex w-full items-center gap-1.5 text-left">
        <span
          className={clsx(
            'rounded-md px-1.5 py-[1px] text-[9.5px] font-semibold uppercase tracking-wide',
            nodeKind === 'email' ? 'bg-panel text-ink-muted' : 'bg-[#E8F0FF] text-[#2E62E9]',
          )}
        >
          {nodeKind ? NODE_KINDS[nodeKind].menuLabel : 'Step'}
        </span>
        <span className="truncate text-[11px] font-medium text-ink-muted hover:text-accent">{nodeLabel ?? 'Removed node'}</span>
      </button>

      <div className="mt-2 flex items-start gap-2">
        {author && <Avatar user={author} size={22} />}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="text-[11.5px] font-semibold text-ink">{author?.name ?? 'Unknown'}</span>
            <span className="text-[10px] text-ink-faint">{formatRelative(thread.createdAt)}</span>
            {thread.resolved && (
              <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-50 px-1.5 text-[9.5px] font-semibold text-emerald-600">
                <Check size={9} /> Resolved
              </span>
            )}
          </div>
          <p className="mt-0.5 whitespace-pre-wrap text-[12px] leading-[18px] text-ink-soft">{thread.text}</p>
        </div>
      </div>

      {thread.replies.length > 0 && (
        <div className="mt-2 space-y-2 border-l-2 border-line pl-2.5">
          {thread.replies.map((reply) => {
            const replyAuthor = users.find((u) => u.id === reply.authorId);
            return (
              <div key={reply.id} className="flex items-start gap-2">
                {replyAuthor && <Avatar user={replyAuthor} size={18} />}
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-ink">{replyAuthor?.name ?? 'Unknown'}</span>
                    <span className="text-[9.5px] text-ink-faint">{formatRelative(reply.createdAt)}</span>
                  </div>
                  <p className="whitespace-pre-wrap text-[11.5px] leading-[17px] text-ink-soft">{reply.text}</p>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {replyOpen && (
        <div className="mt-2">
          <textarea
            autoFocus
            value={replyText}
            onChange={(event) => onReplyText(event.target.value)}
            rows={2}
            placeholder="Write a reply…"
            className="field resize-none text-[12px] leading-5"
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault();
                onSubmitReply();
              }
            }}
          />
          <div className="mt-1.5 flex justify-end gap-1.5">
            <button type="button" className="primary-btn h-7 px-2.5 text-[11.5px]" onClick={onSubmitReply} disabled={!replyText.trim()}>
              Reply
            </button>
          </div>
        </div>
      )}

      <div className="mt-2 flex items-center gap-1 text-[10.5px]">
        <button type="button" onClick={onReplyOpen} className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 font-semibold text-ink-muted transition hover:bg-panel hover:text-ink">
          <Reply size={11} /> Reply
        </button>
        <button
          type="button"
          onClick={onResolve}
          className={clsx(
            'inline-flex items-center gap-1 rounded-md px-1.5 py-1 font-semibold transition hover:bg-panel',
            thread.resolved ? 'text-ink-muted hover:text-ink' : 'text-emerald-600',
          )}
        >
          <Check size={11} /> {thread.resolved ? 'Reopen' : 'Resolve'}
        </button>
        {canDelete && (
          <button type="button" onClick={onDelete} className="ml-auto inline-flex items-center gap-1 rounded-md px-1.5 py-1 font-semibold text-ink-faint transition hover:bg-rose-50 hover:text-rose-500">
            <Trash2 size={11} />
          </button>
        )}
      </div>
    </div>
  );
}
