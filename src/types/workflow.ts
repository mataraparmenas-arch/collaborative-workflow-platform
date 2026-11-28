export type Role = 'owner' | 'editor' | 'viewer';
export type CollaboratorRole = 'editor' | 'viewer';

export interface User {
  id: string;
  name: string;
  email: string;
  initials: string;
  gradient: [string, string];
  color: string;
  title?: string;
}

export type AppKey =
  | 'salesforce'
  | 'marketing'
  | 'customer'
  | 'elwin'
  | 'lindorff'
  | 'api'
  | 'condition';

export type NodeKind =
  | 'start'
  | 'api'
  | 'email'
  | 'salesforce'
  | 'marketing'
  | 'customer'
  | 'elwin'
  | 'condition';

export interface FlowNode {
  id: string;
  kind: NodeKind;
  label: string;
  x: number;
  y: number;
  apps: AppKey[];
}

export interface FlowEdge {
  id: string;
  source: string;
  target: string;
  label?: string;
}

export interface Snapshot {
  nodes: FlowNode[];
  edges: FlowEdge[];
}

export interface Version {
  id: string;
  number: number;
  authorId: string;
  createdAt: string;
  message: string;
  snapshot: Snapshot;
}

export interface Collaborator {
  userId: string;
  role: CollaboratorRole;
  addedAt: string;
}

export interface CommentReply {
  id: string;
  authorId: string;
  text: string;
  createdAt: string;
}

export interface CommentThread {
  id: string;
  nodeId: string;
  authorId: string;
  text: string;
  createdAt: string;
  resolved: boolean;
  replies: CommentReply[];
}

export type ActivityKind =
  | 'version'
  | 'restore'
  | 'comment'
  | 'edit'
  | 'share'
  | 'duplicate'
  | 'import'
  | 'create'
  | 'presence';

export interface ActivityEvent {
  id: string;
  actorId: string;
  kind: ActivityKind;
  text: string;
  createdAt: string;
}

export interface Workflow {
  id: string;
  title: string;
  description?: string;
  ownerId: string;
  collaborators: Collaborator[];
  versions: Version[];
  draft: Snapshot;
  comments: CommentThread[];
  activity: ActivityEvent[];
  starredBy: string[];
  shareId: string;
  templateId?: string;
  createdAt: string;
  updatedAt: string;
  lastEditedBy: string;
}

export interface DiffResult {
  nodesAdded: FlowNode[];
  nodesRemoved: FlowNode[];
  nodesChanged: FlowNode[];
  edgesAdded: FlowEdge[];
  edgesRemoved: FlowEdge[];
}

export interface DiffChip {
  label: string;
  tone: 'add' | 'remove' | 'neutral';
}

export type DashboardFilter = 'all' | 'mine' | 'shared' | 'starred' | 'templates';
export type DashboardSort = 'recent' | 'title' | 'versions';

export type ViewState =
  | { name: 'dashboard' }
  | { name: 'workflow'; workflowId: string };

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface Toast {
  id: string;
  title: string;
  description?: string;
  tone?: 'default' | 'success' | 'error';
  avatarUserId?: string;
  icon?: 'check' | 'alert' | 'info' | 'copy';
  action?: ToastAction;
}

export interface WorkflowTemplate {
  id: string;
  name: string;
  description: string;
  accent: string;
  category: string;
  snapshot: Snapshot;
}

export interface ImportedVersion {
  number?: number;
  authorName?: string;
  createdAt?: string;
  message?: string;
  snapshot: Snapshot;
}

export interface ImportedComment {
  nodeId: string;
  authorName?: string;
  text: string;
  createdAt?: string;
  replies?: { authorName?: string; text: string; createdAt?: string }[];
}

export interface ImportedWorkflowData {
  title: string;
  description?: string;
  ownerName?: string;
  draft?: Snapshot;
  versions: ImportedVersion[];
  comments?: ImportedComment[];
}
