import { useEffect } from 'react';
import { AlertTriangle, Check, Copy, Info, X } from 'lucide-react';
import clsx from 'clsx';
import { useWorkflowStore } from '../../store/workflowStore';
import { Avatar } from './Avatar';

const ICONS = {
  check: Check,
  alert: AlertTriangle,
  info: Info,
  copy: Copy,
};

function ToastRow({ id }: { id: string }) {
  const toast = useWorkflowStore((s) => s.toasts.find((t) => t.id === id));
  const dismiss = useWorkflowStore((s) => s.dismissToast);
  const user = useWorkflowStore((s) => (toast?.avatarUserId ? s.users.find((u) => u.id === toast.avatarUserId) : undefined));

  useEffect(() => {
    const timer = window.setTimeout(() => dismiss(id), 5200);
    return () => window.clearTimeout(timer);
  }, [id, dismiss]);

  if (!toast) return null;
  const Icon = toast.icon ? ICONS[toast.icon] : null;
  const tone = toast.tone ?? 'default';

  return (
    <div className="pointer-events-auto flex w-[330px] items-start gap-3 rounded-2xl border border-line bg-white/95 p-3 shadow-float backdrop-blur animate-toastIn">
      {toast.avatarUserId && user ? (
        <Avatar user={user} size={30} ring={false} />
      ) : (
        <span
          className={clsx(
            'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg',
            tone === 'success' && 'bg-emerald-50 text-emerald-600',
            tone === 'error' && 'bg-rose-50 text-rose-600',
            tone === 'default' && 'bg-accent-soft text-accent',
          )}
        >
          {Icon ? <Icon size={15} /> : <Info size={15} />}
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-semibold leading-4 text-ink">{toast.title}</p>
        {toast.description && (
          <p className="mt-1 line-clamp-2 text-[12px] leading-4 text-ink-muted">{toast.description}</p>
        )}
        {toast.action && (
          <button
            type="button"
            className="mt-1.5 text-[12px] font-semibold text-accent hover:text-accent-deep"
            onClick={() => {
              toast.action?.onClick();
              dismiss(id);
            }}
          >
            {toast.action.label}
          </button>
        )}
      </div>
      <button type="button" onClick={() => dismiss(id)} className="icon-btn h-6 w-6 shrink-0" aria-label="Dismiss">
        <X size={13} />
      </button>
    </div>
  );
}

export function Toaster() {
  const toasts = useWorkflowStore((s) => s.toasts);
  const ids = toasts.map((t) => t.id);
  return (
    <div className="pointer-events-none fixed bottom-[78px] left-1/2 z-[120] flex -translate-x-1/2 flex-col items-center gap-2">
      {ids.map((id) => (
        <ToastRow key={id} id={id} />
      ))}
    </div>
  );
}
