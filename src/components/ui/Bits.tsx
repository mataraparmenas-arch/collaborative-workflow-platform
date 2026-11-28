import type { ReactNode } from 'react';
import clsx from 'clsx';
import type { AppKey, DiffChip } from '../../types/workflow';
import { APP_META, GLYPH_PATHS, type GlyphKey } from '../../lib/catalog';

export function Glyph({ name, size = 20, strokeWidth = 1.9, className }: { name: GlyphKey; size?: number; strokeWidth?: number; className?: string }) {
  const glyph = GLYPH_PATHS[name];
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      {glyph.paths.map((d, index) => (
        <path key={index} d={d} />
      ))}
    </svg>
  );
}

export function AppDot({ app, size = 22 }: { app: AppKey; size?: number }) {
  const meta = APP_META[app];
  return (
    <span
      className="inline-flex items-center justify-center rounded-full text-white"
      style={{ width: size, height: size, backgroundColor: meta.bg }}
      title={meta.name}
    >
      <Glyph name={meta.glyph} size={size * 0.62} strokeWidth={2.1} />
    </span>
  );
}

export function DiffBadges({ chips, className }: { chips: DiffChip[]; className?: string }) {
  return (
    <div className={clsx('flex flex-wrap items-center gap-1', className)}>
      {chips.map((chip) => (
        <span
          key={chip.label}
          className={clsx(
            'rounded-full px-1.5 py-[2px] text-[10.5px] font-semibold tabular-nums',
            chip.tone === 'add' && 'bg-emerald-50 text-emerald-600',
            chip.tone === 'remove' && 'bg-rose-50 text-rose-500',
            chip.tone === 'neutral' && 'bg-panel text-ink-muted',
          )}
        >
          {chip.label}
        </span>
      ))}
    </div>
  );
}

export function SavedIndicator({ status, label }: { status: 'saved' | 'saving'; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-ink-muted">
      <span
        className={clsx(
          'h-1.5 w-1.5 rounded-full',
          status === 'saved' ? 'bg-success/80' : 'bg-amber-400 animate-pulseSoft',
        )}
      />
      <span className="tabular-nums">{status === 'saving' ? 'Saving…' : label}</span>
    </span>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-white/60 px-6 py-14 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-app text-ink-muted">{icon}</span>
      <h3 className="mt-3 text-[14px] font-semibold text-ink">{title}</h3>
      <p className="mt-1 max-w-[300px] text-[12.5px] leading-5 text-ink-muted">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function SectionLabel({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={clsx('label-caps', className)}>{children}</p>;
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="rounded-[5px] border border-line bg-panel px-1.5 py-[1px] font-sans text-[10px] font-medium text-ink-muted">
      {children}
    </kbd>
  );
}
