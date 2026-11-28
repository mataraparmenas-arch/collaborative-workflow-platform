import { useMemo } from 'react';
import { Activity, GitBranch, MessageSquare, RotateCcw, Users, X } from 'lucide-react';
import clsx from 'clsx';
import type { ActivityKind, Workflow } from '../types/workflow';
import { useWorkflowStore } from '../store/workflowStore';
import { formatDayLabel, formatTime } from '../lib/time';
import { Avatar } from './ui/Avatar';

const KIND_ICON: Record<ActivityKind, typeof Activity> = {
  version: GitBranch,
  restore: RotateCcw,
  comment: MessageSquare,
  edit: Activity,
  share: Users,
  duplicate: Activity,
  import: Activity,
  create: Activity,
  presence: Users,
};

export function ActivityFeed({ workflow }: { workflow: Workflow }) {
  const users = useWorkflowStore((s) => s.users);
  const currentUser = useWorkflowStore((s) => s.currentUser);
  const open = useWorkflowStore((s) => s.activityOpen);
  const setActivityOpen = useWorkflowStore((s) => s.setActivityOpen);

  const grouped = useMemo(() => {
    const events = [...workflow.activity].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
    const groups: { label: string; items: typeof events }[] = [];
    for (const event of events) {
      const label = formatDayLabel(event.createdAt);
      const last = groups[groups.length - 1];
      if (last && last.label === label) last.items.push(event);
      else groups.push({ label, items: [event] });
    }
    return groups;
  }, [workflow.activity]);

  if (!open) return null;

  return (
    <div className="pointer-events-auto absolute inset-y-0 right-0 z-[56] flex w-full max-w-[340px] flex-col border-l border-line bg-white/95 shadow-drawer backdrop-blur-md animate-slideIn">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <div className="flex items-center gap-2">
          <Activity size={15} className="text-ink-muted" />
          <h2 className="text-[13.5px] font-semibold text-ink">Activity</h2>
          <span className="rounded-full bg-panel px-1.5 py-[1px] text-[10.5px] font-semibold text-ink-muted">
            {workflow.activity.length}
          </span>
        </div>
        <button type="button" className="icon-btn h-7 w-7" onClick={() => setActivityOpen(false)} aria-label="Close activity">
          <X size={15} />
        </button>
      </div>

      <div className="thin-scroll flex-1 overflow-y-auto px-4 py-3">
        {grouped.length === 0 && (
          <p className="mt-8 text-center text-[12px] text-ink-muted">No activity yet.</p>
        )}
        {grouped.map((group) => (
          <div key={group.label} className="mb-4">
            <p className="label-caps mb-2">{group.label}</p>
            <div className="relative space-y-2.5 pl-1">
              {group.items.map((event) => {
                const actor = users.find((u) => u.id === event.actorId);
                const Icon = KIND_ICON[event.kind] ?? Activity;
                const isMe = event.actorId === currentUser.id;
                return (
                  <div key={event.id} className="flex items-start gap-2.5">
                    <div className="relative">
                      {actor ? <Avatar user={actor} size={24} /> : null}
                      <span
                        className={clsx(
                          'absolute -bottom-1 -right-1 flex h-3.5 w-3.5 items-center justify-center rounded-full ring-2 ring-white',
                          event.kind === 'comment' && 'bg-rose-100 text-rose-500',
                          event.kind === 'version' && 'bg-accent-soft text-accent',
                          event.kind === 'restore' && 'bg-amber-100 text-amber-600',
                          event.kind === 'share' && 'bg-emerald-100 text-emerald-600',
                          event.kind === 'edit' && 'bg-panel text-ink-muted',
                          event.kind === 'duplicate' && 'bg-panel text-ink-muted',
                          event.kind === 'import' && 'bg-panel text-ink-muted',
                          event.kind === 'create' && 'bg-panel text-ink-muted',
                          event.kind === 'presence' && 'bg-panel text-ink-muted',
                        )}
                      >
                        <Icon size={8} strokeWidth={2.6} />
                      </span>
                    </div>
                    <div className="min-w-0 flex-1 pt-0.5">
                      <p className="text-[11.5px] leading-[17px] text-ink-soft">
                        <span className="font-semibold text-ink">{isMe ? 'You' : (actor?.name ?? 'Unknown')}</span>{' '}
                        {event.text}
                      </p>
                      <p className="text-[10px] tabular-nums text-ink-faint">{formatTime(event.createdAt)}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <div className="border-t border-line px-4 py-2.5">
        <p className="flex items-center gap-1.5 text-[10.5px] text-ink-faint">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Live — updates as your team works
        </p>
      </div>
    </div>
  );
}
