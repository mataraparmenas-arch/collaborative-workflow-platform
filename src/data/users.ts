import type { User } from '../types/workflow';

const me: User = {
  id: 'u_me',
  name: 'John Smith',
  email: 'john.smith@flow.app',
  initials: 'JS',
  gradient: ['#5B5BF0', '#8B7BFF'],
  color: '#4F46E5',
  title: 'Product designer',
};

const sarah: User = {
  id: 'u_sarah',
  name: 'Sarah Lender',
  email: 'sarah.lender@flow.app',
  initials: 'SL',
  gradient: ['#F7D9C4', '#EAB49A'],
  color: '#F97316',
  title: 'Marketing ops',
};

const john: User = {
  id: 'u_john',
  name: 'John Carter',
  email: 'john.carter@flow.app',
  initials: 'JC',
  gradient: ['#CFCFDA', '#A6A6BA'],
  color: '#64748B',
  title: 'RevOps engineer',
};

const albert: User = {
  id: 'u_albert',
  name: 'Albert',
  email: 'albert@flow.app',
  initials: 'A',
  gradient: ['#A78BFA', '#7C3AED'],
  color: '#8B5CF6',
  title: 'Automation lead',
};

const maya: User = {
  id: 'u_maya',
  name: 'Maya Patel',
  email: 'maya.patel@partner.io',
  initials: 'MP',
  gradient: ['#99F6E4', '#2DD4BF'],
  color: '#14B8A6',
  title: 'External consultant',
};

const liam: User = {
  id: 'u_liam',
  name: 'Liam Novak',
  email: 'liam.novak@flow.app',
  initials: 'LN',
  gradient: ['#FDE68A', '#F59E0B'],
  color: '#D97706',
  title: 'Support lead',
};

export const USERS = { me, sarah, john, albert, maya, liam };
export const CURRENT_USER = me;
export const SEED_USERS: User[] = [me, sarah, john, albert, maya, liam];
