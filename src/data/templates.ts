import type { AppKey, FlowNode, NodeKind, Snapshot, WorkflowTemplate } from '../types/workflow';

function node(id: string, kind: NodeKind, label: string, x: number, y: number, apps: AppKey[] = []): FlowNode {
  return { id, kind, label, x, y, apps };
}

export function edge(source: string, target: string, label?: string) {
  return { id: `edge_${source}_${target}`, source, target, label };
}

const salesforceMarketing: Snapshot = {
  nodes: [
    node('n_start', 'start', 'Start', 24, 296),
    node('n_api_sf', 'api', 'Salesforce sends customer information to Marketing cloud', 164, 250, [
      'salesforce',
      'marketing',
    ]),
    node('n_email_welcome', 'email', 'Marketing cloud welcomes Customer', 444, 150, ['marketing', 'customer']),
    node('n_email_portal', 'email', 'Marketing cloud sends information about the portal to the Customer', 724, 36, [
      'marketing',
      'customer',
    ]),
    node('n_customer_reads', 'customer', 'Customer reads email', 724, 262, ['customer']),
    node('n_api_licensing', 'api', 'Salesforce sends licensing information to Elwin', 444, 382, [
      'salesforce',
      'elwin',
    ]),
    node('n_api_invoice', 'api', 'Elwin sends invoicing information to Lindorff', 724, 382, ['elwin', 'lindorff']),
    node('n_customer_invoice', 'customer', 'Customer receives the invoice from Lindorff', 1004, 382, ['customer']),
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

const customerOnboarding: Snapshot = {
  nodes: [
    node('o_start', 'start', 'Start', 24, 240),
    node('o_sf', 'api', 'Salesforce creates the new customer account', 164, 190, ['salesforce']),
    node('o_welcome', 'email', 'Marketing cloud sends the welcome email', 464, 190, ['marketing', 'customer']),
    node('o_open', 'customer', 'Customer opens the welcome email', 764, 60, ['customer']),
    node('o_invoice', 'api', 'Elwin prepares the first invoice', 464, 390, ['elwin', 'salesforce']),
    node('o_receive', 'customer', 'Customer receives the invoice', 764, 390, ['customer']),
    node('o_condition', 'condition', 'If the customer opens in 3 days', 764, 225, ['condition']),
  ],
  edges: [
    edge('o_start', 'o_sf'),
    edge('o_sf', 'o_welcome'),
    edge('o_welcome', 'o_open'),
    edge('o_welcome', 'o_condition'),
    edge('o_sf', 'o_invoice'),
    edge('o_invoice', 'o_receive'),
  ],
};

const invoiceApproval: Snapshot = {
  nodes: [
    node('i_start', 'start', 'Start', 24, 300),
    node('i_elwin', 'api', 'Elwin creates the invoice record', 164, 250, ['elwin']),
    node('i_email', 'email', 'Marketing cloud requests approval from the owner', 464, 250, [
      'marketing',
      'salesforce',
    ]),
    node('i_condition', 'condition', 'If the invoice is approved', 764, 250, ['condition']),
    node('i_paid', 'api', 'Salesforce marks the invoice as paid', 1064, 130, ['salesforce', 'elwin']),
    node('i_notify', 'customer', 'Customer is notified about the outcome', 1064, 382, ['customer']),
  ],
  edges: [
    edge('i_start', 'i_elwin'),
    edge('i_elwin', 'i_email'),
    edge('i_email', 'i_condition'),
    edge('i_condition', 'i_paid', 'Approved'),
    edge('i_condition', 'i_notify', 'Declined'),
  ],
};

export const WORKFLOW_TEMPLATES: WorkflowTemplate[] = [
  {
    id: 'tpl-salesforce-marketing',
    name: 'Salesforce to Marketing Cloud',
    description: 'Sync customer records from Salesforce into a Marketing Cloud welcome journey.',
    accent: '#F97316',
    category: 'Marketing ops',
    snapshot: salesforceMarketing,
  },
  {
    id: 'tpl-onboarding',
    name: 'Customer Onboarding',
    description: 'Provision accounts, send the welcome series and trigger the first invoice.',
    accent: '#00A1E0',
    category: 'Lifecycle',
    snapshot: customerOnboarding,
  },
  {
    id: 'tpl-invoice-approval',
    name: 'Invoice Approval',
    description: 'Route invoices for approval, then update Salesforce and notify the customer.',
    accent: '#8B5CF6',
    category: 'Finance',
    snapshot: invoiceApproval,
  },
];

export function templateById(id: string): WorkflowTemplate | undefined {
  return WORKFLOW_TEMPLATES.find((t) => t.id === id);
}

export const PRIMARY_TEMPLATE = WORKFLOW_TEMPLATES[0];
export const ONBOARDING_TEMPLATE = WORKFLOW_TEMPLATES[1];
export const INVOICE_TEMPLATE = WORKFLOW_TEMPLATES[2];
