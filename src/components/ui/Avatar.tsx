import clsx from 'clsx';
import type { User } from '../../types/workflow';

interface AvatarProps {
  user: User;
  size?: number;
  className?: string;
  ring?: boolean;
  title?: string;
}

export function Avatar({ user, size = 28, className, ring = true, title }: AvatarProps) {
  return (
    <span
      title={title ?? user.name}
      className={clsx(
        'inline-flex shrink-0 select-none items-center justify-center rounded-full font-semibold text-white',
        ring && 'ring-2 ring-white',
        className,
      )}
      style={{
        width: size,
        height: size,
        fontSize: Math.max(9, Math.round(size * 0.4)),
        backgroundImage: `linear-gradient(135deg, ${user.gradient[0]}, ${user.gradient[1]})`,
        color: user.id === 'u_sarah' ? '#7C3A12' : '#FFFFFF',
        boxShadow: 'inset 0 -1px 2px rgba(0,0,0,0.08)',
      }}
    >
      {user.initials}
    </span>
  );
}

export function AvatarStack({
  users,
  max = 3,
  size = 28,
  className,
  extraLabel,
}: {
  users: User[];
  max?: number;
  size?: number;
  className?: string;
  extraLabel?: string;
}) {
  const shown = users.slice(0, max);
  const overflow = users.length - shown.length;
  return (
    <div className={clsx('flex items-center', className)}>
      {shown.map((user, index) => (
        <span key={user.id} style={{ marginLeft: index === 0 ? 0 : -8, zIndex: shown.length - index }}>
          <Avatar user={user} size={size} title={`${user.name} · ${user.title ?? user.email}`} />
        </span>
      ))}
      {overflow > 0 && (
        <span
          style={{
            width: size,
            height: size,
            marginLeft: -8,
            fontSize: Math.max(9, Math.round(size * 0.36)),
          }}
          className="inline-flex select-none items-center justify-center rounded-full bg-ink-faint/40 font-semibold text-ink-soft ring-2 ring-white"
        >
          {extraLabel ?? `+${overflow}`}
        </span>
      )}
    </div>
  );
}
