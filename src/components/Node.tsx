import { memo, useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import type { FlowNode } from '../types/workflow';
import { APP_META, LABEL_HIGHLIGHTS, NODE_KINDS } from '../lib/catalog';
import { anchorOffset, labelLineCount, nodeSize, PILL_OFFSET } from '../lib/graph';
import { Glyph } from './ui/Bits';

interface NodeProps {
  node: FlowNode;
  selected: boolean;
  dimmed: boolean;
  readOnly: boolean;
  commentCount: number;
  hasOpenComment: boolean;
  dragging: boolean;
  connecting: boolean;
  connectTarget: boolean;
  onPointerDown: (event: React.PointerEvent, node: FlowNode) => void;
  onSelect: (node: FlowNode) => void;
  onStartConnect: (event: React.PointerEvent, node: FlowNode) => void;
  onAddAfter: (node: FlowNode) => void;
  onRename: (node: FlowNode, label: string) => void;
}

function highlightLabel(label: string) {
  const matches: { index: number; length: number; color: string }[] = [];
  for (const entry of LABEL_HIGHLIGHTS) {
    let index = label.indexOf(entry.name);
    while (index !== -1) {
      const overlaps = matches.some(
        (m) => index < m.index + m.length && index + entry.name.length > m.index,
      );
      if (!overlaps) {
        matches.push({ index, length: entry.name.length, color: APP_META[entry.key].bg });
      }
      index = label.indexOf(entry.name, index + entry.name.length);
    }
  }
  if (matches.length === 0) return label;
  matches.sort((a, b) => a.index - b.index);
  const parts: React.ReactNode[] = [];
  let cursor = 0;
  matches.forEach((match, i) => {
    if (match.index > cursor) parts.push(<span key={`t${i}`}>{label.slice(cursor, match.index)}</span>);
    parts.push(
      <span key={`h${i}`} style={{ color: match.color }} className="font-medium">
        {label.slice(match.index, match.index + match.length)}
      </span>,
    );
    cursor = match.index + match.length;
  });
  if (cursor < label.length) parts.push(<span key="tail">{label.slice(cursor)}</span>);
  return parts;
}

export const NodeCard = memo(function NodeCard({
  node,
  selected,
  dimmed,
  readOnly,
  commentCount,
  hasOpenComment,
  dragging,
  connecting,
  connectTarget,
  onPointerDown,
  onSelect,
  onStartConnect,
  onAddAfter,
  onRename,
}: NodeProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(node.label);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDraft(node.label);
  }, [node.label]);

  useEffect(() => {
    if (editing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [editing]);

  const commit = () => {
    setEditing(false);
    const clean = draft.trim();
    if (clean && clean !== node.label) onRename(node, clean);
    else setDraft(node.label);
  };

  const startEditing = () => {
    if (readOnly) return;
    setEditing(true);
  };
  const isStart = node.kind === 'start';
  const size = nodeSize(node);
  const meta = NODE_KINDS[node.kind];
  const lines = labelLineCount(node.label);
  const height = isStart ? size.h : Math.max(size.h, anchorOffset(node) + 22 + 12 + lines * 15);
  const width = size.w;

  if (isStart) {
    return (
      <div
        data-node-id={node.id}
        className={clsx(
          'group absolute z-10 flex items-center justify-center rounded-full border bg-white text-[11.5px] font-semibold text-ink-soft shadow-pill transition',
          selected ? 'border-accent/70 ring-4 ring-accent/15' : 'border-line',
          dimmed && 'opacity-40',
          dragging ? 'cursor-grabbing' : readOnly ? 'cursor-default' : 'cursor-grab',
        )}
        style={{ left: node.x, top: node.y, width: size.w, height: size.h }}
        onPointerDown={(event) => onPointerDown(event, node)}
        onClick={(event) => {
          event.stopPropagation();
          onSelect(node);
        }}
        onDoubleClick={(event) => {
          event.stopPropagation();
          startEditing();
        }}
        role="button"
        tabIndex={0}
        aria-label={`Start node: ${node.label}`}
      >
        {editing ? (
          <input
            ref={inputRef}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={commit}
            onPointerDown={(event) => event.stopPropagation()}
            onKeyDown={(event) => {
              if (event.key === 'Enter') commit();
              if (event.key === 'Escape') {
                setDraft(node.label);
                setEditing(false);
              }
              event.stopPropagation();
            }}
            className="w-[80px] rounded-md border border-accent/40 bg-white px-1.5 py-0.5 text-center text-[11px] font-semibold text-ink outline-none ring-2 ring-accent/10"
          />
        ) : (
          <span className="tracking-[-0.01em]">{node.label}</span>
        )}
        <span
          className={clsx(
            'absolute -right-1.5 -top-1.5 h-3 w-3 rounded-full bg-white shadow-node transition',
            connecting ? 'opacity-100' : 'opacity-0 group-hover:opacity-100',
          )}
          style={{ border: '2px solid #4F46E5' }}
        />
        <button
          type="button"
          onPointerDown={(event) => onStartConnect(event, node)}
          title="Drag to connect"
          className="absolute -right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 cursor-crosshair rounded-full border-2 border-white bg-accent shadow-node opacity-0 transition group-hover:opacity-100"
        />
      </div>
    );
  }

  const circleSize = 44;
  const step = 28;
  const clusterW = circleSize + Math.max(0, node.apps.length - 1) * step;
  const left = (size.w - clusterW) / 2;

  return (
    <div
      data-node-id={node.id}
      className={clsx(
        'group absolute select-none',
        dimmed && 'opacity-40',
        dragging ? 'z-30' : selected ? 'z-20' : 'z-10',
      )}
      style={{ left: node.x, top: node.y, width, height }}
      onPointerDown={(event) => onPointerDown(event, node)}
      onClick={(event) => {
        event.stopPropagation();
        onSelect(node);
      }}
      onDoubleClick={(event) => {
        event.stopPropagation();
        startEditing();
      }}
      role="button"
      tabIndex={0}
      aria-label={`${meta.menuLabel} node: ${node.label}`}
    >
      {meta.pill && (
        <span
          className="absolute left-1/2 -translate-x-1/2 rounded-full px-2 py-[2px] text-[9.5px] font-semibold tracking-[0.01em] shadow-pill"
          style={{
            top: anchorOffset(node) - PILL_OFFSET - 22 - 18 - 8,
            backgroundColor: meta.pill.bg,
            color: meta.pill.fg,
          }}
        >
          {meta.pill.text}
        </span>
      )}

      {/* icon cluster */}
      <div
        className={clsx(
          'absolute flex items-center justify-center rounded-full transition',
          selected && 'ring-4 ring-accent/15',
          connectTarget && 'ring-4 ring-emerald-400/40',
        )}
        style={{ left, top: anchorOffset(node) - circleSize / 2, width: clusterW, height: circleSize }}
      >
        {node.apps.length === 0 ? (
          <span
            className="flex h-11 w-11 items-center justify-center rounded-full border-[2.5px] border-white bg-white text-ink-muted shadow-node"
            style={{ outline: '1.5px solid #E4E4EE' }}
          >
            <Glyph name="bolt" size={18} />
          </span>
        ) : (
          node.apps.map((app, index) => {
            const appMeta = APP_META[app];
            return (
              <span
                key={`${app}-${index}`}
                className="absolute flex items-center justify-center rounded-full border-[2.5px] border-white text-white shadow-node"
                style={{
                  width: circleSize,
                  height: circleSize,
                  left: index * step,
                  backgroundColor: appMeta.bg,
                  boxShadow: '0 3px 10px -2px rgba(18,18,36,0.35), 0 0 0 2.5px #fff',
                  borderColor: 'transparent',
                }}
                title={appMeta.name}
              >
                <Glyph name={appMeta.glyph} size={21} strokeWidth={2} />
              </span>
            );
          })
        )}
      </div>

      {/* label */}
      <div
        className="absolute left-0 px-2 text-center text-[11px] font-medium leading-[15px] text-[#6B6B7A]"
        style={{ top: anchorOffset(node) + circleSize / 2 + 10, width }}
      >
        {editing ? (
          <input
            ref={inputRef}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={commit}
            onPointerDown={(event) => event.stopPropagation()}
            onKeyDown={(event) => {
              if (event.key === 'Enter') commit();
              if (event.key === 'Escape') {
                setDraft(node.label);
                setEditing(false);
              }
              event.stopPropagation();
            }}
            className="w-full rounded-md border border-accent/40 bg-white px-1.5 py-0.5 text-center text-[11px] font-medium text-ink outline-none ring-2 ring-accent/10"
          />
        ) : (
          highlightLabel(node.label)
        )}
      </div>

      {hasOpenComment && (
        <span className="absolute -left-2 top-0 flex h-5 min-w-5 items-center justify-center rounded-full bg-white px-1 text-[9.5px] font-bold text-rose-500 shadow-node ring-1 ring-rose-100">
          {commentCount > 1 ? commentCount : '•'}
        </span>
      )}

      {/* selection outline */}
      <div
        className={clsx(
          'pointer-events-none absolute rounded-[14px] border transition',
          selected ? 'border-accent/60 bg-accent/[0.035]' : 'border-transparent',
          connectTarget && 'border-emerald-400 bg-emerald-400/[0.06]',
        )}
        style={{ left: -6, top: anchorOffset(node) - circleSize / 2 - 6, width: width + 12, height: circleSize + 12 }}
      />

      {/* connection handles */}
      <button
        type="button"
        tabIndex={-1}
        title="Drag to connect"
        onPointerDown={(event) => onStartConnect(event, node)}
        className={clsx(
          'absolute flex h-[15px] w-[15px] cursor-crosshair items-center justify-center rounded-full border-2 border-white bg-accent shadow-node transition',
          connecting ? 'opacity-100' : 'opacity-0 group-hover:opacity-100',
        )}
        style={{ left: width - 7, top: anchorOffset(node) - 7.5 }}
      />
      <span
        className="pointer-events-none absolute h-[9px] w-[9px] rounded-full border-2 border-white bg-[#C4C4D2] opacity-0 transition group-hover:opacity-100"
        style={{ left: -4.5, top: anchorOffset(node) - 4.5 }}
      />

      {/* add-after affordance */}
      {!readOnly && (
        <button
          type="button"
          tabIndex={-1}
          title="Add step after this node"
          onClick={(event) => {
            event.stopPropagation();
            onAddAfter(node);
          }}
          className="absolute z-40 flex h-[20px] w-[20px] items-center justify-center rounded-full border border-line bg-white text-ink-muted opacity-0 shadow-node transition hover:border-accent/40 hover:text-accent group-hover:opacity-100"
          style={{ left: width / 2 - 10, top: anchorOffset(node) + circleSize / 2 + 26 + (lines - 1) * 15 }}
        >
          <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
            <path d="M12 5v14M5 12h14" />
          </svg>
        </button>
      )}

      {dragging && <span className="sr-only">Dragging {node.label}</span>}
    </div>
  );
});


