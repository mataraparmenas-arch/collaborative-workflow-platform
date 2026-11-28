import { create } from 'zustand';
import type {
  ActivityKind,
  AppKey,
  CollaboratorRole,
  CommentThread,
  FlowNode,
  ImportedWorkflowData,
  NodeKind,
  Role,
  Snapshot,
  Toast,
  User,
  Version,
  ViewState,
  Workflow,
} from '../types/workflow';
import { createSeedUsers, createSeedWorkflows } from '../data/seed';
import { templateById } from '../data/templates';
import { NODE_KINDS } from '../lib/catalog';
import {
  cloneSnapshot,
  findFreePosition,
  nodeSize,
  remapSnapshot,
  snapshotsEqual,
  subsetSnapshot,
} from '../lib/graph';
import { shareId as makeShareId, uid } from '../lib/id';
import { canEdit, canManage, gradientFor, initialsFromName, isValidEmail, roleFor, userFromEmail, userFromName } from '../lib/permissions';
import { sanitizeSnapshot } from '../lib/versioning';
import { CURRENT_USER } from '../data/users';

const STORAGE_KEY = 'flow-platform:state:v1';

interface PersistedShape {
  users: User[];
  workflows: Workflow[];
}

function loadPersisted(): PersistedShape | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedShape>;
    if (!Array.isArray(parsed.workflows) || !Array.isArray(parsed.users)) return null;
    const workflows = parsed.workflows
      .filter((w): w is Workflow => Boolean(w && typeof w.id === 'string' && Array.isArray(w.versions)))
      .map((w) => ({
        ...w,
        collaborators: Array.isArray(w.collaborators) ? w.collaborators : [],
        comments: Array.isArray(w.comments) ? w.comments : [],
        activity: Array.isArray(w.activity) ? w.activity : [],
        starredBy: Array.isArray(w.starredBy) ? w.starredBy : [],
        draft: sanitizeSnapshot(w.draft ?? { nodes: [], edges: [] }),
        versions: w.versions.map((v) => ({ ...v, snapshot: sanitizeSnapshot(v.snapshot) })),
      }));
    const users = parsed.users.filter((u): u is User => Boolean(u && typeof u.id === 'string'));
    if (workflows.length === 0) return null;
    return { users, workflows };
  } catch {
    return null;
  }
}

const initial = loadPersisted();
const seededWorkflows = initial?.workflows ?? createSeedWorkflows();
const seededUsers = initial?.users ?? createSeedUsers();
const currentUser = seededUsers.find((u) => u.id === CURRENT_USER.id) ?? { ...CURRENT_USER };
if (!seededUsers.some((u) => u.id === currentUser.id)) seededUsers.unshift(currentUser);

export interface WorkflowState {
  users: User[];
  workflows: Workflow[];
  currentUser: User;
  view: ViewState;
  activeVersionId: string | null;
  selectedNodeId: string | null;
  selectedEdgeId: string | null;
  commentsOpen: boolean;
  activityOpen: boolean;
  versionsOpen: boolean;
  activeThreadId: string | null;
  toasts: Toast[];
  saveStatus: 'saved' | 'saving';
  lastSavedAt: number;
  simulateCollaborator: boolean;
  liveCursorEnabled: boolean;

  goDashboard: () => void;
  openWorkflow: (id: string, options?: { versionId?: string | null }) => void;
  createWorkflow: (input: { title?: string; templateId?: string; snapshot?: Snapshot }) => string;
  importWorkflow: (payload: ImportedWorkflowData) => string;
  duplicateWorkflow: (id: string) => string | null;
  renameWorkflow: (id: string, title: string) => void;
  updateDescription: (id: string, description: string) => void;
  deleteWorkflow: (id: string) => void;
  toggleStar: (id: string) => void;
  updateDraft: (mutator: (snapshot: Snapshot) => Snapshot, options?: { touch?: boolean }) => void;
  addNode: (
    kind: NodeKind,
    options?: {
      x?: number;
      y?: number;
      label?: string;
      apps?: AppKey[];
      actorId?: string;
      select?: boolean;
      connectFrom?: string;
    },
  ) => string | null;
  updateNode: (nodeId: string, patch: Partial<Pick<FlowNode, 'label' | 'apps' | 'kind'>>) => void;
  moveNode: (nodeId: string, x: number, y: number) => void;
  deleteNode: (nodeId: string) => void;
  duplicateNode: (nodeId: string) => void;
  addEdge: (source: string, target: string, label?: string) => boolean;
  deleteEdge: (edgeId: string) => void;
  selectNode: (id: string | null) => void;
  setSelectedEdge: (id: string | null) => void;
  saveVersion: (message: string) => Version | null;
  viewVersion: (versionId: string | null) => void;
  restoreVersion: (versionId: string) => void;
  addComment: (nodeId: string, text: string) => void;
  addReply: (threadId: string, text: string) => void;
  toggleResolve: (threadId: string) => void;
  deleteThread: (threadId: string) => void;
  setCommentsOpen: (open: boolean, threadId?: string | null) => void;
  setActivityOpen: (open: boolean) => void;
  setVersionsOpen: (open: boolean) => void;
  addCollaborator: (email: string, role: CollaboratorRole) => { ok: boolean; error?: string };
  updateCollaboratorRole: (userId: string, role: CollaboratorRole) => void;
  removeCollaborator: (userId: string) => void;
  setSimulateCollaborator: (on: boolean) => void;
  setLiveCursorEnabled: (on: boolean) => void;
  setCurrentUser: (userId: string) => void;
  simulateCollaboratorEdit: () => void;
  pushToast: (toast: Omit<Toast, 'id'>) => void;
  dismissToast: (id: string) => void;
}

function nowIso(): string {
  return new Date().toISOString();
}

function makeBaseWorkflow(input: {
  title: string;
  ownerId: string;
  snapshot: Snapshot;
  description?: string;
  templateId?: string;
  users: User[];
}): Workflow {
  const version: Version = {
    id: uid('ver'),
    number: 1,
    authorId: input.ownerId,
    createdAt: nowIso(),
    message: 'Initial version',
    snapshot: cloneSnapshot(input.snapshot),
  };
  return {
    id: uid('wf'),
    title: input.title,
    description: input.description,
    ownerId: input.ownerId,
    collaborators: [],
    versions: [version],
    draft: cloneSnapshot(input.snapshot),
    comments: [],
    activity: [
      {
        id: uid('act'),
        actorId: input.ownerId,
        kind: input.templateId ? 'create' : 'create',
        text: input.templateId ? 'created this workflow from a template' : 'created this workflow',
        createdAt: nowIso(),
      },
    ],
    starredBy: [],
    shareId: makeShareId(),
    templateId: input.templateId,
    createdAt: nowIso(),
    updatedAt: nowIso(),
    lastEditedBy: input.ownerId,
  };
}

function activityEvent(actorId: string, kind: ActivityKind, text: string) {
  return { id: uid('act'), actorId, kind, text, createdAt: nowIso() };
}

function capActivity(events: Workflow['activity']) {
  return events.slice(0, 150);
}

function getActive(state: WorkflowState): Workflow | null {
  if (state.view.name !== 'workflow') return null;
  const id = state.view.workflowId;
  return state.workflows.find((w) => w.id === id) ?? null;
}

function activeRole(state: WorkflowState, workflow: Workflow): Role | null {
  return roleFor(workflow, state.currentUser.id);
}

function latestOf(workflow: Workflow): Version | undefined {
  return workflow.versions.reduce<Version | undefined>(
    (best, v) => (!best || v.number > best.number ? v : best),
    undefined,
  );
}

/** True when the canvas is showing a historical version (read-only). */
export function isViewingHistory(workflow: Workflow, activeVersionId: string | null): boolean {
  if (!activeVersionId) return false;
  const latest = latestOf(workflow);
  return Boolean(latest && latest.id !== activeVersionId);
}

export const useWorkflowStore = create<WorkflowState>()((set, get) => {
  const withActive = (
    updater: (workflow: Workflow, state: WorkflowState, role: Role) => Partial<Workflow> | null,
    options: { requireEdit?: boolean; requireManage?: boolean } = {},
  ): boolean => {
    const state = get();
    const workflow = getActive(state);
    if (!workflow) return false;
    const role = activeRole(state, workflow);
    if (!role) return false;
    if (options.requireManage && !canManage(role)) {
      state.pushToast({ title: "Only the owner can do that", tone: 'error' });
      return false;
    }
    if (options.requireEdit !== false && !canEdit(role)) {
      state.pushToast({
        title: "You're a viewer",
        description: 'Ask the owner for editor access to change this flow.',
        tone: 'error',
      });
      return false;
    }
    if (options.requireEdit !== false && isViewingHistory(workflow, state.activeVersionId)) {
      state.pushToast({
        title: 'This version is read-only',
        description: 'Return to the current version to make changes.',
        tone: 'error',
      });
      return false;
    }
    const patch = updater(workflow, state, role);
    if (!patch) return false;
    set({
      workflows: state.workflows.map((w) =>
        w.id === workflow.id ? { ...w, ...patch, updatedAt: nowIso(), lastEditedBy: state.currentUser.id } : w,
      ),
    });
    return true;
  };

  const pushToast = (toast: Omit<Toast, 'id'>) => {
    const id = uid('toast');
    set((state) => ({ toasts: [...state.toasts, { ...toast, id }].slice(-4) }));
  };

  return {
    users: seededUsers,
    workflows: seededWorkflows,
    currentUser,
    view: { name: 'dashboard' },
    activeVersionId: null,
    selectedNodeId: null,
    selectedEdgeId: null,
    commentsOpen: false,
    activityOpen: false,
    versionsOpen: false,
    activeThreadId: null,
    toasts: [],
    saveStatus: 'saved',
    lastSavedAt: Date.now(),
    simulateCollaborator: false,
    liveCursorEnabled: true,

    goDashboard: () =>
      set({
        view: { name: 'dashboard' },
        activeVersionId: null,
        selectedNodeId: null,
        selectedEdgeId: null,
        commentsOpen: false,
        activityOpen: false,
        versionsOpen: false,
        activeThreadId: null,
      }),

    openWorkflow: (id, options) => {
      const state = get();
      const workflow = state.workflows.find((w) => w.id === id);
      if (!workflow) return;
      const latest = latestOf(workflow);
      const requested = options?.versionId ?? null;
      const validRequested = requested && workflow.versions.some((v) => v.id === requested) ? requested : null;
      set({
        view: { name: 'workflow', workflowId: id },
        activeVersionId: validRequested ?? latest?.id ?? null,
        selectedNodeId: null,
        selectedEdgeId: null,
        activeThreadId: null,
        commentsOpen: false,
        activityOpen: false,
        versionsOpen: false,
      });
    },

    createWorkflow: ({ title, templateId, snapshot }) => {
      const state = get();
      const template = templateId ? templateById(templateId) : undefined;
      const base = snapshot ?? template?.snapshot ?? { nodes: [], edges: [] };
      const workflow = makeBaseWorkflow({
        title: (title && title.trim()) || template?.name || 'Untitled workflow',
        ownerId: state.currentUser.id,
        snapshot: remapSnapshot(base, uid),
        description: template?.description,
        templateId,
        users: state.users,
      });
      workflow.activity[0].text = templateId
        ? `created this workflow from the ${template?.name ?? 'template'} template`
        : 'created this workflow';
      set({
        workflows: [workflow, ...state.workflows],
        view: { name: 'workflow', workflowId: workflow.id },
        activeVersionId: workflow.versions[0].id,
        selectedNodeId: null,
        selectedEdgeId: null,
      });
      pushToast({
        title: template ? `Created from ${template.name}` : 'Workflow created',
        description: 'Version 1 is ready — drag a node to get started.',
        tone: 'success',
        icon: 'check',
      });
      return workflow.id;
    },

    importWorkflow: (payload) => {
      const state = get();
      const users = [...state.users];
      const ensureUser = (name: string): string => {
        const person = userFromName(name);
        if (!users.some((u) => u.id === person.id)) users.push(person);
        return person.id;
      };
      const ownerId = ensureUser(payload.ownerName || state.currentUser.name);
      const workflowId = uid('wf');
      const versions: Version[] = payload.versions.map((v, index) => ({
        id: uid('ver'),
        number: v.number ?? index + 1,
        authorId: ensureUser(v.authorName || payload.ownerName || state.currentUser.name),
        createdAt: v.createdAt || nowIso(),
        message: v.message || `Imported version ${index + 1}`,
        snapshot: sanitizeSnapshot(v.snapshot),
      }));
      versions.sort((a, b) => a.number - b.number);
      const draftSource = payload.draft ? sanitizeSnapshot(payload.draft) : versions[versions.length - 1]?.snapshot;
      if (!draftSource) {
        pushToast({ title: 'Nothing to import', description: 'This file has no nodes or versions.', tone: 'error' });
        return '';
      }
      // Every version snapshot gets its own fresh ids; the draft keeps its original ids so
      // incoming comments can be mapped onto it.
      const remappedVersions = versions.map((v) => ({
        ...v,
        snapshot: remapSnapshot(v.snapshot, (prefix) => uid(prefix)),
      }));

      const draftRemap = remapSnapshotWithMapping(draftSource);
      const lastVersionId = remappedVersions[remappedVersions.length - 1]?.id;
      const comments: CommentThread[] = (payload.comments ?? []).map((c) => {
        const sourceId = c.nodeId;
        const mappedId = draftRemap.map.get(sourceId) ?? sourceId;
        return {
          id: uid('cmt'),
          nodeId: mappedId,
          authorId: ensureUser(c.authorName || payload.ownerName || state.currentUser.name),
          text: c.text,
          createdAt: c.createdAt || nowIso(),
          resolved: false,
          replies: (c.replies ?? []).map((r) => ({
            id: uid('rep'),
            authorId: ensureUser(r.authorName || payload.ownerName || state.currentUser.name),
            text: r.text,
            createdAt: r.createdAt || nowIso(),
          })),
        };
      });

      const workflow: Workflow = {
        id: workflowId,
        title: payload.title || 'Imported workflow',
        description: payload.description,
        ownerId,
        collaborators: ownerId === state.currentUser.id ? [] : [{ userId: state.currentUser.id, role: 'editor', addedAt: nowIso() }],
        versions: remappedVersions,
        draft: draftRemap.snapshot,
        comments,
        activity: [
          activityEvent(state.currentUser.id, 'import', `imported “${payload.title || 'Imported workflow'}”`),
          ...remappedVersions
            .slice()
            .reverse()
            .map((v) => ({
              id: uid('act'),
              actorId: v.authorId,
              kind: 'version' as ActivityKind,
              text: `created Version ${v.number}`,
              createdAt: v.createdAt,
            })),
        ].slice(0, 40),
        starredBy: [],
        shareId: makeShareId(),
        createdAt: versions[0]?.createdAt ?? nowIso(),
        updatedAt: nowIso(),
        lastEditedBy: state.currentUser.id,
      };

      set({
        users,
        workflows: [workflow, ...state.workflows],
        view: { name: 'workflow', workflowId: workflow.id },
        activeVersionId: lastVersionId ?? null,
        selectedNodeId: null,
      });
      pushToast({
        title: 'Workflow imported',
        description: `${workflow.versions.length} version(s) · ${workflow.draft.nodes.length} nodes`,
        tone: 'success',
        icon: 'check',
      });
      return workflow.id;
    },

    duplicateWorkflow: (id) => {
      const state = get();
      const source = state.workflows.find((w) => w.id === id);
      if (!source) return null;
      const remapped = remapSnapshotWithMapping(source.draft);
      const versions = source.versions.map((v) => ({
        ...v,
        id: uid('ver'),
        snapshot: remapSnapshot(v.snapshot, (prefix) => uid(prefix)),
      }));
      const nodeMapAll = remapped.map;
      const copy: Workflow = {
        ...source,
        id: uid('wf'),
        title: `Copy of ${source.title}`,
        ownerId: state.currentUser.id,
        collaborators: source.collaborators.filter((c) => c.userId !== state.currentUser.id),
        versions,
        draft: remapped.snapshot,
        comments: source.comments.map((c) => ({
          ...c,
          id: uid('cmt'),
          nodeId: nodeMapAll.get(c.nodeId) ?? c.nodeId,
          replies: c.replies.map((r) => ({ ...r, id: uid('rep') })),
        })),
        activity: [
          activityEvent(state.currentUser.id, 'duplicate', `duplicated “${source.title}”`),
          ...source.activity.slice(0, 30).map((a) => ({ ...a, id: uid('act') })),
        ].slice(0, 60),
        starredBy: [],
        shareId: makeShareId(),
        createdAt: nowIso(),
        updatedAt: nowIso(),
        lastEditedBy: state.currentUser.id,
      };
      set({ workflows: [copy, ...state.workflows] });
      pushToast({
        title: 'Workflow duplicated',
        description: `“${copy.title}” is ready.`,
        tone: 'success',
        icon: 'copy',
      });
      return copy.id;
    },

    renameWorkflow: (id, title) => {
      const clean = title.trim();
      if (!clean) return;
      const state = get();
      const workflow = state.workflows.find((w) => w.id === id);
      if (!workflow) return;
      const role = roleFor(workflow, state.currentUser.id);
      if (!canEdit(role)) {
        pushToast({ title: "You don't have permission to rename this workflow", tone: 'error' });
        return;
      }

      set({
        workflows: state.workflows.map((w) =>
          w.id === id
            ? {
                ...w,
                title: clean,
                updatedAt: nowIso(),
                lastEditedBy: state.currentUser.id,
                activity: capActivity([
                  activityEvent(state.currentUser.id, 'edit', `renamed the workflow to “${clean}”`),
                  ...w.activity,
                ]),
              }
            : w,
        ),
      });
    },

    updateDescription: (id, description) => {
      const state = get();
      const workflow = state.workflows.find((w) => w.id === id);
      if (!workflow) return;
      if (!canEdit(roleFor(workflow, state.currentUser.id))) return;
      set({
        workflows: state.workflows.map((w) =>
          w.id === id ? { ...w, description, updatedAt: nowIso(), lastEditedBy: state.currentUser.id } : w,
        ),
      });
    },

    deleteWorkflow: (id) => {
      const state = get();
      const workflow = state.workflows.find((w) => w.id === id);
      if (!workflow) return;
      const role = roleFor(workflow, state.currentUser.id);
      if (!canManage(role)) {
        pushToast({ title: 'Only the owner can delete this workflow', tone: 'error' });
        return;
      }
      const next = state.workflows.filter((w) => w.id !== id);
      const wasActive = state.view.name === 'workflow' && state.view.workflowId === id;
      set({
        workflows: next,
        ...(wasActive ? { view: { name: 'dashboard' as const }, activeVersionId: null, selectedNodeId: null } : {}),
      });
      pushToast({ title: 'Workflow deleted', description: `“${workflow.title}” was removed.`, icon: 'alert' });
    },

    toggleStar: (id) => {
      const state = get();
      const userId = state.currentUser.id;
      set({
        workflows: state.workflows.map((w) => {
          if (w.id !== id) return w;
          const starred = w.starredBy.includes(userId);
          return {
            ...w,
            starredBy: starred ? w.starredBy.filter((u) => u !== userId) : [...w.starredBy, userId],
          };
        }),
      });
    },

    updateDraft: (mutator, options) => {
      const state = get();
      const workflow = getActive(state);
      if (!workflow) return;
      const role = activeRole(state, workflow);
      if (!canEdit(role)) return;
      if (isViewingHistory(workflow, state.activeVersionId)) return;
      const nextSnapshot = mutator(cloneSnapshot(workflow.draft));
      if (snapshotsEqual(nextSnapshot, workflow.draft)) return;
      set({
        workflows: state.workflows.map((w) =>
          w.id === workflow.id
            ? {
                ...w,
                draft: nextSnapshot,
                updatedAt: nowIso(),
                lastEditedBy: options?.touch === false ? w.lastEditedBy : state.currentUser.id,
              }
            : w,
        ),
      });
    },

    addNode: (kind, options) => {
      const state = get();
      const workflow = getActive(state);
      if (!workflow) return null;
      const role = activeRole(state, workflow);
      if (!canEdit(role)) {
        pushToast({
          title: "You're a viewer",
          description: 'Ask the owner for editor access to add steps.',
          tone: 'error',
        });
        return null;
      }
      if (isViewingHistory(workflow, state.activeVersionId)) {
        pushToast({ title: 'Return to the current version to edit', tone: 'error' });
        return null;
      }
      const meta = NODE_KINDS[kind];
      const selected = workflow.draft.nodes.find((n) => n.id === state.selectedNodeId);
      let preferred = { x: options?.x ?? 0, y: options?.y ?? 0 };
      if (options?.x === undefined || options?.y === undefined) {
        if (selected) {
          const size = nodeSize(selected);
          preferred = { x: selected.x + size.w + 64, y: selected.y };
        } else {
          const maxRight = workflow.draft.nodes.reduce((acc, n) => Math.max(acc, n.x + nodeSize(n).w), 0);
          const avgY = workflow.draft.nodes.length
            ? workflow.draft.nodes.reduce((acc, n) => acc + n.y, 0) / workflow.draft.nodes.length
            : 240;
          preferred = { x: maxRight ? maxRight + 64 : 180, y: avgY };
        }
      }
      const position = findFreePosition(workflow.draft, preferred, nodeSize({ kind }));
      const node: FlowNode = {
        id: uid('node'),
        kind,
        label: options?.label ?? meta.defaultLabel,
        x: Math.round(position.x),
        y: Math.round(position.y),
        apps: options?.apps ?? [...meta.defaultApps],
      };
      const actorId = options?.actorId ?? state.currentUser.id;
      const actorName =
        options?.actorId && options.actorId !== state.currentUser.id
          ? state.users.find((u) => u.id === options.actorId)?.name ?? 'Teammate'
          : null;
      const connectFrom = options?.connectFrom;
      const shouldConnect = connectFrom && connectFrom !== node.id && workflow.draft.nodes.some((n) => n.id === connectFrom);
      set({
        workflows: state.workflows.map((w) =>
          w.id === workflow.id
            ? {
                ...w,
                draft: {
                  ...w.draft,
                  nodes: [...w.draft.nodes, node],
                  edges: shouldConnect
                    ? [...w.draft.edges, { id: uid('edge'), source: connectFrom as string, target: node.id }]
                    : w.draft.edges,
                },
                updatedAt: nowIso(),
                lastEditedBy: actorId,
                activity: capActivity([
                  activityEvent(
                    actorId,
                    'edit',
                    `added ${meta.menuLabel} node${actorName && actorId !== state.currentUser.id ? '' : ''}`,
                  ),
                  ...w.activity,
                ]),
              }
            : w,
        ),
        selectedNodeId: options?.select === false ? state.selectedNodeId : node.id,
        selectedEdgeId: null,
      });
      if (actorName) {
        pushToast({
          title: `${actorName} added ${meta.menuLabel} node`,
          description: 'Live edit applied to the shared draft.',
          avatarUserId: actorId,
          icon: 'info',
        });
      }
      return node.id;
    },

    updateNode: (nodeId, patch) => {
      withActive((workflow) => {
        const existing = workflow.draft.nodes.find((n) => n.id === nodeId);
        if (!existing) return null;
        return {
          draft: {
            ...workflow.draft,
            nodes: workflow.draft.nodes.map((n) => (n.id === nodeId ? { ...n, ...patch } : n)),
          },
        };
      });
    },

    moveNode: (nodeId, x, y) => {
      const state = get();
      const workflow = getActive(state);
      if (!workflow) return;
      const role = activeRole(state, workflow);
      if (!canEdit(role) || isViewingHistory(workflow, state.activeVersionId)) return;
      set({
        workflows: state.workflows.map((w) =>
          w.id === workflow.id
            ? {
                ...w,
                draft: {
                  ...w.draft,
                  nodes: w.draft.nodes.map((n) =>
                    n.id === nodeId ? { ...n, x: Math.round(x), y: Math.round(y) } : n,
                  ),
                },
                updatedAt: nowIso(),
                lastEditedBy: state.currentUser.id,
              }
            : w,
        ),
      });
    },

    deleteNode: (nodeId) => {
      const state = get();
      const workflow = getActive(state);
      if (!workflow) return;
      const node = workflow.draft.nodes.find((n) => n.id === nodeId);
      if (!node) return;
      const ok = withActive((wf) => {
        const clamped = {
          ...wf.draft,
          nodes: wf.draft.nodes.filter((n) => n.id !== nodeId),
          edges: wf.draft.edges.filter((e) => e.source !== nodeId && e.target !== nodeId),
        };
        return {
          draft: clamped,
          comments: wf.comments.filter((c) => c.nodeId !== nodeId),
          activity: capActivity([
            activityEvent(state.currentUser.id, 'edit', `deleted the ${NODE_KINDS[node.kind].menuLabel} node`),
            ...wf.activity,
          ]),
        };
      });
      if (ok) {
        set({ selectedNodeId: null });
        pushToast({
          title: 'Node deleted',
          description: node.label.length > 44 ? `${node.label.slice(0, 44)}…` : node.label,
          action: {
            label: 'Undo',
            onClick: () => {
              const current = getActive(get());
              if (!current) return;
              const restored = node;
              set({
                workflows: get().workflows.map((w) =>
                  w.id === current.id
                    ? { ...w, draft: { ...w.draft, nodes: [...w.draft.nodes, restored] } }
                    : w,
                ),
              });
              pushToast({ title: 'Node restored', tone: 'success' });
            },
          },
        });
      }
    },

    duplicateNode: (nodeId) => {
      const state = get();
      const workflow = getActive(state);
      if (!workflow) return;
      const node = workflow.draft.nodes.find((n) => n.id === nodeId);
      if (!node) return;
      const position = findFreePosition(workflow.draft, { x: node.x + 40, y: node.y + 100 }, nodeSize(node));
      const copy: FlowNode = { ...node, id: uid('node'), x: position.x, y: position.y, apps: [...node.apps] };
      const ok = withActive((wf) => ({
        draft: { ...wf.draft, nodes: [...wf.draft.nodes, copy] },
        activity: capActivity([activityEvent(state.currentUser.id, 'edit', 'duplicated a node'), ...wf.activity]),
      }));
      if (ok) {
        set({ selectedNodeId: copy.id });
        pushToast({ title: 'Node duplicated', tone: 'success', icon: 'copy' });
      }
    },

    addEdge: (source, target, label) => {
      const state = get();
      const workflow = getActive(state);
      if (!workflow) return false;
      if (source === target) {
        pushToast({ title: "A node can't connect to itself", tone: 'error' });
        return false;
      }
      const exists = workflow.draft.edges.some((e) => e.source === source && e.target === target);
      if (exists) {
        pushToast({ title: 'Those nodes are already connected', tone: 'error' });
        return false;
      }
      const ok = withActive((wf) => ({
        draft: { ...wf.draft, edges: [...wf.draft.edges, { id: uid('edge'), source, target, label }] },
        activity: capActivity([activityEvent(state.currentUser.id, 'edit', 'connected two steps'), ...wf.activity]),
      }));
      if (ok) {
        pushToast({ title: 'Nodes connected', tone: 'success', icon: 'check' });
      }
      return ok;
    },

    deleteEdge: (edgeId) => {
      const state = get();
      const workflow = getActive(state);
      if (!workflow) return;
      const ok = withActive((wf) => ({
        draft: { ...wf.draft, edges: wf.draft.edges.filter((e) => e.id !== edgeId) },
      }));
      if (ok) {
        set({ selectedEdgeId: null });
        pushToast({ title: 'Connection removed', description: 'Ctrl+Z is not needed — reconnect any time.' });
      }
    },

    selectNode: (id) => set({ selectedNodeId: id, selectedEdgeId: null }),
    setSelectedEdge: (id) => set({ selectedEdgeId: id, selectedNodeId: null }),

    saveVersion: (message) => {
      const state = get();
      const workflow = getActive(state);
      if (!workflow) return null;
      const latest = latestOf(workflow);
      const role = activeRole(state, workflow);
      if (!canEdit(role)) {
        pushToast({ title: 'Only owners and editors can save versions', tone: 'error' });
        return null;
      }
      if (latest && snapshotsEqual(latest.snapshot, workflow.draft)) {
        pushToast({
          title: 'No changes to save',
          description: 'Edit the canvas before creating a new version.',
          icon: 'alert',
        });
        return null;
      }
      const version: Version = {
        id: uid('ver'),
        number: (latest?.number ?? 0) + 1,
        authorId: state.currentUser.id,
        createdAt: nowIso(),
        message: message.trim() || 'Updated flow',
        snapshot: cloneSnapshot(workflow.draft),
      };
      set({
        workflows: state.workflows.map((w) =>
          w.id === workflow.id
            ? {
                ...w,
                versions: [...w.versions, version],
                updatedAt: nowIso(),
                lastEditedBy: state.currentUser.id,
                activity: capActivity([
                  activityEvent(state.currentUser.id, 'version', `created Version ${version.number}`),
                  ...w.activity,
                ]),
              }
            : w,
        ),
        activeVersionId: version.id,
        selectedNodeId: null,
      });
      pushToast({
        title: `Version ${version.number} saved`,
        description: version.message,
        tone: 'success',
        icon: 'check',
      });
      return version;
    },

    viewVersion: (versionId) => {
      const state = get();
      const workflow = getActive(state);
      if (!workflow) return;
      if (versionId && !workflow.versions.some((v) => v.id === versionId)) return;
      const latest = latestOf(workflow);
      set({
        activeVersionId: versionId ?? latest?.id ?? null,
        selectedNodeId: null,
        selectedEdgeId: null,
      });
    },

    restoreVersion: (versionId) => {
      const state = get();
      const workflow = getActive(state);
      if (!workflow) return;
      const role = activeRole(state, workflow);
      if (!canEdit(role)) {
        pushToast({ title: 'Only owners and editors can restore versions', tone: 'error' });
        return;
      }
      const target = workflow.versions.find((v) => v.id === versionId);
      if (!target) return;
      const latest = latestOf(workflow);
      if (latest && snapshotsEqual(latest.snapshot, target.snapshot)) {
        set({ activeVersionId: latest.id });
        pushToast({ title: `Already on Version ${target.number}`, icon: 'info' });
        return;
      }
      const version: Version = {
        id: uid('ver'),
        number: (latest?.number ?? 0) + 1,
        authorId: state.currentUser.id,
        createdAt: nowIso(),
        message: `Restored Version ${target.number}`,
        snapshot: cloneSnapshot(target.snapshot),
      };
      set({
        workflows: state.workflows.map((w) =>
          w.id === workflow.id
            ? {
                ...w,
                versions: [...w.versions, version],
                draft: cloneSnapshot(target.snapshot),
                updatedAt: nowIso(),
                lastEditedBy: state.currentUser.id,
                activity: capActivity([
                  activityEvent(
                    state.currentUser.id,
                    'restore',
                    `restored Version ${target.number} as Version ${version.number}`,
                  ),
                  ...w.activity,
                ]),
              }
            : w,
        ),
        activeVersionId: version.id,
        selectedNodeId: null,
      });
      pushToast({
        title: `Version ${target.number} restored`,
        description: `Saved as Version ${version.number}.`,
        tone: 'success',
        icon: 'check',
      });
    },

    addComment: (nodeId, text) => {
      const state = get();
      const workflow = getActive(state);
      if (!workflow) return;
      if (!text.trim()) return;
      const role = activeRole(state, workflow);
      if (!role) return;
      const thread: CommentThread = {
        id: uid('cmt'),
        nodeId,
        authorId: state.currentUser.id,
        text: text.trim(),
        createdAt: nowIso(),
        resolved: false,
        replies: [],
      };
      const node = workflow.draft.nodes.find((n) => n.id === nodeId);
      set({
        workflows: state.workflows.map((w) =>
          w.id === workflow.id
            ? {
                ...w,
                comments: [...w.comments, thread],
                activity: capActivity([
                  activityEvent(
                    state.currentUser.id,
                    'comment',
                    `commented on “${(node?.label ?? 'a step').slice(0, 38)}”`,
                  ),
                  ...w.activity,
                ]),
              }
            : w,
        ),
        activeThreadId: thread.id,
      });
      pushToast({ title: 'Comment added', tone: 'success', icon: 'check' });
    },

    addReply: (threadId, text) => {
      const state = get();
      const workflow = getActive(state);
      if (!workflow || !text.trim()) return;
      if (!activeRole(state, workflow)) return;
      set({
        workflows: state.workflows.map((w) =>
          w.id === workflow.id
            ? {
                ...w,
                comments: w.comments.map((c) =>
                  c.id === threadId
                    ? {
                        ...c,
                        replies: [
                          ...c.replies,
                          {
                            id: uid('rep'),
                            authorId: state.currentUser.id,
                            text: text.trim(),
                            createdAt: nowIso(),
                          },
                        ],
                      }
                    : c,
                ),
                activity: capActivity([
                  activityEvent(state.currentUser.id, 'comment', 'replied to a comment'),
                  ...w.activity,
                ]),
              }
            : w,
        ),
      });
    },

    toggleResolve: (threadId) => {
      const state = get();
      const workflow = getActive(state);
      if (!workflow) return;
      set({
        workflows: state.workflows.map((w) =>
          w.id === workflow.id
            ? {
                ...w,
                comments: w.comments.map((c) => (c.id === threadId ? { ...c, resolved: !c.resolved } : c)),
              }
            : w,
        ),
      });
    },

    deleteThread: (threadId) => {
      const state = get();
      const workflow = getActive(state);
      if (!workflow) return;
      set({
        workflows: state.workflows.map((w) =>
          w.id === workflow.id ? { ...w, comments: w.comments.filter((c) => c.id !== threadId) } : w,
        ),
        activeThreadId: state.activeThreadId === threadId ? null : state.activeThreadId,
      });
    },

    setCommentsOpen: (open, threadId) =>
      set({
        commentsOpen: open,
        activeThreadId: threadId === undefined ? (open ? get().activeThreadId : null) : threadId,
      }),
    setActivityOpen: (open) => set({ activityOpen: open }),
    setVersionsOpen: (open) => set({ versionsOpen: open }),

    addCollaborator: (email, role) => {
      const state = get();
      const workflow = getActive(state);
      if (!workflow) return { ok: false, error: 'No workflow open' };
      const actorRole = activeRole(state, workflow);
      if (!canManage(actorRole)) return { ok: false, error: 'Only the owner can invite people' };
      const clean = email.trim().toLowerCase();
      if (!isValidEmail(clean)) return { ok: false, error: 'Enter a valid email address' };
      if (clean === state.currentUser.email.toLowerCase()) return { ok: false, error: "You're already the owner" };
      const existingCollaborator = workflow.collaborators.find((c) => {
        const user = state.users.find((u) => u.id === c.userId);
        return user?.email.toLowerCase() === clean;
      });
      if (existingCollaborator) {
        const existingUser = state.users.find((u) => u.id === existingCollaborator.userId);
        set({
          workflows: state.workflows.map((w) =>
            w.id === workflow.id
              ? {
                  ...w,
                  collaborators: w.collaborators.map((c) =>
                    c.userId === existingCollaborator.userId ? { ...c, role } : c,
                  ),
                  activity: capActivity([
                    activityEvent(state.currentUser.id, 'share', `updated ${existingUser?.name ?? 'a teammate'}'s access to ${role}`),
                    ...w.activity,
                  ]),
                }
              : w,
          ),
        });
        pushToast({
          title: `${existingUser?.name ?? 'Teammate'} is now ${role === 'editor' ? 'an editor' : 'a viewer'}`,
          description: existingUser?.email,
          tone: 'success',
          icon: 'check',
        });
        return { ok: true };
      }
      const guest = userFromEmail(clean);
      const users = state.users.some((u) => u.id === guest.id) ? state.users : [...state.users, guest];
      set({
        users,
        workflows: state.workflows.map((w) =>
          w.id === workflow.id
            ? {
                ...w,
                collaborators: [...w.collaborators, { userId: guest.id, role, addedAt: nowIso() }],
                activity: capActivity([
                  activityEvent(state.currentUser.id, 'share', `invited ${guest.name} as a ${role}`),
                  ...w.activity,
                ]),
              }
            : w,
        ),
      });
      pushToast({
        title: `Invite sent to ${guest.name}`,
        description: `${guest.email} now has ${role} access.`,
        tone: 'success',
        icon: 'check',
        avatarUserId: guest.id,
      });
      return { ok: true };
    },

    updateCollaboratorRole: (userId, role) => {
      const state = get();
      const workflow = getActive(state);
      if (!workflow) return;
      const actorRole = activeRole(state, workflow);
      if (!canManage(actorRole)) {
        pushToast({ title: 'Only the owner can change roles', tone: 'error' });
        return;
      }
      const user = state.users.find((u) => u.id === userId);
      set({
        workflows: state.workflows.map((w) =>
          w.id === workflow.id
            ? {
                ...w,
                collaborators: w.collaborators.map((c) => (c.userId === userId ? { ...c, role } : c)),
                activity: capActivity([
                  activityEvent(
                    state.currentUser.id,
                    'share',
                    `changed ${user?.name ?? 'a collaborator'}'s access to ${role}`,
                  ),
                  ...w.activity,
                ]),
              }
            : w,
        ),
      });
      pushToast({
        title: `${user?.name ?? 'Collaborator'} is now ${role === 'editor' ? 'an editor' : 'a viewer'}`,
        tone: 'success',
      });
    },

    removeCollaborator: (userId) => {
      const state = get();
      const workflow = getActive(state);
      if (!workflow) return;
      const actorRole = activeRole(state, workflow);
      if (!canManage(actorRole)) {
        pushToast({ title: 'Only the owner can remove people', tone: 'error' });
        return;
      }
      const user = state.users.find((u) => u.id === userId);
      set({
        workflows: state.workflows.map((w) =>
          w.id === workflow.id
            ? {
                ...w,
                collaborators: w.collaborators.filter((c) => c.userId !== userId),
                activity: capActivity([
                  activityEvent(state.currentUser.id, 'share', `removed ${user?.name ?? 'a collaborator'}`),
                  ...w.activity,
                ]),
              }
            : w,
        ),
      });
      pushToast({ title: `${user?.name ?? 'Collaborator'} removed`, icon: 'alert' });
    },

    setSimulateCollaborator: (on) => {
      set({ simulateCollaborator: on });
      pushToast({
        title: on ? 'Live collaboration simulated' : 'Simulation paused',
        description: on ? 'Albert will add a node every few seconds.' : 'Albert stopped editing the draft.',
        avatarUserId: on ? 'u_albert' : undefined,
        icon: on ? 'info' : undefined,
      });
    },

    setLiveCursorEnabled: (on) => set({ liveCursorEnabled: on }),

    setCurrentUser: (userId) => {
      const state = get();
      const user = state.users.find((u) => u.id === userId);
      if (!user) return;
      set({ currentUser: user, selectedNodeId: null, activeThreadId: null });
      pushToast({
        title: `Viewing as ${user.name}`,
        description: "Permissions update instantly — try the viewer role.",
        avatarUserId: user.id,
        icon: 'info',
      });
    },

    simulateCollaboratorEdit: () => {
      const state = get();
      const workflow = getActive(state);
      if (!workflow) return;
      const role = activeRole(state, workflow);
      if (!canEdit(role) || isViewingHistory(workflow, state.activeVersionId)) return;
      const kinds: NodeKind[] = ['email', 'customer', 'api', 'condition', 'marketing'];
      const index = workflow.draft.nodes.length % kinds.length;
      get().addNode(kinds[index], { actorId: 'u_albert' });
    },

    pushToast,
    dismissToast: (id) => set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) })),
  };
});

// --- Helpers -------------------------------------------------------------------------------

function remapSnapshotWithMapping(snapshot: Snapshot): { snapshot: Snapshot; map: Map<string, string> } {
  const map = new Map<string, string>();
  const nodes = snapshot.nodes.map((node) => {
    const nextId = uid('node');
    map.set(node.id, nextId);
    return { ...node, id: nextId, apps: [...node.apps] };
  });
  const edges = snapshot.edges.map((edge) => ({
    ...edge,
    id: uid('edge'),
    source: map.get(edge.source) as string,
    target: map.get(edge.target) as string,
  }));
  return { snapshot: { nodes, edges }, map };
}

// --- Persistence ---------------------------------------------------------------------------

let saveTimer: number | null = null;
let lastSerialized = '';

function persistNow(state: WorkflowState) {
  try {
    const payload: PersistedShape = { users: state.users, workflows: state.workflows };
    const serialized = JSON.stringify(payload);
    if (serialized === lastSerialized) {
      useWorkflowStore.setState({ saveStatus: 'saved', lastSavedAt: Date.now() });
      return;
    }
    window.localStorage.setItem(STORAGE_KEY, serialized);
    lastSerialized = serialized;
    useWorkflowStore.setState({ saveStatus: 'saved', lastSavedAt: Date.now() });
  } catch {
    useWorkflowStore.setState({ saveStatus: 'saved' });
  }
}

useWorkflowStore.subscribe((state, prev) => {
  if (state.users === prev.users && state.workflows === prev.workflows) return;
  if (state.saveStatus !== 'saving') useWorkflowStore.setState({ saveStatus: 'saving' });
  if (saveTimer) window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => persistNow(useWorkflowStore.getState()), 420);
});

// --- Selectors -----------------------------------------------------------------------------

export function activeWorkflowOf(state: WorkflowState): Workflow | null {
  if (state.view.name !== 'workflow') return null;
  const id = state.view.workflowId;
  return state.workflows.find((w) => w.id === id) ?? null;
}

export function roleOf(workflow: Workflow | null, userId: string): Role | null {
  return workflow ? roleFor(workflow, userId) : null;
}

export function latestVersionOf(workflow: Workflow | null): Version | null {
  if (!workflow) return null;
  return latestOf(workflow) ?? null;
}

export function viewedVersionOf(workflow: Workflow | null, activeVersionId: string | null): Version | null {
  if (!workflow || !activeVersionId) return null;
  return workflow.versions.find((v) => v.id === activeVersionId) ?? null;
}

export function displayedSnapshot(
  workflow: Workflow | null,
  activeVersionId: string | null,
): Snapshot {
  if (!workflow) return { nodes: [], edges: [] };
  if (isViewingHistory(workflow, activeVersionId)) {
    const version = workflow.versions.find((v) => v.id === activeVersionId);
    if (version) return version.snapshot;
  }
  return workflow.draft;
}

export function presenceUsers(workflow: Workflow | null, users: User[], meId: string): User[] {
  if (!workflow) return [];
  const collaboratorIds = workflow.collaborators.map((c) => c.userId).filter((id) => id !== meId);
  const resolved = collaboratorIds
    .map((id) => users.find((u) => u.id === id))
    .filter((u): u is User => Boolean(u));
  if (resolved.length > 0) return resolved.slice(0, 3);
  return users.filter((u) => u.id !== meId).slice(0, 2);
}

export function exportableWorkflow(state: WorkflowState, id: string): Workflow | null {
  return state.workflows.find((w) => w.id === id) ?? null;
}

export function userName(users: User[], id: string): string {
  return users.find((u) => u.id === id)?.name ?? 'Unknown';
}

export function subsetForNodes(snapshot: Snapshot, ids: string[]): Snapshot {
  return subsetSnapshot(snapshot, ids);
}

export function unusedGradient(seed: string) {
  return gradientFor(seed);
}

export function initials(name: string) {
  return initialsFromName(name);
}
