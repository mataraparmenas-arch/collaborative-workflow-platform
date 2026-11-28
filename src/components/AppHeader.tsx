import { useState } from 'react';
import { Bell, Command, Eye, Search } from 'lucide-react';
import { useWorkflowStore } from '../store/workflowStore';
import { Avatar } from './ui/Avatar';
import { Kbd } from './ui/Bits';
import { Menu } from './ui/Menu';

export function AppHeader() {
  const currentUser = useWorkflowStore((s) => s.currentUser);
  const users = useWorkflowStore((s) => s.users);
  const workflows = useWorkflowStore((s) => s.workflows);
  const openWorkflow = useWorkflowStore((s) => s.openWorkflow);
  const goDashboard = useWorkflowStore((s) => s.goDashboard);
  const setCurrentUser = useWorkflowStore((s) => s.setCurrentUser);
  const [query, setQuery] = useState('');

  const results = query.trim()
    ? workflows
        .filter((w) => w.title.toLowerCase().includes(query.trim().toLowerCase()))
        .slice(0, 5)
    : [];

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-white/85 backdrop-blur-md">
      <div className="mx-auto flex h-[58px] w-full max-w-[1180px] items-center justify-between gap-4 px-6 lg:px-10">
        <button type="button" onClick={goDashboard} className="flex items-center gap-2.5 rounded-lg px-1 py-1">
          <span className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-gradient-to-br from-[#5B5BF0] to-[#8B7BFF] text-white shadow-[0_6px_16px_-8px_rgba(79,70,229,0.9)]">
            <svg width="17" height="17" viewBox="0 0 32 32" fill="none" aria-hidden>
              <circle cx="10" cy="11" r="3.1" fill="white" />
              <circle cx="22" cy="11" r="3.1" fill="white" fillOpacity="0.6" />
              <circle cx="16" cy="22" r="3.1" fill="white" />
              <path
                d="M10 11h12M11.6 13.6 14.6 19.4M20.4 13.6 17.4 19.4"
                stroke="white"
                strokeWidth="1.5"
                strokeLinecap="round"
                opacity="0.85"
              />
            </svg>
          </span>
          <span className="text-[15px] font-semibold tracking-[-0.02em] text-ink">Flow</span>
          <span className="ml-0.5 rounded-full bg-panel px-1.5 py-[1px] text-[10px] font-semibold text-ink-muted">
            Workspace
          </span>
        </button>

        <div className="relative hidden w-[320px] md:block">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Jump to a workflow…"
            className="field h-9 pl-8 pr-16"
          />
          <span className="pointer-events-none absolute right-2.5 top-1/2 flex -translate-y-1/2 items-center gap-1">
            <Kbd>
              <Command size={9} className="inline" />
            </Kbd>
            <Kbd>K</Kbd>
          </span>
          {results.length > 0 && (
            <div className="absolute left-0 top-11 w-full rounded-2xl border border-line bg-white p-1.5 shadow-float animate-popIn">
              {results.map((workflow) => (
                <button
                  key={workflow.id}
                  type="button"
                  className="menu-item"
                  onClick={() => {
                    openWorkflow(workflow.id);
                    setQuery('');
                  }}
                >
                  <span className="flex h-6 w-6 items-center justify-center rounded-md bg-app text-[10px] font-bold text-ink-muted">
                    {workflow.title.slice(0, 1).toUpperCase()}
                  </span>
                  <span className="flex-1 truncate">{workflow.title}</span>
                  <span className="text-[10px] text-ink-faint">{workflow.versions.length} v</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <Menu
            width={260}
            trigger={({ toggle, open }) => (
              <button type="button" onClick={toggle} className={`icon-btn h-8 w-8 ${open ? 'bg-panel text-ink' : ''}`} aria-label="Notifications">
                <Bell size={16} />
                <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-rose-500" />
              </button>
            )}
          >
            {() => (
              <div className="p-1">
                <p className="px-2 pb-1.5 pt-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-faint">
                  Notifications
                </p>
                {[
                  { name: 'Sarah Lender', text: 'commented on ‘Customer lifecycle sync’' },
                  { name: 'Albert', text: 'saved Version 4 of your flow' },
                  { name: 'Maya Patel', text: 'was invited to Invoice approval routing' },
                ].map((item) => (
                  <div key={item.name} className="flex items-start gap-2 rounded-xl px-2 py-2 hover:bg-panel">
                    <span className="mt-0.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                    <p className="text-[11.5px] leading-4 text-ink-soft">
                      <span className="font-semibold text-ink">{item.name}</span> {item.text}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </Menu>
          <Menu
            width={268}
            trigger={({ toggle, open }) => (
              <button
                type="button"
                onClick={toggle}
                className={`ghost-btn h-8 gap-1.5 px-2.5 text-[12px] ${open ? 'border-accent/40 text-ink' : ''}`}
              >
                <Eye size={13} className="text-ink-muted" />
                View as <span className="text-ink-faint">{users.find((u) => u.id === currentUser.id)?.name.split(' ')[0]}</span>
              </button>
            )}
          >
            {({ close }) => (
              <div>
                <p className="px-2.5 pb-1 pt-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-faint">
                  Preview permissions
                </p>
                {users.slice(0, 6).map((user) => (
                  <button
                    key={user.id}
                    type="button"
                    className="menu-item"
                    onClick={() => {
                      setCurrentUser(user.id);
                      close();
                    }}
                  >
                    <Avatar user={user} size={22} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[12px] font-semibold text-ink">{user.name}</span>
                      <span className="block truncate text-[10px] text-ink-faint">{user.email}</span>
                    </span>
                    {user.id === currentUser.id && <span className="text-[10px] font-semibold text-accent">active</span>}
                  </button>
                ))}
                <div className="mt-1 border-t border-line px-2.5 py-1.5">
                  <p className="text-[10.5px] leading-4 text-ink-faint">
                    Switch identity to test Owner / Editor / Viewer permissions.
                  </p>
                </div>
              </div>
            )}
          </Menu>
          <div className="mx-1 h-5 w-px bg-line" />
          <Menu
            width={230}
            trigger={({ toggle }) => (
              <button type="button" onClick={toggle} className="flex items-center gap-2 rounded-xl px-1 py-1 transition hover:bg-panel">
                <Avatar user={currentUser} size={28} />
                <span className="hidden text-left lg:block">
                  <span className="block text-[12px] font-semibold leading-4 text-ink">{currentUser.name}</span>
                  <span className="block text-[10px] leading-3 text-ink-faint">{currentUser.email}</span>
                </span>
              </button>
            )}
          >
            {() => (
              <div className="p-1">
                <div className="flex items-center gap-2 px-2 py-2">
                  <Avatar user={currentUser} size={34} />
                  <div>
                    <p className="text-[12px] font-semibold text-ink">{currentUser.name}</p>
                    <p className="text-[10.5px] text-ink-muted">{currentUser.title}</p>
                  </div>
                </div>
                <div className="my-1 h-px bg-line" />
                <p className="px-2 py-1 text-[10.5px] text-ink-faint">
                  {users.length} members · {workflows.length} workflows
                </p>
                <button
                  type="button"
                  className="menu-item"
                  onClick={() => {
                    window.localStorage.removeItem('flow-platform:state:v1');
                    window.location.reload();
                  }}
                >
                  Reset demo data
                </button>
              </div>
            )}
          </Menu>
        </div>
      </div>
    </header>
  );
}
