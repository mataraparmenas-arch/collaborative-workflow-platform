import { useEffect, useMemo, useRef, useState } from 'react';
import type { User, Workflow } from '../types/workflow';
import { nodeSize } from '../lib/graph';

interface CursorState {
  userId: string;
  x: number;
  y: number;
  label: string;
  accent: string;
}

interface Props {
  workflow: Workflow;
  users: User[];
  viewport: { x: number; y: number; zoom: number };
  active: boolean;
}

/**
 * Simulated collaborators gliding between real nodes on the canvas.
 * Targets are computed in world space (so cursors track the nodes while
 * panning/zooming) and transformed into screen space for rendering.
 */
export function PresenceCursors({ workflow, users, viewport, active }: Props) {
  const [targets, setTargets] = useState<CursorState[]>([]);
  const indexRef = useRef(0);

  const participants = useMemo(() => {
    const ids = workflow.collaborators.map((c) => c.userId);
    const resolved = ids.map((id) => users.find((u) => u.id === id)).filter((u): u is User => Boolean(u));
    const fallback = users.filter((u) => u.id !== workflow.ownerId);
    const list = resolved.length >= 1 ? [...resolved, ...fallback] : fallback;
    const unique = new Map<string, User>();
    list.forEach((user) => {
      if (user.id !== workflow.ownerId && !unique.has(user.id)) unique.set(user.id, user);
    });
    return Array.from(unique.values())
      .sort((a, b) => {
        if (a.id === 'u_albert') return -1;
        if (b.id === 'u_albert') return 1;
        return 0;
      })
      .slice(0, 2);
  }, [workflow.collaborators, workflow.ownerId, users]);

  const nodesKey = workflow.draft.nodes.map((n) => n.id).join('|');

  useEffect(() => {
    if (!active || participants.length === 0) {
      setTargets([]);
      return;
    }
    const place = (tick: number) => {
      const nodes = workflow.draft.nodes;
      if (nodes.length === 0) {
        setTargets(
          participants.map((user, index) => ({
            userId: user.id,
            x: 220 + index * 260,
            y: 160 + index * 70,
            label: user.name,
            accent: user.color,
          })),
        );
        return;
      }
      setTargets(
        participants.map((user, index) => {
          const node = nodes[(tick * (index + 1) + index * 3 + 2) % nodes.length];
          const size = nodeSize(node);
          const jitter = ((tick + index) % 3) * 16;
          return {
            userId: user.id,
            x: node.x + size.w * 0.55 + jitter,
            y: node.y + size.h * 0.4 + (((tick * 13 + index * 17) % 44) - 22),
            label: user.name,
            accent: user.color,
          };
        }),
      );
    };
    place(indexRef.current);
    const id = window.setInterval(() => {
      indexRef.current += 1;
      place(indexRef.current);
    }, 3000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, participants, nodesKey]);

  if (!active) return null;

  return (
    <div className="pointer-events-none absolute inset-0 z-30 overflow-hidden">
      {targets.map((cursor) => (
        <div
          key={cursor.userId}
          className="presence-cursor absolute left-0 top-0"
          style={{
            width: 0,
            height: 0,
            opacity: Math.abs(cursor.x * viewport.zoom) > 4000 ? 0 : 1,
            transform: `translate3d(${cursor.x * viewport.zoom + viewport.x}px, ${cursor.y * viewport.zoom + viewport.y}px, 0)`,
          }}
        >
          <svg width="20" height="22" viewBox="0 0 22 24" fill="none" className="drop-shadow-sm">
            <path
              d="M4 2.4 17.4 12.1l-6.1.7-2.9 5.9L4 2.4Z"
              fill={cursor.accent}
              stroke="#FFFFFF"
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
          </svg>
          <span
            className="absolute left-[15px] top-[19px] whitespace-nowrap rounded-[7px] px-2 py-[3px] text-[11px] font-semibold text-white shadow-node"
            style={{ backgroundColor: cursor.accent }}
          >
            {cursor.label}
          </span>
        </div>
      ))}
    </div>
  );
}
