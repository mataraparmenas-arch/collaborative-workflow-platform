/**
 * Dev-only smoke test: mounts the real App in jsdom, exercises every core flow
 * (versioning, canvas edits, comments, sharing, duplication, import/export,
 * permissions, persistence) and asserts the store + DOM state.
 *
 *   npx tsx scripts/smoke.tsx
 */
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
  url: 'http://localhost:5173/',
  pretendToBeVisual: true,
});

const g = globalThis as unknown as Record<string, unknown>;
g.window = dom.window;
g.document = dom.window.document;
Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true });
g.HTMLElement = dom.window.HTMLElement;
g.Element = dom.window.Element;
g.Node = dom.window.Node;
g.Event = dom.window.Event;
g.MouseEvent = dom.window.MouseEvent;
g.KeyboardEvent = dom.window.KeyboardEvent;
g.PointerEvent = dom.window.MouseEvent;
g.CustomEvent = dom.window.CustomEvent;
g.getComputedStyle = dom.window.getComputedStyle;
g.requestAnimationFrame = (cb: FrameRequestCallback) => setTimeout(() => cb(Date.now()), 16);
g.cancelAnimationFrame = (id: number) => clearTimeout(id);
Object.defineProperty(globalThis, 'localStorage', { value: dom.window.localStorage, configurable: true });
Object.defineProperty(dom.window, 'matchMedia', { value: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), configurable: true });
Object.defineProperty(dom.window.HTMLElement.prototype, 'clientWidth', { value: 1200, configurable: true });
Object.defineProperty(dom.window.HTMLElement.prototype, 'clientHeight', { value: 700, configurable: true });

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
g.ResizeObserver = ResizeObserverStub;
dom.window.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver;

const { useWorkflowStore } = await import('../src/store/workflowStore');
const { createSeedWorkflows } = await import('../src/data/seed');
const { createSeedUsers } = await import('../src/data/users');
const { parseWorkflowFile, serializeWorkflow } = await import('../src/lib/exportImport');
const { snapshotToSvg } = await import('../src/lib/renderSvg');
const { diffVersions, summarizeDiff } = await import('../src/lib/versioning');
const React = (await import('react')).default;
const { createRoot } = await import('react-dom/client');
const App = (await import('../src/App')).default;
const { act } = await import('react');
g.IS_REACT_ACT_ENVIRONMENT = true;
dom.window.IS_REACT_ACT_ENVIRONMENT = true;

const results: { name: string; ok: boolean; detail?: string }[] = [];
function check(name: string, condition: boolean, detail?: string) {
  results.push({ name, ok: condition, detail });
  if (!condition) console.error(`  ✗ ${name}${detail ? ` — ${detail}` : ''}`);
  else console.log(`  ✓ ${name}`);
}

const root = createRoot(dom.window.document.getElementById('root') as HTMLElement);
await act(async () => {
  root.render(React.createElement(App));
});
await act(async () => {
  await new Promise((r) => setTimeout(r, 60));
});

const bodyText = () => dom.window.document.body.textContent ?? '';
const store = () => useWorkflowStore.getState();

console.log('\nDashboard');
check('dashboard renders hero', bodyText().includes('Good morning'), bodyText().slice(0, 120));
check('seeded workflows are listed', (dom.window.document.body.textContent ?? '').includes('Customer lifecycle sync'));
check('seed has 4 workflows and 4 versions on the primary', store().workflows.length === 4 && store().workflows[0].versions.length === 4);

console.log('\nOpen workflow');
await act(async () => {
  store().openWorkflow('wf_lifecycle');
  await new Promise((r) => setTimeout(r, 80));
});
check('canvas shows flow title', bodyText().includes('Customer lifecycle sync'));
check('top bar has version switcher', bodyText().includes('Version 4 (Current)'));
check('version detail card visible', bodyText().includes('Submitted by John Smith on'));
check('version timeline shows 4 versions', bodyText().includes('4 versions'));
check('node labels rendered', bodyText().includes('Salesforce sends customer information to Marketing cloud'));

console.log('\nVersion switching');
const wf = () => store().workflows.find((w) => w.id === 'wf_lifecycle')!;
const v2 = wf().versions.find((v) => v.number === 2)!;
await act(async () => {
  store().viewVersion(v2.id);
  await new Promise((r) => setTimeout(r, 60));
});
check('viewing Version 2 sets activeVersionId', store().activeVersionId === v2.id);
check('read-only banner shown', bodyText().includes('Viewing Version 2'));
const addWhileHistory = await act(async () => store().addNode('email'));
check('cannot add nodes while viewing history', addWhileHistory === null);
await act(async () => {
  store().viewVersion(null);
  await new Promise((r) => setTimeout(r, 40));
});
check('returns to current version', wf().versions.find((v) => v.id === store().activeVersionId)?.id === wf().versions[3].id);

console.log('\nEditing + versions');
const before = wf().draft.nodes.length;
const nodeId = await act(async () => store().addNode('email', { x: 40, y: 40 }));
check('addNode created a node', Boolean(nodeId) && wf().draft.nodes.length === before + 1);
await act(async () => store().updateNode(nodeId!, { label: 'Marketing cloud sends a nudge to Customer' }));
check('updateNode changed the label', wf().draft.nodes.find((n) => n.id === nodeId)?.label === 'Marketing cloud sends a nudge to Customer');
await act(async () => store().moveNode(nodeId!, 260, 512));
check('moveNode moved it', wf().draft.nodes.find((n) => n.id === nodeId)?.x === 260);
const v5 = await act(async () => store().saveVersion('Smoke test change'));
check('saveVersion created Version 5', v5?.number === 5 && wf().versions.length === 5);
const zoomDelta = diffVersions(wf().versions[3].snapshot, wf().draft);
check('diff detects the change', zoomDelta.nodesAdded.length === 1, summarizeDiff(zoomDelta));
await act(async () => store().restoreVersion(wf().versions[0].id));
check('restoreVersion appended Version 6', wf().versions.length === 6 && wf().versions[5].message.includes('Restored Version 1'));
check('restore replaced the draft', wf().draft.nodes.length === wf().versions[0].snapshot.nodes.length);

console.log('\nComments');
const commentNode = wf().draft.nodes[0].id;
await act(async () => store().addComment(commentNode, 'Smoke comment from the test'));
const thread = wf().comments.find((c) => c.text === 'Smoke comment from the test');
check('comment added', Boolean(thread));
await act(async () => store().addReply(thread!.id, 'A reply'));
check('reply added', wf().comments.find((c) => c.id === thread!.id)!.replies.length === 1);
await act(async () => store().toggleResolve(thread!.id));
check('comment resolved', wf().comments.find((c) => c.id === thread!.id)!.resolved === true);

console.log('\nSharing + permissions');
const invite = await act(async () => store().addCollaborator('new.person@example.com', 'viewer'));
check('invite succeeds for owner', invite.ok, invite.error);
const invited = wf().collaborators.find((c) => c.userId.includes('new_person_example_com'));
check('collaborator stored', Boolean(invited), JSON.stringify(wf().collaborators));
const duplicate = await act(async () => store().duplicateWorkflow('wf_lifecycle'));
const copy = store().workflows.find((w) => w.id === duplicate)!;
check('duplicate created “Copy of …”', copy.title === 'Copy of Customer lifecycle sync');
check('duplicate remapped node ids', copy.draft.nodes.slice(0, 5).every((n, i) => n.id !== wf().draft.nodes[i]?.id));
check('duplicate has same version count', copy.versions.length === wf().versions.length);

// Switch to the viewer-only workflow
await act(async () => {
  store().openWorkflow('wf_leads');
  await new Promise((r) => setTimeout(r, 40));
});
const leadNodeCount = store().workflows.find((w) => w.id === 'wf_leads')!.draft.nodes.length;
const viewerAdd = await act(async () => store().addNode('email'));
check('viewer cannot add nodes', viewerAdd === null);
check('viewer node count unchanged', store().workflows.find((w) => w.id === 'wf_leads')!.draft.nodes.length === leadNodeCount);
const viewerDelete = await act(async () => {
  store().deleteWorkflow('wf_leads');
});
check('viewer cannot delete workflow', Boolean(store().workflows.find((w) => w.id === 'wf_leads')));
const viewerComment = await act(async () => {
  store().addComment(store().workflows.find((w) => w.id === 'wf_leads')!.draft.nodes[0].id, 'Viewer comment');
});
check('viewer can comment', store().workflows.find((w) => w.id === 'wf_leads')!.comments.some((c) => c.text === 'Viewer comment'));

console.log('\nRendering UI panels');
await act(async () => {
  store().openWorkflow('wf_lifecycle');
  await new Promise((r) => setTimeout(r, 40));
});
await act(async () => {
  store().setCommentsOpen(true);
  await new Promise((r) => setTimeout(r, 40));
});
check('comments panel renders', bodyText().includes('Comments') && bodyText().includes('New comment'));
await act(async () => {
  store().setCommentsOpen(false);
  store().setActivityOpen(true);
  await new Promise((r) => setTimeout(r, 40));
});
check('activity feed renders', bodyText().includes('Activity') && bodyText().includes('created Version 4'));
await act(async () => {
  store().setActivityOpen(false);
  await new Promise((r) => setTimeout(r, 40));
});
const anyNode = store().workflows.find((w) => w.id === 'wf_lifecycle')!.draft.nodes[1];
await act(async () => {
  store().selectNode(anyNode.id);
  await new Promise((r) => setTimeout(r, 40));
});
check('node inspector renders', bodyText().includes('Step inspector'));
await act(async () => {
  store().selectNode(null);
  store().setVersionsOpen(true);
  await new Promise((r) => setTimeout(r, 60));
});
check('version history panel renders', bodyText().includes('Version history'));
await act(async () => {
  store().setVersionsOpen(false);
  await new Promise((r) => setTimeout(r, 40));
});

console.log('\nExport / import round trip');
const exported = serializeWorkflow(wf(), store().users);
check('serialized JSON contains versions', exported.includes('"versions"') && exported.includes('Customer lifecycle sync'));
const parsed = parseWorkflowFile(exported);
check('parseWorkflowFile accepts export', parsed.ok);
if (parsed.ok) {
  const countBefore = store().workflows.length;
  const importedId = await act(async () => store().importWorkflow(parsed.data));
  const imported = store().workflows.find((w) => w.id === importedId)!;
  check('imported workflow created', Boolean(imported) && store().workflows.length === countBefore + 1);
  check('imported keeps version count', imported?.versions.length === wf().versions.length, `${imported?.versions.length} vs ${wf().versions.length}`);
  check('imported keeps node count', imported?.draft.nodes.length === wf().draft.nodes.length);
  check('imported keeps comments', imported?.comments.length === wf().comments.length);
}
const badParse = parseWorkflowFile('{ not json');
check('parseWorkflowFile rejects invalid JSON', !badParse.ok);
const svg = snapshotToSvg(wf().draft);
check('SVG export has nodes', svg.includes('<svg') && svg.includes('Salesforce'));

console.log('\nPersistence');
await new Promise((r) => setTimeout(r, 700));
const raw = dom.window.localStorage.getItem('flow-platform:state:v1');
check('state written to localStorage', Boolean(raw) && raw!.includes('Customer lifecycle sync'));
check('save status is saved', store().saveStatus === 'saved');

console.log('\nDeletion');
const fresh = store().workflows[0];
if (fresh.ownerId === store().currentUser.id) {
  await act(async () => store().deleteWorkflow(fresh.id));
  check('owner can delete workflow', !store().workflows.find((w) => w.id === fresh.id));
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (failed.length > 0) {
  console.error('FAILED:', failed.map((f) => f.name).join(', '));
  process.exit(1);
}
process.exit(0);
