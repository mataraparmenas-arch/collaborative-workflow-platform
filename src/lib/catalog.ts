import type { AppKey, NodeKind } from '../types/workflow';

export type GlyphKey = 'cloud' | 'mail' | 'person' | 'layers' | 'bolt' | 'diamond' | 'play' | 'check';

/** 24x24 stroke glyphs shared by the React canvas and the SVG exporter. */
export const GLYPH_PATHS: Record<GlyphKey, { paths: string[]; fill?: boolean }> = {
  cloud: {
    paths: [
      'M7.2 17.2h9.3a3.3 3.3 0 0 0 .5-6.56 5.4 5.4 0 0 0-10.3-1.2A4.2 4.2 0 0 0 7.2 17.2Z',
    ],
  },
  mail: {
    paths: ['M4.5 7.6h15v9.2h-15z', 'm5.4 8.5 6.6 4.6 6.6-4.6'],
  },
  person: {
    paths: [
      'M12 12.1a3.4 3.4 0 1 0 0-6.8 3.4 3.4 0 0 0 0 6.8Z',
      'M5.9 19.2c.7-3.2 3.1-4.9 6.1-4.9s5.4 1.7 6.1 4.9',
    ],
  },
  layers: {
    paths: ['m12 4.1 8 4.4-8 4.4-8-4.4z', 'm4.6 12.6 7.4 4.1 7.4-4.1', 'm4.6 16.3 7.4 4.1 7.4-4.1'],
  },
  bolt: {
    paths: ['M13.2 3.2 5.6 13.7h5l-1.2 7.1 8.1-11h-5.1z'],
  },
  diamond: {
    paths: ['m12 4 7.6 8-7.6 8-7.6-8z', 'M12 8.2v7.6'],
  },
  play: {
    paths: ['M9.2 6.4 18 12l-8.8 5.6z'],
  },
  check: {
    paths: ['m6.2 12.4 3.8 3.8 7.8-8'],
  },
};

export interface AppMeta {
  key: AppKey;
  name: string;
  short: string;
  bg: string;
  glyph: GlyphKey;
  tint: string;
}

export const APP_META: Record<AppKey, AppMeta> = {
  salesforce: {
    key: 'salesforce',
    name: 'Salesforce',
    short: 'SF',
    bg: '#00A1E0',
    glyph: 'cloud',
    tint: '#E5F6FD',
  },
  marketing: {
    key: 'marketing',
    name: 'Marketing cloud',
    short: 'MC',
    bg: '#F97316',
    glyph: 'mail',
    tint: '#FFF1E7',
  },
  customer: {
    key: 'customer',
    name: 'Customer',
    short: 'CU',
    bg: '#EC4899',
    glyph: 'person',
    tint: '#FDEBF3',
  },
  elwin: {
    key: 'elwin',
    name: 'Elwin',
    short: 'EL',
    bg: '#8B5CF6',
    glyph: 'layers',
    tint: '#F1EBFE',
  },
  lindorff: {
    key: 'lindorff',
    name: 'Lindorff',
    short: 'LD',
    bg: '#6D28D9',
    glyph: 'layers',
    tint: '#EEE9FE',
  },
  api: {
    key: 'api',
    name: 'API',
    short: 'API',
    bg: '#3B82F6',
    glyph: 'bolt',
    tint: '#EAF1FE',
  },
  condition: {
    key: 'condition',
    name: 'Condition',
    short: 'IF',
    bg: '#F59E0B',
    glyph: 'diamond',
    tint: '#FEF4E2',
  },
};

export interface KindMeta {
  kind: NodeKind;
  menuLabel: string;
  menuHint: string;
  pill?: { text: string; bg: string; fg: string };
  defaultApps: AppKey[];
  defaultLabel: string;
}

export const NODE_KINDS: Record<NodeKind, KindMeta> = {
  start: {
    kind: 'start',
    menuLabel: 'Start',
    menuHint: 'Flow trigger',
    defaultApps: [],
    defaultLabel: 'Start',
  },
  api: {
    kind: 'api',
    menuLabel: 'API',
    menuHint: 'Send or fetch data',
    pill: { text: 'API', bg: '#E8F0FF', fg: '#2E62E9' },
    defaultApps: ['api'],
    defaultLabel: 'Call API endpoint',
  },
  email: {
    kind: 'email',
    menuLabel: 'Email',
    menuHint: 'Send an email',
    pill: { text: 'Email', bg: '#F1F1F5', fg: '#6B7280' },
    defaultApps: ['marketing'],
    defaultLabel: 'Marketing cloud sends an email',
  },
  salesforce: {
    kind: 'salesforce',
    menuLabel: 'Salesforce',
    menuHint: 'Create or update records',
    pill: { text: 'API', bg: '#E8F0FF', fg: '#2E62E9' },
    defaultApps: ['salesforce'],
    defaultLabel: 'Salesforce updates customer record',
  },
  marketing: {
    kind: 'marketing',
    menuLabel: 'Marketing Cloud',
    menuHint: 'Journey & campaign',
    pill: { text: 'Email', bg: '#F1F1F5', fg: '#6B7280' },
    defaultApps: ['marketing'],
    defaultLabel: 'Marketing cloud welcomes Customer',
  },
  customer: {
    kind: 'customer',
    menuLabel: 'Customer',
    menuHint: 'Customer action',
    pill: { text: 'Email', bg: '#F1F1F5', fg: '#6B7280' },
    defaultApps: ['customer'],
    defaultLabel: 'Customer reads email',
  },
  elwin: {
    kind: 'elwin',
    menuLabel: 'Elwin',
    menuHint: 'Billing & invoicing',
    pill: { text: 'API', bg: '#E8F0FF', fg: '#2E62E9' },
    defaultApps: ['elwin'],
    defaultLabel: 'Elwin sends invoicing information',
  },
  condition: {
    kind: 'condition',
    menuLabel: 'Condition',
    menuHint: 'Branch the flow',
    pill: { text: 'Condition', bg: '#FEF3C7', fg: '#B45309' },
    defaultApps: ['condition'],
    defaultLabel: 'If the customer is active',
  },
};

export const ADD_NODE_ORDER: NodeKind[] = [
  'start',
  'api',
  'email',
  'salesforce',
  'marketing',
  'customer',
  'elwin',
  'condition',
];

/** App names we tint inside node labels. */
export const LABEL_HIGHLIGHTS: { name: string; key: AppKey }[] = [
  { name: 'Marketing cloud', key: 'marketing' },
  { name: 'Marketing Cloud', key: 'marketing' },
  { name: 'Salesforce', key: 'salesforce' },
  { name: 'Customer', key: 'customer' },
  { name: 'Elwin', key: 'elwin' },
  { name: 'Lindorff', key: 'lindorff' },
];
