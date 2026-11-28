import type {
  ActivityEvent,
  CommentThread,
  FlowEdge,
  FlowNode,
  Snapshot,
  User,
  Version,
  Workflow,
} from '../types/workflow';
import { edge, INVOICE_TEMPLATE, ONBOARDING_TEMPLATE, PRIMARY_TEMPLATE } from './templates';
import { USERS, SEED_USERS } from './users';
import { ago } from '../lib/time';
import { subsetSnapshot } from '../lib/graph';

const lifecycleFull: Snapshot = {
  nodes: [
    { id: 'n_start', kind: 'start', label: 'Start', x: 24, y: 296, apps: [] },
    {
      id: 'n_api_sf',
      kind: 'api',
      label: 'Salesforce sends customer information to Marketing cloud',
      x: 164,
      y: 250,
      apps: ['salesforce', 'marketing'],
    },
    {
      id: 'n_email_welcome',
      kind: 'email',
      label: 'Marketing cloud welcomes Customer',
      x: 444,
      y: 150,
      apps: ['marketing', 'customer'],
    },
    {
      id: 'n_email_portal',
      kind: 'email',
      label: 'Marketing cloud sends information about the portal to the Customer',
      x: 724,
      y: 36,
      apps: ['marketing', 'customer'],
    },
    {
      id: 'n_customer_reads',
      kind: 'customer',
      label: 'Customer reads email',
      x: 724,
      y: 262,
      apps: ['customer'],
    },
    {
      id: 'n_api_licensing',
      kind: 'api',
      label: 'Salesforce sends licensing information to Elwin',
      x: 444,
      y: 412,
      apps: ['salesforce', 'elwin'],
    },
    {
      id: 'n_api_invoice',
      kind: 'api',
      label: 'Elwin sends invoicing information to Lindorff',
      x: 724,
      y: 412,
      apps: ['elwin', 'lindorff'],
    },
    {
      id: 'n_customer_invoice',
      kind: 'customer',
      label: 'Customer receives the invoice',
      x: 1004,
      y: 412,
      apps: ['customer'],
    },
  ],
  edges: [
    edge('n_start', 'n_api_sf'),
    edge('n_api_sf', 'n_email_welcome'),
    edge('n_email_welcome', 'n_email_portal'),
    edge('n_email_welcome', 'n_customer_reads'),
    edge('n_api_sf', 'n_api_licensing'),
    edge('n_api_licensing', 'n_api_invoice'),
    edge('n_api_invoice', 'n_customer_invoice'),
  ],
};

// Version 1 — the first four steps only.
const lifecycleV1: Snapshot = {
  nodes: lifecycleFull.nodes.filter((n) =>
    ['n_start', 'n_api_sf', 'n_email_welcome', 'n_customer_reads'].includes(n.id),
  ),
  edges: [
    edge('n_start', 'n_api_sf'),
    edge('n_api_sf', 'n_email_welcome'),
    edge('n_email_welcome', 'n_customer_reads'),
  ],
};

// Version 2 — billing branch added.
const lifecycleV2: Snapshot = {
  nodes: lifecycleFull.nodes.filter((n) =>
    ['n_start', 'n_api_sf', 'n_email_welcome', 'n_customer_reads', 'n_api_licensing', 'n_api_invoice'].includes(n.id),
  ),
  edges: [
    edge('n_start', 'n_api_sf'),
    edge('n_api_sf', 'n_email_welcome'),
    edge('n_email_welcome', 'n_customer_reads'),
    edge('n_api_sf', 'n_api_licensing'),
    edge('n_api_licensing', 'n_api_invoice'),
  ],
};

// Version 3 — portal email branch + the customer invoice step.
const lifecycleV3: Snapshot = {
  nodes: lifecycleFull.nodes.filter((n) => n.id !== 'n_customer_invoice'),
  edges: lifecycleFull.edges.filter((e) => e.target !== 'n_customer_invoice'),
};

const lifecycleComments: CommentThread[] = [
  {
    id: 'c_1',
    nodeId: 'n_email_portal',
    authorId: USERS.me.id,
    text: 'Update this flow to follow new guidelines',
    createdAt: ago({ days: 3, hours: 2 }),
    resolved: false,
    replies: [
      {
        id: 'c_1_r1',
        authorId: USERS.sarah.id,
        text: 'Good catch — the portal copy is going out before the brand refresh.',
        createdAt: ago({ days: 2, hours: 6 }),
      },
      {
        id: 'c_1_r2',
        authorId: USERS.albert.id,
        text: 'I can take this one, version 4 is already using the updated wording.',
        createdAt: ago({ days: 1, hours: 4 }),
      },
    ],
  },
  {
    id: 'c_2',
    nodeId: 'n_api_invoice',
    authorId: USERS.sarah.id,
    text: 'Should Lindorff receive invoicing data every 15 minutes instead of daily?',
    createdAt: ago({ days: 1, hours: 3 }),
    resolved: false,
    replies: [],
  },
  {
    id: 'c_3',
    nodeId: 'n_api_sf',
    authorId: USERS.albert.id,
    text: 'Retry policy is confirmed with the Salesforce team.',
    createdAt: ago({ hours: 20 }),
    resolved: true,
    replies: [
      {
        id: 'c_3_r1',
        authorId: USERS.me.id,
        text: 'Perfect, closing this thread.',
        createdAt: ago({ hours: 18 }),
      },
    ],
  },
];

function version(
  id: string,
  number: number,
  authorId: string,
  createdAt: string,
  message: string,
  snapshot: Snapshot,
): Version {
  return { id, number, authorId, createdAt, message, snapshot };
}

function activity(
  id: string,
  actorId: string,
  kind: ActivityEvent['kind'],
  text: string,
  createdAt: string,
): ActivityEvent {
  return { id, actorId, kind, text, createdAt };
}

const lifecycle: Workflow = {
  id: 'wf_lifecycle',
  title: 'Customer lifecycle sync',
  description: 'Salesforce → Marketing Cloud journey with the Elwin / Lindorff billing branch.',
  ownerId: USERS.me.id,
  collaborators: [
    { userId: USERS.sarah.id, role: 'editor', addedAt: ago({ days: 12 }) },
    { userId: USERS.john.id, role: 'viewer', addedAt: ago({ days: 9 }) },
    { userId: USERS.albert.id, role: 'editor', addedAt: ago({ days: 6 }) },
  ],
  versions: [
    version('v_life_1', 1, USERS.me.id, ago({ days: 21 }), 'Initial draft of the lifecycle journey', lifecycleV1),
    version(
      'v_life_2',
      2,
      USERS.sarah.id,
      ago({ days: 12, hours: 3 }),
      'Added the Elwin invoicing branch',
      lifecycleV2,
    ),
    version(
      'v_life_3',
      3,
      USERS.albert.id,
      ago({ days: 6, hours: 5 }),
      'Portal email now follows the Customer after the welcome message',
      lifecycleV3,
    ),
    version(
      'v_life_4',
      4,
      USERS.me.id,
      ago({ days: 2, hours: 4 }),
      'Updating flow to follow new guidelines.',
      lifecycleFull,
    ),
  ],
  draft: {
    nodes: lifecycleFull.nodes.map((n) => ({ ...n, apps: [...n.apps] })),
    edges: lifecycleFull.edges.map((e) => ({ ...e })),
  },
  comments: lifecycleComments,
  activity: [
    activity('a_1', USERS.me.id, 'version', 'created Version 4', ago({ days: 2, hours: 4 })),
    activity('a_2', USERS.sarah.id, 'comment', 'commented on “Marketing cloud sends information about the portal”', ago({ days: 2, hours: 6 })),
    activity('a_3', USERS.albert.id, 'version', 'created Version 3', ago({ days: 6, hours: 5 })),
    activity('a_4', USERS.albert.id, 'share', 'was added as an editor', ago({ days: 6 })),
    activity('a_5', USERS.sarah.id, 'version', 'created Version 2', ago({ days: 12, hours: 3 })),
    activity('a_6', USERS.sarah.id, 'share', 'was added as an editor', ago({ days: 12 })),
    activity('a_7', USERS.me.id, 'create', 'created this workflow', ago({ days: 21 })),
  ],
  starredBy: [USERS.me.id, USERS.sarah.id],
  shareId: 'abc123',
  templateId: PRIMARY_TEMPLATE.id,
  createdAt: ago({ days: 21 }),
  updatedAt: ago({ days: 2, hours: 4 }),
  lastEditedBy: USERS.me.id,
};

const onboardingBase = ONBOARDING_TEMPLATE.snapshot;
const onboardingV1 = subsetSnapshot(onboardingBase, ['o_start', 'o_sf', 'o_welcome', 'o_open']);

const onboarding: Workflow = {
  id: 'wf_onboarding',
  title: 'Customer onboarding',
  description: 'Provision the account, welcome the customer and prepare the first invoice.',
  ownerId: USERS.sarah.id,
  collaborators: [
    { userId: USERS.me.id, role: 'editor', addedAt: ago({ days: 8 }) },
    { userId: USERS.liam.id, role: 'viewer', addedAt: ago({ days: 5 }) },
  ],
  versions: [
    version('v_onb_1', 1, USERS.sarah.id, ago({ days: 16 }), 'Welcome journey skeleton', onboardingV1),
    version(
      'v_onb_2',
      2,
      USERS.me.id,
      ago({ days: 8, hours: 2 }),
      'Added the invoice branch and the 3 day condition',
      onboardingBase,
    ),
  ],
  draft: {
    nodes: onboardingBase.nodes.map((n) => ({ ...n, apps: [...n.apps] })),
    edges: onboardingBase.edges.map((e) => ({ ...e })),
  },
  comments: [
    {
      id: 'c_onb_1',
      nodeId: 'o_condition',
      authorId: USERS.me.id,
      text: 'Can we make the wait window configurable per plan?',
      createdAt: ago({ days: 4, hours: 2 }),
      resolved: false,
      replies: [
        {
          id: 'c_onb_1_r1',
          authorId: USERS.sarah.id,
          text: 'Yes — I will expose it as a parameter in the next version.',
          createdAt: ago({ days: 3, hours: 21 }),
        },
      ],
    },
  ],
  activity: [
    activity('a_onb_1', USERS.me.id, 'version', 'created Version 2', ago({ days: 8, hours: 2 })),
    activity('a_onb_2', USERS.me.id, 'comment', 'commented on “If the customer opens in 3 days”', ago({ days: 4, hours: 2 })),
    activity('a_onb_3', USERS.sarah.id, 'version', 'created Version 1', ago({ days: 16 })),
    activity('a_onb_4', USERS.sarah.id, 'create', 'created this workflow from a template', ago({ days: 16 })),
  ],
  starredBy: [USERS.me.id],
  shareId: 'onb842',
  templateId: ONBOARDING_TEMPLATE.id,
  createdAt: ago({ days: 16 }),
  updatedAt: ago({ days: 8, hours: 2 }),
  lastEditedBy: USERS.me.id,
};

const invoiceBase = INVOICE_TEMPLATE.snapshot;
const invoiceV1 = subsetSnapshot(invoiceBase, ['i_start', 'i_elwin', 'i_email', 'i_condition']);

const invoiceApproval: Workflow = {
  id: 'wf_invoice',
  title: 'Invoice approval routing',
  description: 'Finance approval loop between Elwin and Salesforce, with customer notifications.',
  ownerId: USERS.me.id,
  collaborators: [
    { userId: USERS.maya.id, role: 'viewer', addedAt: ago({ days: 3 }) },
    { userId: USERS.sarah.id, role: 'editor', addedAt: ago({ days: 10 }) },
  ],
  versions: [
    version('v_inv_1', 1, USERS.me.id, ago({ days: 10 }), 'Approval loop draft', invoiceV1),
    version(
      'v_inv_2',
      2,
      USERS.sarah.id,
      ago({ days: 3, hours: 6 }),
      'Added approval outcomes and customer notification',
      invoiceBase,
    ),
  ],
  draft: {
    nodes: invoiceBase.nodes.map((n) => ({ ...n, apps: [...n.apps] })),
    edges: invoiceBase.edges.map((e) => ({ ...e })),
  },
  comments: [],
  activity: [
    activity('a_inv_1', USERS.sarah.id, 'version', 'created Version 2', ago({ days: 3, hours: 6 })),
    activity('a_inv_2', USERS.me.id, 'share', 'invited Maya Patel as a viewer', ago({ days: 3 })),
    activity('a_inv_3', USERS.me.id, 'create', 'created this workflow', ago({ days: 10 })),
  ],
  starredBy: [USERS.me.id, USERS.maya.id],
  shareId: 'inv911',
  templateId: INVOICE_TEMPLATE.id,
  createdAt: ago({ days: 10 }),
  updatedAt: ago({ days: 3, hours: 6 }),
  lastEditedBy: USERS.sarah.id,
};

// Workflow owned by Albert where the signed-in user is only a viewer.
const leadNodes: FlowNode[] = [
  { id: 'l_start', kind: 'start', label: 'Start', x: 24, y: 210, apps: [] },
  {
    id: 'l_api',
    kind: 'api',
    label: 'Salesforce receives the new lead from the website',
    x: 164,
    y: 164,
    apps: ['salesforce'],
  },
  {
    id: 'l_cond',
    kind: 'condition',
    label: 'If the lead has more than 100 employees',
    x: 464,
    y: 164,
    apps: ['condition'],
  },
  {
    id: 'l_email',
    kind: 'email',
    label: 'Marketing cloud sends the enterprise sequence',
    x: 764,
    y: 40,
    apps: ['marketing', 'customer'],
  },
  {
    id: 'l_customer',
    kind: 'customer',
    label: 'Customer books a demo with sales',
    x: 764,
    y: 300,
    apps: ['customer', 'salesforce'],
  },
];
const leadEdges: FlowEdge[] = [
  { id: 'l_e1', source: 'l_start', target: 'l_api' },
  { id: 'l_e2', source: 'l_api', target: 'l_cond' },
  { id: 'l_e3', source: 'l_cond', target: 'l_email', label: 'Enterprise' },
  { id: 'l_e4', source: 'l_cond', target: 'l_customer', label: 'SMB' },
];
const leadSnapshot: Snapshot = { nodes: leadNodes, edges: leadEdges };
const leadV1 = subsetSnapshot(leadSnapshot, ['l_start', 'l_api', 'l_cond', 'l_email']);

const leadRouting: Workflow = {
  id: 'wf_leads',
  title: 'Lead routing automation',
  description: 'Route inbound leads to the right sequence based on company size.',
  ownerId: USERS.albert.id,
  collaborators: [
    { userId: USERS.me.id, role: 'viewer', addedAt: ago({ days: 2 }) },
    { userId: USERS.john.id, role: 'editor', addedAt: ago({ days: 7 }) },
  ],
  versions: [
    version('v_lead_1', 1, USERS.albert.id, ago({ days: 7 }), 'First routing logic', leadV1),
    version('v_lead_2', 2, USERS.albert.id, ago({ days: 2, hours: 5 }), 'SMB path now books a demo', leadSnapshot),
  ],
  draft: {
    nodes: leadNodes.map((n) => ({ ...n, apps: [...n.apps] })),
    edges: leadEdges.map((e) => ({ ...e })),
  },
  comments: [
    {
      id: 'c_lead_1',
      nodeId: 'l_email',
      authorId: USERS.john.id,
      text: 'Enterprise sequence needs the new pricing page link.',
      createdAt: ago({ hours: 30 }),
      resolved: false,
      replies: [],
    },
  ],
  activity: [
    activity('a_lead_1', USERS.albert.id, 'version', 'created Version 2', ago({ days: 2, hours: 5 })),
    activity('a_lead_2', USERS.albert.id, 'share', 'invited you as a viewer', ago({ days: 2 })),
    activity('a_lead_3', USERS.albert.id, 'create', 'created this workflow', ago({ days: 7 })),
  ],
  starredBy: [USERS.albert.id],
  shareId: 'lead77',
  createdAt: ago({ days: 7 }),
  updatedAt: ago({ days: 2, hours: 5 }),
  lastEditedBy: USERS.albert.id,
};

export function createSeedWorkflows(): Workflow[] {
  return [lifecycle, onboarding, invoiceApproval, leadRouting];
}

export function createSeedUsers(): User[] {
  return SEED_USERS.map((u) => ({ ...u, gradient: [...u.gradient] as [string, string] }));
}
