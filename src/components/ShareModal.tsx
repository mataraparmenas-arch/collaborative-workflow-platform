import { useMemo, useState } from 'react';
import { Check, Copy, Globe2, Link2, Shield, Trash2, UserPlus } from 'lucide-react';
import clsx from 'clsx';
import type { CollaboratorRole, User, Workflow } from '../types/workflow';
import { useWorkflowStore } from '../store/workflowStore';
import { useCopyToClipboard } from '../lib/hooks';
import { ROLE_DESCRIPTION, isValidEmail, roleFor } from '../lib/permissions';
import { formatRelative } from '../lib/time';
import { Avatar } from './ui/Avatar';
import { Modal } from './ui/Modal';
import { Menu } from './ui/Menu';

export function ShareModal({ open, onClose, workflow }: { open: boolean; onClose: () => void; workflow: Workflow }) {
  const users = useWorkflowStore((s) => s.users);
  const currentUser = useWorkflowStore((s) => s.currentUser);
  const addCollaborator = useWorkflowStore((s) => s.addCollaborator);
  const updateRole = useWorkflowStore((s) => s.updateCollaboratorRole);
  const removeCollaborator = useWorkflowStore((s) => s.removeCollaborator);
  const pushToast = useWorkflowStore((s) => s.pushToast);
  const [copied, copy] = useCopyToClipboard();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<CollaboratorRole>('editor');
  const [error, setError] = useState<string | null>(null);

  const myRole = roleFor(workflow, currentUser.id);
  const isOwner = myRole === 'owner';
  const link = useMemo(() => {
    const base = typeof window !== 'undefined' ? window.location.origin : 'https://flow.app';
    return `${base}/share/${workflow.shareId}`;
  }, [workflow.shareId]);

  const owner = users.find((u) => u.id === workflow.ownerId);
  const collaborators = workflow.collaborators
    .map((c) => ({ ...c, user: users.find((u) => u.id === c.userId) }))
    .filter((c): c is { userId: string; role: CollaboratorRole; addedAt: string; user: User } => Boolean(c.user));

  const invite = () => {
    setError(null);
    if (!email.trim()) {
      setError('Enter an email address');
      return;
    }
    if (!isValidEmail(email)) {
      setError('That email address looks incomplete');
      return;
    }
    const result = addCollaborator(email, role);
    if (!result.ok) {
      setError(result.error ?? 'Could not invite that person');
      return;
    }
    setEmail('');
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Share this workflow"
      description="Invite teammates, copy the share link and manage access."
      width="lg"
      icon={<UserPlus size={18} />}
    >
      <div className="rounded-2xl border border-line bg-panel/50 p-3">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Link2 size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
            <input readOnly value={link} className="field h-10 select-all pl-8 font-mono text-[11.5px]" onFocus={(event) => event.currentTarget.select()} />
          </div>
          <button
            type="button"
            className={clsx('h-10 shrink-0 px-3.5', copied ? 'ghost-btn border-emerald-200 bg-emerald-50 text-emerald-600' : 'primary-btn')}
            onClick={async () => {
              const ok = await copy(link);
              pushToast({
                title: ok ? 'Link copied' : 'Copy failed',
                description: ok ? 'Anyone with the link can view this flow.' : 'Select the link and copy it manually.',
                tone: ok ? 'success' : 'error',
                icon: ok ? 'copy' : 'alert',
              });
            }}
          >
            {copied ? <Check size={14} /> : <Copy size={14} />}
            {copied ? 'Copied' : 'Copy link'}
          </button>
        </div>
        <p className="mt-2 flex items-center gap-1.5 pl-1 text-[11px] text-ink-muted">
          <Globe2 size={11} /> Anyone with this link and an account can open the workflow.
        </p>
      </div>

      {isOwner ? (
        <div className="mt-4">
          <label className="label-caps" htmlFor="invite-email">
            Invite by email
          </label>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <input
              id="invite-email"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                setError(null);
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') invite();
              }}
              placeholder="teammate@company.com"
              className="field h-9 min-w-[180px] flex-1"
            />
            <Menu
              width={190}
              trigger={({ toggle, open: menuOpen }) => (
                <button type="button" onClick={toggle} className={clsx('ghost-btn h-9 min-w-[104px] justify-between', menuOpen && 'border-accent/40')}>
                  {role === 'editor' ? 'Can edit' : 'Can view'}
                  <Shield size={13} className="text-ink-faint" />
                </button>
              )}
            >
              {({ close }) => (
                <div>
                  <p className="px-2.5 pb-1 pt-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-faint">Permission</p>
                  {(['editor', 'viewer'] as CollaboratorRole[]).map((value) => (
                    <button
                      key={value}
                      type="button"
                      className="menu-item items-start"
                      onClick={() => {
                        setRole(value);
                        close();
                      }}
                    >
                      <span className="flex-1">
                        <span className="flex items-center gap-1.5 text-[12.5px] font-semibold text-ink">
                          {value === 'editor' ? 'Editor' : 'Viewer'}
                          {role === value && <Check size={12} className="text-accent" />}
                        </span>
                        <span className="mt-0.5 block text-[10.5px] leading-4 text-ink-faint">{ROLE_DESCRIPTION[value]}</span>
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </Menu>
            <button type="button" className="primary-btn h-9 px-3.5" onClick={invite}>
              <UserPlus size={14} /> Invite
            </button>
          </div>
          {error && <p className="mt-1.5 text-[11.5px] font-medium text-rose-500">{error}</p>}
        </div>
      ) : (
        <p className="mt-4 flex items-center gap-2 rounded-xl bg-panel px-3 py-2 text-[11.5px] text-ink-muted">
          <Shield size={13} /> Only {owner?.name ?? 'the owner'} can invite or change access.
        </p>
      )}

      <div className="mt-5">
        <p className="label-caps mb-2">People with access · {collaborators.length + 1}</p>
        <div className="divide-y divide-line overflow-hidden rounded-xl border border-line">
          {owner && (
            <div className="flex items-center gap-3 bg-white px-3 py-2.5">
              <Avatar user={owner} size={30} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[12.5px] font-semibold text-ink">
                  {owner.name}
                  {owner.id === currentUser.id && <span className="ml-1.5 text-[11px] font-medium text-ink-faint">(you)</span>}
                </p>
                <p className="truncate text-[11px] text-ink-muted">{owner.email}</p>
              </div>
              <span className="rounded-md bg-accent-soft px-2 py-0.5 text-[10.5px] font-semibold text-accent">Owner</span>
            </div>
          )}
          {collaborators.map((collaborator) => (
            <div key={collaborator.userId} className="flex items-center gap-3 bg-white px-3 py-2.5">
              <Avatar user={collaborator.user} size={30} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[12.5px] font-semibold text-ink">
                  {collaborator.user.name}
                  {collaborator.userId === currentUser.id && <span className="ml-1.5 text-[11px] font-medium text-ink-faint">(you)</span>}
                </p>
                <p className="truncate text-[11px] text-ink-muted">
                  {collaborator.user.email} · added {formatRelative(collaborator.addedAt)}
                </p>
              </div>
              {isOwner ? (
                <>
                  <select
                    value={collaborator.role}
                    onChange={(event) => updateRole(collaborator.userId, event.target.value as CollaboratorRole)}
                    className="h-7 rounded-lg border border-line bg-white px-1.5 text-[11px] font-semibold text-ink-soft outline-none focus:border-accent/50"
                  >
                    <option value="editor">Can edit</option>
                    <option value="viewer">Can view</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => removeCollaborator(collaborator.userId)}
                    className="icon-btn h-7 w-7 text-ink-faint hover:bg-rose-50 hover:text-rose-500"
                    aria-label={`Remove ${collaborator.user.name}`}
                  >
                    <Trash2 size={13} />
                  </button>
                </>
              ) : (
                <span className="rounded-md bg-panel px-2 py-0.5 text-[10.5px] font-semibold capitalize text-ink-muted">
                  {collaborator.role}
                </span>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="mt-4 grid gap-2 sm:grid-cols-3">
        {(['owner', 'editor', 'viewer'] as const).map((roleKey) => (
          <div key={roleKey} className="rounded-xl border border-line bg-white p-2.5">
            <p className="text-[11.5px] font-semibold capitalize text-ink">{roleKey}</p>
            <p className="mt-0.5 text-[10.5px] leading-4 text-ink-muted">{ROLE_DESCRIPTION[roleKey]}</p>
          </div>
        ))}
      </div>
    </Modal>
  );
}
