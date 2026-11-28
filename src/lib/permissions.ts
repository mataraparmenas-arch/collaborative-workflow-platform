import type { CollaboratorRole, Role, User, Workflow } from '../types/workflow';

export function roleFor(workflow: Workflow, userId: string): Role | null {
  if (workflow.ownerId === userId) return 'owner';
  const collaborator = workflow.collaborators.find((c) => c.userId === userId);
  return collaborator ? collaborator.role : null;
}

export function canEdit(role: Role | null): boolean {
  return role === 'owner' || role === 'editor';
}

export function canManage(role: Role | null): boolean {
  return role === 'owner';
}

export function canComment(role: Role | null): boolean {
  return role !== null;
}

export const ROLE_LABEL: Record<Role, string> = {
  owner: 'Owner',
  editor: 'Editor',
  viewer: 'Viewer',
};

export const ROLE_DESCRIPTION: Record<Role, string> = {
  owner: 'Full control — can edit, share, delete and manage versions.',
  editor: 'Can edit the canvas, add comments and save versions.',
  viewer: 'Can view the flow and leave comments only.',
};

export const COLLABORATOR_ROLES: CollaboratorRole[] = ['editor', 'viewer'];

export function resolveUser(users: User[], id: string): User {
  const found = users.find((u) => u.id === id);
  if (found) return found;
  return {
    id,
    name: 'Unknown user',
    email: 'unknown@flow.app',
    initials: '?',
    gradient: ['#D4D4DC', '#B4B4C2'],
    color: '#8D8D9C',
  };
}

export function initialsFromName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

const GRADIENTS: [string, string][] = [
  ['#A5B4FC', '#818CF8'],
  ['#FBCFE8', '#F472B6'],
  ['#FED7AA', '#FB923C'],
  ['#A7F3D0', '#34D399'],
  ['#BFDBFE', '#60A5FA'],
  ['#DDD6FE', '#A78BFA'],
];

const COLORS = ['#6366F1', '#EC4899', '#F97316', '#10B981', '#3B82F6', '#8B5CF6'];

export function gradientFor(seed: string): { gradient: [string, string]; color: string } {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) hash = (hash * 31 + seed.charCodeAt(i)) % 9973;
  return { gradient: GRADIENTS[hash % GRADIENTS.length], color: COLORS[hash % COLORS.length] };
}

export function userFromEmail(email: string, name?: string): User {
  const clean = email.trim().toLowerCase();
  const fallbackName = clean
    .split('@')[0]
    .split(/[._-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
  const finalName = (name && name.trim()) || fallbackName || 'New teammate';
  const { gradient, color } = gradientFor(clean);
  return {
    id: `u_guest_${clean.replace(/[^a-z0-9]/g, '_')}`,
    name: finalName,
    email: clean,
    initials: initialsFromName(finalName),
    gradient,
    color,
  };
}

export function userFromName(name: string): User {
  const finalName = name.trim() || 'Guest';
  const { gradient, color } = gradientFor(finalName.toLowerCase());
  return {
    id: `u_named_${finalName.toLowerCase().replace(/[^a-z0-9]/g, '_')}`,
    name: finalName,
    email: `${finalName.toLowerCase().replace(/[^a-z0-9]+/g, '.')}@imported.flow`,
    initials: initialsFromName(finalName),
    gradient,
    color,
  };
}

export function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}
