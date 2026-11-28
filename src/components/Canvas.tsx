import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Clock,
  Command,
  Lock,
  Maximize2,
  Minus,
  MousePointer2,
  Move,
  Plus,
  Redo2,
  RotateCcw,
  Scan,
  Undo2,
} from 'lucide-react';
import clsx from 'clsx';
import type { AppKey, FlowEdge, FlowNode, NodeKind } from '../types/workflow';
import { useWorkflowStore, isViewingHistory, latestVersionOf } from '../store/workflowStore';
import { ADD_NODE_ORDER, APP_META, NODE_KINDS } from '../lib/catalog';
import {
  edgeGeometry,
  findFreePosition,
  nodeSize,
  outAnchor,
  snapshotBounds,
} from '../lib/graph';
import { canEdit, roleFor } from '../lib/permissions';
import { NodeCard } from './Node';
import { Glyph } from './ui/Bits';
import { Menu } from './ui/Menu';
import { PresenceCursors } from './PresenceCursors';
import { MiniMap } from './MiniMap';
import { CommentsPanel } from './CommentsPanel';
import { ActivityFeed } from './ActivityFeed';
import { VersionStack } from './VersionStack';

interface Viewport {
  x: number;
  y: number;
  zoom: number;
}

const MIN_ZOOM = 0.3;
const MAX_ZOOM = 2.2;

type Interaction =
  | { type: 'none' }
  | { type: 'pan'; startX: number; startY: number; originX: number; originY: number }
  | {
      type: 'node';
      nodeId: string;
      startX: number;
      startY: number;
      originX: number;
      originY: number;
      moved: boolean;
    }
  | { type: 'connect'; sourceId: string; x: number; y: number; hoverId: string | null };

interface CanvasProps {
  workflowId: string;
}

export function Canvas({ workflowId }: CanvasProps) {
  const workflow = useWorkflowStore((s) => s.workflows.find((w) => w.id === workflowId) ?? null);
  const users = useWorkflowStore((s) => s.users);
  const currentUser = useWorkflowStore((s) => s.currentUser);
  const activeVersionId = useWorkflowStore((s) => s.activeVersionId);
  const selectedNodeId = useWorkflowStore((s) => s.selectedNodeId);
  const selectedEdgeId = useWorkflowStore((s) => s.selectedEdgeId);
  const liveCursorEnabled = useWorkflowStore((s) => s.liveCursorEnabled);
  const commentsOpen = useWorkflowStore((s) => s.commentsOpen);
  const activityOpen = useWorkflowStore((s) => s.activityOpen);

  const selectNode = useWorkflowStore((s) => s.selectNode);
  const setSelectedEdge = useWorkflowStore((s) => s.setSelectedEdge);
  const moveNode = useWorkflowStore((s) => s.moveNode);
  const addNode = useWorkflowStore((s) => s.addNode);
  const addEdge = useWorkflowStore((s) => s.addEdge);
  const deleteEdge = useWorkflowStore((s) => s.deleteEdge);
  const deleteNode = useWorkflowStore((s) => s.deleteNode);
  const duplicateNode = useWorkflowStore((s) => s.duplicateNode);
  const updateNode = useWorkflowStore((s) => s.updateNode);
  const setCommentsOpen = useWorkflowStore((s) => s.setCommentsOpen);
  const setActivityOpen = useWorkflowStore((s) => s.setActivityOpen);
  const setVersionsOpen = useWorkflowStore((s) => s.setVersionsOpen);
  const setLiveCursorEnabled = useWorkflowStore((s) => s.setLiveCursorEnabled);
  const viewVersion = useWorkflowStore((s) => s.viewVersion);
  const pushToast = useWorkflowStore((s) => s.pushToast);

  const containerRef = useRef<HTMLDivElement>(null);
  const [viewport, setViewport] = useState<Viewport>({ x: 80, y: 120, zoom: 1 });
  const [interaction, setInteraction] = useState<Interaction>({ type: 'none' });
  const [spaceDown, setSpaceDown] = useState(false);
  const [handTool, setHandTool] = useState(false);
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [connectFrom, setConnectFrom] = useState<string | null>(null);
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [undoStack, setUndoStack] = useState<{ nodes: FlowNode[]; edges: FlowEdge[] }[]>([]);
  const [redoStack, setRedoStack] = useState<{ nodes: FlowNode[]; edges: FlowEdge[] }[]>([]);
  const [cursor, setCursor] = useState({ x: 0, y: 0 });


  const history = workflow ? isViewingHistory(workflow, activeVersionId) : false;
  const viewedVersion = workflow?.versions.find((v) => v.id === activeVersionId) ?? (workflow ? latestVersionOf(workflow) : null);
  const snapshot = history && viewedVersion ? viewedVersion.snapshot : workflow?.draft ?? { nodes: [], edges: [] };
  const role = workflow ? roleFor(workflow, currentUser.id) : null;
  const editable = canEdit(role) && !history;

  const commentsByNode = useMemo(() => {
    const map: Record<string, number> = {};
    for (const thread of workflow?.comments ?? []) {
      if (!thread.resolved) map[thread.nodeId] = (map[thread.nodeId] ?? 0) + 1;
    }
    return map;
  }, [workflow?.comments]);

  const pushHistory = useCallback(() => {
    const state = useWorkflowStore.getState();
    const wf = state.workflows.find((w) => w.id === workflowId);
    if (!wf) return;
    setUndoStack((stack) => [...stack.slice(-30), { nodes: wf.draft.nodes.map((n) => ({ ...n })), edges: wf.draft.edges.map((e) => ({ ...e })) }]);
    setRedoStack([]);
  }, [workflowId]);

  const applySnapshot = useCallback(
    (next: { nodes: FlowNode[]; edges: FlowEdge[] }) => {
      useWorkflowStore.setState((state) => ({
        workflows: state.workflows.map((w) =>
          w.id === workflowId
            ? { ...w, draft: { nodes: next.nodes.map((n) => ({ ...n })), edges: next.edges.map((e) => ({ ...e })) } }
            : w,
        ),
      }));
    },
    [workflowId],
  );

  const undo = useCallback(() => {
    if (!editable) return;
    setUndoStack((stack) => {
      if (stack.length === 0) return stack;
      const state = useWorkflowStore.getState();
      const wf = state.workflows.find((w) => w.id === workflowId);
      if (wf) setRedoStack((r) => [...r.slice(-30), { nodes: wf.draft.nodes.map((n) => ({ ...n })), edges: wf.draft.edges.map((e) => ({ ...e })) }]);
      const previous = stack[stack.length - 1];
      applySnapshot(previous);
      return stack.slice(0, -1);
    });
  }, [applySnapshot, editable, workflowId]);

  const redo = useCallback(() => {
    if (!editable) return;
    setRedoStack((stack) => {
      if (stack.length === 0) return stack;
      const state = useWorkflowStore.getState();
      const wf = state.workflows.find((w) => w.id === workflowId);
      if (wf) setUndoStack((u) => [...u.slice(-30), { nodes: wf.draft.nodes.map((n) => ({ ...n })), edges: wf.draft.edges.map((e) => ({ ...e })) }]);
      const next = stack[stack.length - 1];
      applySnapshot(next);
      return stack.slice(0, -1);
    });
  }, [applySnapshot, editable, workflowId]);

  const fitToView = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const bounds = snapshotBounds(snapshot);
    if (snapshot.nodes.length === 0) {
      setViewport({ x: 120, y: 160, zoom: 1 });
      return;
    }
    const padding = 80;
    const panelWidth = selectedNodeId ? 344 : 340;
    const usableWidth = Math.max(320, el.clientWidth - panelWidth);
    const zoom = Math.min(
      MAX_ZOOM,
      Math.max(MIN_ZOOM, Math.min((usableWidth - padding) / Math.max(1, bounds.width), (el.clientHeight - padding * 2 - 90) / Math.max(1, bounds.height), 1.05)),
    );
    setViewport({
      zoom,
      x: (usableWidth - bounds.width * zoom) / 2 - bounds.minX * zoom,
      y: (el.clientHeight - 70 - bounds.height * zoom) / 2 - bounds.minY * zoom,
    });
  }, [snapshot, selectedNodeId]);

  // Initial fit when the workflow changes
  useEffect(() => {
    const id = window.setTimeout(() => fitToView(), 60);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workflowId]);

  const toCanvas = useCallback(
    (clientX: number, clientY: number) => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return { x: 0, y: 0 };
      return { x: (clientX - rect.left - viewport.x) / viewport.zoom, y: (clientY - rect.top - viewport.y) / viewport.zoom };
    },
    [viewport],
  );

  // Wheel: ctrl/meta → zoom, otherwise scroll pan.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = el.getBoundingClientRect();
      const isZoom = event.ctrlKey || event.metaKey;
      if (isZoom) {
        const factor = Math.exp(-event.deltaY * 0.0015);
        setViewport((v) => {
          const nextZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, v.zoom * factor));
          const px = event.clientX - rect.left;
          const py = event.clientY - rect.top;
          const wx = (px - v.x) / v.zoom;
          const wy = (py - v.y) / v.zoom;
          return { zoom: nextZoom, x: px - wx * nextZoom, y: py - wy * nextZoom };
        });
      } else {
        setViewport((v) => ({ ...v, x: v.x - event.deltaX, y: v.y - event.deltaY }));
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  const zoomBy = useCallback((factor: number) => {
    const el = containerRef.current;
    if (!el) return;
    setViewport((v) => {
      const nextZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, v.zoom * factor));
      const px = el.clientWidth / 2;
      const py = el.clientHeight / 2;
      const wx = (px - v.x) / v.zoom;
      const wy = (py - v.y) / v.zoom;
      return { zoom: nextZoom, x: px - wx * nextZoom, y: py - wy * nextZoom };
    });
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    // Only treat real text entry as "typing" so shortcuts still fire after clicking a toolbar button.
    const isTypingTarget = (target: EventTarget | null) => {
      const el = target as HTMLElement | null;
      if (!el) return false;
      const tag = el.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTypingTarget(event.target)) return;
      if (event.code === 'Space' && !event.repeat) {
        setSpaceDown(true);
        event.preventDefault();
        return;
      }
      const mod = event.ctrlKey || event.metaKey;
      if (mod && event.key.toLowerCase() === 'z' && !event.shiftKey) {
        event.preventDefault();
        undo();
        return;
      }
      if (mod && (event.key.toLowerCase() === 'y' || (event.key.toLowerCase() === 'z' && event.shiftKey))) {
        event.preventDefault();
        redo();
        return;
      }
      if (mod && event.key.toLowerCase() === 'd') {
        if (selectedNodeId) {
          event.preventDefault();
          duplicateNode(selectedNodeId);
        } else if (selectedEdgeId) {
          event.preventDefault();
          const edge = snapshot.edges.find((e) => e.id === selectedEdgeId);
          if (edge) addEdge(edge.source, edge.target, edge.label);
        }
        return;
      }
      if ((event.key === 'Delete' || event.key === 'Backspace') && !mod) {
        if (selectedEdgeId) {
          event.preventDefault();
          deleteEdge(selectedEdgeId);
        } else if (selectedNodeId) {
          event.preventDefault();
          deleteNode(selectedNodeId);
        }
        return;
      }
      if (event.key === 'Escape') {
        setSelectedEdge(null);
        selectNode(null);
        setConnectFrom(null);
        setInteraction({ type: 'none' });
        return;
      }
      if (event.key === '+' || event.key === '=') {
        event.preventDefault();
        zoomBy(1.15);
      }
      if (event.key === '-') {
        event.preventDefault();
        zoomBy(1 / 1.15);
      }
      if (event.key === '0') {
        event.preventDefault();
        fitToView();
      }
      if (!mod && event.key.toLowerCase() === 'v') selectNode(null);
      if (!mod && event.key.toLowerCase() === 'h') setHandTool((v) => !v);
      if (!mod && event.key.toLowerCase() === 'n') setAddMenuOpen(true);
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code === 'Space') setSpaceDown(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [addEdge, deleteEdge, deleteNode, duplicateNode, fitToView, redo, selectNode, selectedEdgeId, selectedNodeId, setSelectedEdge, snapshot.edges, undo, zoomBy]);

  // Pointer handlers
  const beginPan = (event: React.PointerEvent) => {
    (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
    setInteraction({ type: 'pan', startX: event.clientX, startY: event.clientY, originX: viewport.x, originY: viewport.y });
  };

  const onCanvasPointerDown = (event: React.PointerEvent) => {
    if (event.button === 1 || spaceDown || handTool) {
      event.preventDefault();
      beginPan(event);
      return;
    }
    if (event.button !== 0) return;
    selectNode(null);
    setSelectedEdge(null);
    setAddMenuOpen(false);
    beginPan(event);
  };

  const onNodePointerDown = (event: React.PointerEvent, node: FlowNode) => {
    if (event.button !== 0) return;
    if (spaceDown || handTool) return;
    event.stopPropagation();
    if (connectFrom) {
      if (connectFrom !== node.id) {
        addEdge(connectFrom, node.id);
      }
      setConnectFrom(null);
      setInteraction({ type: 'none' });
      return;
    }
    selectNode(node.id);
    if (!editable) return;
    pushHistory();
    setInteraction({
      type: 'node',
      nodeId: node.id,
      startX: event.clientX,
      startY: event.clientY,
      originX: node.x,
      originY: node.y,
      moved: false,
    });
  };

  const onStartConnect = (event: React.PointerEvent, node: FlowNode) => {
    event.stopPropagation();
    event.preventDefault();
    if (!editable) return;
    const point = toCanvas(event.clientX, event.clientY);
    setConnectFrom(node.id);
    setInteraction({ type: 'connect', sourceId: node.id, x: point.x, y: point.y, hoverId: null });
  };

  useEffect(() => {
    if (interaction.type === 'none') return;
    const onMove = (event: PointerEvent) => {
      if (interaction.type === 'pan') {
        setViewport((v) => ({
          ...v,
          x: interaction.originX + (event.clientX - interaction.startX),
          y: interaction.originY + (event.clientY - interaction.startY),
        }));
      } else if (interaction.type === 'node') {
        const dx = (event.clientX - interaction.startX) / viewport.zoom;
        const dy = (event.clientY - interaction.startY) / viewport.zoom;
        if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
          moveNode(interaction.nodeId, interaction.originX + dx, interaction.originY + dy);
          setInteraction({ ...interaction, moved: true });
        }
      } else if (interaction.type === 'connect') {
        const point = toCanvas(event.clientX, event.clientY);
        const target = document.elementFromPoint(event.clientX, event.clientY);
        const nodeEl = target?.closest('[data-node-id]') as HTMLElement | null;
        const hover = nodeEl?.dataset.nodeId ?? null;
        setInteraction({ ...interaction, x: point.x, y: point.y, hoverId: hover });
        setHoverId(hover);
      }
    };
    const onUp = () => {
      if (interaction.type === 'connect') {
        if (interaction.hoverId && interaction.hoverId !== interaction.sourceId) {
          addEdge(interaction.sourceId, interaction.hoverId);
        }
        setConnectFrom(null);
        setHoverId(null);
      }
      setInteraction({ type: 'none' });
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [interaction, viewport.zoom, moveNode, addEdge, toCanvas]);

  const addStep = (kind: NodeKind, position?: { x: number; y: number }) => {
    if (!editable) {
      pushToast({ title: history ? 'This version is read-only' : "You're a viewer", tone: 'error' });
      return;
    }
    if (position) pushHistory();
    const nodeId = addNode(kind, position ? { x: position.x, y: position.y } : undefined);
    if (nodeId && !position) {
      // center the new node in the viewport when added from the toolbar
      const node = useWorkflowStore.getState().workflows.find((w) => w.id === workflowId)?.draft.nodes.find((n) => n.id === nodeId);
      if (node && containerRef.current) {
        const el = containerRef.current;
        const screenX = node.x * viewport.zoom + viewport.x;
        const screenY = node.y * viewport.zoom + viewport.y;
        if (screenX < 40 || screenX > el.clientWidth - 240 || screenY < 40 || screenY > el.clientHeight - 200) {
          setViewport((v) => ({
            ...v,
            x: el.clientWidth / 2 - (node.x + nodeSize(node).w / 2) * v.zoom,
            y: el.clientHeight / 2 - (node.y + nodeSize(node).h / 2) * v.zoom,
          }));
        }
      }
    }
    setAddMenuOpen(false);
  };

  const addAfter = (node: FlowNode) => {
    if (!editable) {
      pushToast({ title: 'Read-only', description: 'Return to the current version to edit.', tone: 'error' });
      return;
    }
    pushHistory();
    const preferred = { x: node.x + nodeSize(node).w + 92, y: node.y };
    const pos = findFreePosition(snapshot, preferred);
    addNode('email', { x: pos.x, y: pos.y, connectFrom: node.id });
  };

  const onDoubleClickCanvas = (event: React.MouseEvent) => {
    if (!editable) return;
    if ((event.target as HTMLElement).closest('[data-node-id]')) return;
    const point = toCanvas(event.clientX, event.clientY);
    pushHistory();
    addNode('email', { x: point.x - 106, y: point.y - 45 });
  };

  const nodeMap = useMemo(() => {
    const map: Record<string, FlowNode> = {};
    snapshot.nodes.forEach((n) => {
      map[n.id] = n;
    });
    return map;
  }, [snapshot.nodes]);

  const selectedNode = selectedNodeId ? nodeMap[selectedNodeId] : undefined;
  const selectedEdge = selectedEdgeId ? snapshot.edges.find((e) => e.id === selectedEdgeId) : undefined;

  // Render guards live below the hooks so hook order stays stable.
  if (!workflow) return null;

  const midPoint = (() => {
    if (interaction.type === 'connect') {
      return { x: interaction.x, y: interaction.y };
    }
    return null;
  })();

  const connectSourceNode = connectFrom ? nodeMap[connectFrom] : undefined;

  const cursorClass = interaction.type === 'pan'
    ? 'cursor-grabbing'
    : handTool || spaceDown
      ? 'cursor-grab'
      : 'cursor-default';

  return (
    <div className="relative flex-1 overflow-hidden">
      <div className="absolute inset-0 flex">
        <div
          ref={containerRef}
          className={clsx('relative flex-1 overflow-hidden canvas-dots', cursorClass)}
          onPointerDown={onCanvasPointerDown}
          onPointerMove={(event) => {
            const rect = containerRef.current?.getBoundingClientRect();
            if (rect) setCursor({ x: event.clientX - rect.left, y: event.clientY - rect.top });
          }}
          onDoubleClick={onDoubleClickCanvas}
          onDragOver={(event) => {
            if (event.dataTransfer.types.includes('application/x-flow-node')) {
              event.preventDefault();
              event.dataTransfer.dropEffect = 'copy';
            }
          }}
          onDrop={(event) => {
            const kind = event.dataTransfer.getData('application/x-flow-node') as NodeKind;
            if (!kind) return;
            event.preventDefault();
            if (!editable) {
              pushToast({ title: 'Read-only', description: 'Return to the current version to edit.', tone: 'error' });
              return;
            }
            const point = toCanvas(event.clientX, event.clientY);
            pushHistory();
            addNode(kind, { x: point.x - 106, y: point.y - 47, connectFrom: selectedNodeId ?? undefined });
          }}
          style={{ touchAction: 'none' }}
        >
          <div
            className="absolute left-0 top-0 origin-top-left"
            style={{ transform: `translate3d(${viewport.x}px, ${viewport.y}px, 0) scale(${viewport.zoom})` }}
          >
            {/* Edges */}
            <svg className="pointer-events-none absolute left-0 top-0 overflow-visible" width={1} height={1}>
              <defs>
                <marker id="flow-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 0 0 L 10 5 L 0 10 z" fill="#B9B9C6" />
                </marker>
              </defs>
              {snapshot.edges.map((edge) => {
                const source = nodeMap[edge.source];
                const target = nodeMap[edge.target];
                if (!source || !target) return null;
                const geometry = edgeGeometry(source, target);
                const isSelected = selectedEdgeId === edge.id;
                return (
                  <g key={edge.id}>
                    <path
                      d={geometry.path}
                      fill="none"
                      stroke="transparent"
                      strokeWidth={16}
                      className="pointer-events-auto cursor-pointer"
                      onPointerDown={(event) => {
                        event.stopPropagation();
                        setSelectedEdge(edge.id);
                      }}
                    />
                    <path
                      d={geometry.path}
                      fill="none"
                      stroke={isSelected ? '#4F46E5' : '#C9C9D4'}
                      strokeWidth={isSelected ? 2.2 : 1.6}
                      strokeLinecap="round"
                      className="pointer-events-none transition-[stroke]"
                    />
                    {edge.label && (
                      <g className="pointer-events-none">
                        <rect
                          x={geometry.mid.x - Math.max(28, edge.label.length * 3.4 + 10)}
                          y={geometry.mid.y - 19}
                          width={Math.max(56, edge.label.length * 6.8 + 20)}
                          height={18}
                          rx={9}
                          fill="#FFFFFF"
                          stroke="#E7E7EF"
                        />
                        <text
                          x={geometry.mid.x}
                          y={geometry.mid.y - 6.2}
                          textAnchor="middle"
                          fontSize={9.5}
                          fontWeight={600}
                          fill="#8D8D9C"
                          style={{ fontFamily: 'Inter Variable, Inter, sans-serif' }}
                        >
                          {edge.label}
                        </text>
                      </g>
                    )}
                    {isSelected && (
                      <g
                        className="pointer-events-auto cursor-pointer"
                        transform={`translate(${geometry.mid.x}, ${geometry.mid.y + 12})`}
                        onPointerDown={(event) => {
                          event.stopPropagation();
                          deleteEdge(edge.id);
                        }}
                      >
                        <circle r="10" fill="#FFFFFF" stroke="#F1D5D8" />
                        <path d="M -3.2 -3.2 L 3.2 3.2 M 3.2 -3.2 L -3.2 3.2" stroke="#EF4444" strokeWidth="1.8" strokeLinecap="round" />
                        <title>Remove connection</title>
                      </g>
                    )}
                  </g>
                );
              })}
              {connectSourceNode && midPoint && (
                <path
                  d={`M ${outAnchor(connectSourceNode).x} ${outAnchor(connectSourceNode).y} C ${outAnchor(connectSourceNode).x + 60} ${outAnchor(connectSourceNode).y}, ${midPoint.x - 60} ${midPoint.y}, ${midPoint.x} ${midPoint.y}`}
                  fill="none"
                  stroke="#4F46E5"
                  strokeWidth={2}
                  strokeDasharray="6 5"
                  strokeLinecap="round"
                />
              )}
              {connectSourceNode && midPoint && (
                <circle cx={midPoint.x} cy={midPoint.y} r={5} fill="#4F46E5" stroke="#fff" strokeWidth={2} />
              )}
            </svg>

            {/* Nodes */}
            {snapshot.nodes.map((node) => (
              <NodeCard
                key={node.id}
                node={node}
                selected={node.id === selectedNodeId}
                dimmed={Boolean(connectFrom && connectFrom !== node.id && hoverId !== node.id && interaction.type === 'connect')}
                readOnly={!editable}
                commentCount={commentsByNode[node.id] ?? 0}
                hasOpenComment={Boolean(commentsByNode[node.id])}
                dragging={interaction.type === 'node' && interaction.nodeId === node.id && interaction.moved}
                connecting={Boolean(connectFrom)}
                connectTarget={hoverId === node.id && connectFrom !== node.id}
                onPointerDown={onNodePointerDown}
                onSelect={(n) => selectNode(n.id)}
                onStartConnect={onStartConnect}
                onAddAfter={addAfter}
                onRename={(target, label) => {
                  pushHistory();
                  updateNode(target.id, { label });
                }}
              />
            ))}
          </div>

          {snapshot.nodes.length === 0 && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="pointer-events-auto flex flex-col items-center gap-3 rounded-3xl border border-dashed border-line bg-white/80 px-10 py-9 text-center backdrop-blur">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-accent-soft text-accent">
                  <Plus size={20} />
                </span>
                <div>
                  <p className="text-[14px] font-semibold text-ink">This canvas is empty</p>
                  <p className="mt-1 text-[12px] text-ink-muted">Add your first step or double-click anywhere.</p>
                </div>
                <div className="flex flex-wrap justify-center gap-1.5">
                  {(['start', 'api', 'email'] as NodeKind[]).map((kind) => (
                    <button key={kind} type="button" className="ghost-btn h-8 px-2.5 text-[12px]" onClick={() => addStep(kind)}>
                      {NODE_KINDS[kind].menuLabel}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          <PresenceCursors workflow={workflow} users={users} viewport={viewport} active={liveCursorEnabled && !commentsOpen && !activityOpen} />

          {/* Context toolbar for selected node / edge */}
          {selectedNode && (
            <div
              className="pointer-events-auto absolute z-40 flex items-center gap-1 rounded-xl border border-line bg-white/95 p-1 shadow-float backdrop-blur animate-popIn"
              style={{
                left: selectedNode.x * viewport.zoom + viewport.x + (nodeSize(selectedNode).w * viewport.zoom) / 2,
                top: selectedNode.y * viewport.zoom + viewport.y - 52,
                transform: 'translateX(-50%)',
              }}
            >
              {selectedNode && editable && (
                <>
                  <button type="button" className="icon-btn h-7 w-7" title="Duplicate (Ctrl+D)" onClick={() => duplicateNode(selectedNode.id)}>
                    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                      <rect x="9" y="9" width="11" height="11" rx="2" />
                      <path d="M5 15V5a1 1 0 0 1 1-1h9" />
                    </svg>
                  </button>
                  <button type="button" className="icon-btn h-7 w-7" title="Delete (Del)" onClick={() => deleteNode(selectedNode.id)}>
                    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13" />
                    </svg>
                  </button>
                  <span className="mx-0.5 h-4 w-px bg-line" />
                </>
              )}
              <button
                type="button"
                className="icon-btn h-7 w-7"
                title="Comments"
                onClick={() => {
                  if (selectedNode) setCommentsOpen(true, workflow.comments.find((c) => c.nodeId === selectedNode.id)?.id ?? null);
                }}
              >
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M20 12a7 7 0 0 1-7 7H8l-4 3V12a7 7 0 0 1 7-7h2a7 7 0 0 1 7 7Z" />
                </svg>
              </button>
            </div>
          )}

          {selectedEdge && (
            <div className="absolute bottom-[130px] left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 rounded-xl border border-line bg-white/95 px-2 py-1.5 shadow-float backdrop-blur">
              <span className="pl-1 text-[11.5px] font-medium text-ink-muted">Connection selected</span>
              <button type="button" className="rounded-lg bg-rose-50 px-2 py-1 text-[11.5px] font-semibold text-rose-500 hover:bg-rose-100" onClick={() => deleteEdge(selectedEdge.id)}>
                Delete
              </button>
            </div>
          )}

          {/* Floating side panels */}
          <CommentsPanel workflow={workflow} />
          <ActivityFeed workflow={workflow} />
        </div>
      </div>

      {/* Top overlay: activity / presence indicators */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-30 flex items-start justify-between p-3.5">
        <div className="pointer-events-auto flex items-center gap-2">
          {history && (
            <div className="flex items-center gap-2 rounded-xl border border-amber-200/70 bg-amber-50/95 px-3 py-1.5 text-[12px] font-medium text-amber-700 shadow-pill backdrop-blur animate-popIn">
              <Clock size={13} />
              Viewing Version {viewedVersion?.number} · read-only
              <button
                type="button"
                onClick={() => viewVersion(null)}
                className="ml-1 rounded-lg bg-white px-2 py-0.5 text-[11.5px] font-semibold text-amber-700 shadow-pill transition hover:bg-amber-100"
              >
                Go to current version →
              </button>
            </div>
          )}
          {!editable && !history && (
            <div className="flex items-center gap-1.5 rounded-xl border border-line bg-white/90 px-3 py-1.5 text-[12px] font-medium text-ink-muted shadow-pill backdrop-blur">
              <Lock size={12} /> View-only access
            </div>
          )}
        </div>
        <div className="pointer-events-auto flex items-center gap-1.5">
          {history && (
            <button
              type="button"
              onClick={() => setVersionsOpen(true)}
              className="ghost-btn h-8 px-2.5 text-[12px]"
              title="Restore this version"
            >
              <RotateCcw size={13} /> Restore
            </button>
          )}
          <button
            type="button"
            onClick={() => setActivityOpen(!activityOpen)}
            className={clsx('ghost-btn h-8 px-2.5 text-[12px]', activityOpen && 'border-accent/40 bg-accent-soft/50 text-accent')}
          >
            Activity
            <span className="rounded-full bg-panel px-1.5 text-[10px] font-semibold text-ink-muted">{workflow.activity.length}</span>
          </button>
          <button
            type="button"
            onClick={() => setLiveCursorEnabled(!liveCursorEnabled)}
            className={clsx('ghost-btn h-8 px-2.5 text-[12px]', liveCursorEnabled && 'border-emerald-200 bg-emerald-50/70 text-emerald-700')}
            title="Toggle live cursors"
          >
            <span className={clsx('h-1.5 w-1.5 rounded-full', liveCursorEnabled ? 'bg-emerald-500' : 'bg-ink-faint')} />
            Live
          </button>
        </div>
      </div>

      {/* Add-step button + menu */}
      <div className="absolute bottom-4 left-4 z-40 flex flex-col items-start gap-2">
        <Menu
          align="left"
          width={248}
          open={addMenuOpen}
          onOpenChange={setAddMenuOpen}
          trigger={({ toggle, open }) => (
            <button
              type="button"
              onClick={toggle}
              disabled={!editable}
              className={clsx(
                'flex h-11 items-center gap-2 rounded-2xl bg-white px-3.5 text-[13px] font-semibold shadow-float transition',
                editable ? 'text-ink hover:-translate-y-0.5' : 'cursor-not-allowed text-ink-faint',
                open && 'ring-2 ring-accent/30',
              )}
              title={editable ? 'Add a step (N)' : 'Read-only'}
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-accent text-white">
                <Plus size={14} strokeWidth={2.6} />
              </span>
              Add step
            </button>
          )}
        >
          {({ close }) => (
            <div className="grid gap-0.5">
              <p className="px-2.5 pb-1 pt-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-faint">Steps</p>
              {ADD_NODE_ORDER.map((kind) => {
                const meta = NODE_KINDS[kind];
                return (
                  <button
                    key={kind}
                    type="button"
                    draggable
                    onDragStart={(event) => {
                      event.dataTransfer.setData('application/x-flow-node', kind);
                      event.dataTransfer.effectAllowed = 'copy';
                    }}
                    className="menu-item cursor-grab active:cursor-grabbing"
                    onClick={() => {
                      addStep(kind);
                      close();
                    }}
                  >
                    <NodeKindIcon kind={kind} />
                    <span className="flex-1">
                      <span className="block text-[12.5px] font-semibold text-ink">{meta.menuLabel}</span>
                      <span className="block text-[10.5px] text-ink-faint">{meta.menuHint}</span>
                    </span>
                  </button>
                );
              })}
              <div className="mt-1 border-t border-line pt-1">
                <p className="px-2.5 py-1 text-[10.5px] leading-4 text-ink-faint">
                  Drag from a node edge to connect · double-click canvas to add
                </p>
              </div>
            </div>
          )}
        </Menu>
        <div className="flex items-center gap-1.5 rounded-2xl bg-white/95 p-1 shadow-float backdrop-blur">
          <Menu
            align="left"
            width={286}
            trigger={({ toggle, open }) => (
              <button type="button" onClick={toggle} className={clsx('icon-btn h-7 w-7', open && 'bg-panel text-ink')} title="Keyboard shortcuts">
                <Command size={14} />
              </button>
            )}
          >
            {() => (
              <div className="p-1.5">
                <p className="label-caps px-1 pb-1.5">Shortcuts</p>
                {[
                  ['Select / hand tool', 'V / H'],
                  ['Pan canvas', 'Space + drag'],
                  ['Zoom', '⌘ + scroll'],
                  ['Zoom in / out', '+ / −'],
                  ['Fit to view', '0'],
                  ['Add step', 'N'],
                  ['Duplicate node', '⌘ + D'],
                  ['Delete selection', 'Del'],
                  ['Undo / redo', '⌘ Z / ⌘ ⇧ Z'],
                  ['Edit node label', 'Double-click'],
                ].map(([label, keys]) => (
                  <div key={label} className="flex items-center justify-between rounded-lg px-1.5 py-1 text-[11.5px] text-ink-soft hover:bg-panel">
                    <span>{label}</span>
                    <kbd className="rounded border border-line bg-panel px-1.5 py-[1px] text-[10px] font-medium text-ink-muted">{keys}</kbd>
                  </div>
                ))}
              </div>
            )}
          </Menu>
          <span className="mx-0.5 h-4 w-px bg-line" />
          <button type="button" className="icon-btn h-7 w-7" onClick={() => zoomBy(1 / 1.15)} title="Zoom out (-)">
            <Minus size={14} />
          </button>
          <button
            type="button"
            onClick={() => setViewport((v) => ({ ...v, zoom: 1 }))}
            className="min-w-[46px] rounded-lg px-1 text-[12px] font-semibold tabular-nums text-ink-soft hover:bg-panel"
            title="Reset zoom to 100%"
          >
            {Math.round(viewport.zoom * 100)}%
          </button>
          <button type="button" className="icon-btn h-7 w-7" onClick={() => zoomBy(1.15)} title="Zoom in (+)">
            <Plus size={14} />
          </button>
          <span className="mx-0.5 h-4 w-px bg-line" />
          <button type="button" className="icon-btn h-7 w-7" onClick={fitToView} title="Fit to view (0)">
            <Scan size={14} />
          </button>
        </div>
        <div className="flex items-center gap-1.5 rounded-2xl bg-white/95 p-1 shadow-float backdrop-blur">
          <button
            type="button"
            onClick={() => setHandTool(false)}
            className={clsx('icon-btn h-7 w-7', !handTool ? 'bg-accent-soft text-accent' : '')}
            title="Select tool (V)"
          >
            <MousePointer2 size={14} />
          </button>
          <button
            type="button"
            onClick={() => setHandTool(true)}
            className={clsx('icon-btn h-7 w-7', handTool ? 'bg-accent-soft text-accent' : '')}
            title="Hand tool (H) — hold Space to pan"
          >
            <Move size={14} />
          </button>
          <span className="mx-0.5 h-4 w-px bg-line" />
          <button type="button" className="icon-btn h-7 w-7" onClick={undo} disabled={!editable || undoStack.length === 0} title="Undo (Ctrl+Z)">
            <Undo2 size={14} />
          </button>
          <button type="button" className="icon-btn h-7 w-7" onClick={redo} disabled={!editable || redoStack.length === 0} title="Redo (Ctrl+Shift+Z)">
            <Redo2 size={14} />
          </button>
          <button type="button" className="icon-btn h-7 w-7" onClick={fitToView} title="Fit to view">
            <Maximize2 size={14} />
          </button>
        </div>
      </div>

      {/* Minimap */}
      <div className="absolute bottom-4 right-4 z-30 hidden lg:block">
        <MiniMap snapshot={snapshot} viewport={viewport} containerRef={containerRef} onJump={(x, y) => setViewport((v) => ({ ...v, x, y }))} />
      </div>

      {/* Version timeline */}
      <div className="absolute bottom-4 left-1/2 z-30 -translate-x-1/2">
        <VersionStack workflow={workflow} editable={editable} />
      </div>

      {/* FAB: restore / current version */}
      {history && (
        <div className="absolute bottom-[92px] left-1/2 z-30 -translate-x-1/2">
          <button type="button" className="primary-btn h-9 gap-1.5 px-3.5 text-[12px]" onClick={() => viewVersion(null)}>
            <RotateCcw size={13} /> Back to current version
          </button>
        </div>
      )}

      {/* hint */}
      <div className="pointer-events-none absolute left-1/2 top-4 hidden -translate-x-1/2 items-center gap-2 rounded-full bg-white/70 px-3 py-1 text-[10.5px] font-medium text-ink-faint shadow-pill backdrop-blur xl:flex">
        <span>Drag to move</span>
        <span className="h-1 w-1 rounded-full bg-ink-faint/60" />
        <span>Scroll to pan</span>
        <span className="h-1 w-1 rounded-full bg-ink-faint/60" />
        <span>⌘ + scroll to zoom</span>
        <span className="h-1 w-1 rounded-full bg-ink-faint/60" />
        <span>Double-click to edit</span>
      </div>

      <span className="pointer-events-none absolute bottom-1.5 right-2 text-[9.5px] font-medium text-ink-faint/70">
        {cursor.x.toFixed(0)} · {cursor.y.toFixed(0)}
      </span>
    </div>
  );
}

function NodeKindIcon({ kind }: { kind: NodeKind }) {
  const meta = NODE_KINDS[kind];
  if (kind === 'start') {
    return (
      <span className="flex h-7 w-7 items-center justify-center rounded-[9px] border border-line bg-white text-ink-soft">
        <Glyph name="play" size={13} />
      </span>
    );
  }
  const apps: AppKey[] = meta.defaultApps.length ? meta.defaultApps : ['api'];
  return (
    <span className="relative flex h-7 w-9 items-center">
      {apps.map((app, index) => (
        <span
          key={app}
          className="absolute flex h-[22px] w-[22px] items-center justify-center rounded-full border-2 border-white text-white"
          style={{ left: index * 12, backgroundColor: APP_META[app].bg, zIndex: apps.length - index }}
        >
          <Glyph name={APP_META[app].glyph} size={11} strokeWidth={2.2} />
        </span>
      ))}
    </span>
  );
}
