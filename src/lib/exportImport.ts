import { jsPDF } from 'jspdf';
import type { ImportedWorkflowData, Snapshot, User, Workflow } from '../types/workflow';
import { snapshotToSvg, svgToPngDataUrl } from './renderSvg';
import { formatLongDate } from './time';
import { slugify } from './id';
import { sanitizeSnapshot } from './versioning';
import { nodeSize } from './graph';

export function downloadBlob(content: BlobPart, filename: string, type = 'application/octet-stream') {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1200);
}

export function downloadDataUrl(dataUrl: string, filename: string) {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function downloadFile(filename: string, content: string | BlobPart, type: string) {
  downloadBlob(content, filename, type);
}

// --- JSON ---------------------------------------------------------------------------------

export function triggerDownload(content: string, filename: string, mime: string) {
  downloadFile(filename, content, mime);
}

export function serializeWorkflow(workflow: Workflow, users: User[]): string {
  const nameOf = (id: string) => users.find((u) => u.id === id)?.name ?? 'Unknown user';
  const payload = {
    format: 'flow.workflow',
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    title: workflow.title,
    description: workflow.description,
    ownerName: nameOf(workflow.ownerId),
    draft: workflow.draft,
    versions: [...workflow.versions]
      .sort((a, b) => a.number - b.number)
      .map((v) => ({
        number: v.number,
        authorName: nameOf(v.authorId),
        createdAt: v.createdAt,
        message: v.message,
        snapshot: v.snapshot,
      })),
    comments: workflow.comments.map((c) => ({
      nodeId: c.nodeId,
      authorName: nameOf(c.authorId),
      text: c.text,
      createdAt: c.createdAt,
      replies: c.replies.map((r) => ({
        authorName: nameOf(r.authorId),
        text: r.text,
        createdAt: r.createdAt,
      })),
    })),
  };
  return JSON.stringify(payload, null, 2);
}

function isSnapshotLike(value: unknown): value is Snapshot {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as { nodes?: unknown; edges?: unknown };
  return Array.isArray(candidate.nodes) && Array.isArray(candidate.edges);
}

/** Accepts both our own export format and a plain { title, nodes, edges } file. */
export function parseWorkflowFile(text: string): { ok: true; data: ImportedWorkflowData } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: 'That file is not valid JSON.' };
  }
  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'The JSON must contain a workflow object.' };
  }
  const raw = parsed as Record<string, unknown>;
  const title = typeof raw.title === 'string' && raw.title.trim() ? raw.title : 'Imported workflow';
  const description = typeof raw.description === 'string' ? raw.description : undefined;
  const ownerName = typeof raw.ownerName === 'string' ? raw.ownerName : undefined;

  const rawVersions = Array.isArray(raw.versions) ? raw.versions : [];
  const versions: ImportedWorkflowData['versions'] = [];
  rawVersions.forEach((entry, index) => {
    if (!entry || typeof entry !== 'object') return;
    const item = entry as Record<string, unknown>;
    const snapshot = isSnapshotLike(item.snapshot) ? sanitizeSnapshot(item.snapshot) : null;
    if (!snapshot || snapshot.nodes.length === 0) return;
    versions.push({
      number: typeof item.number === 'number' ? item.number : index + 1,
      authorName: typeof item.authorName === 'string' ? item.authorName : ownerName,
      createdAt: typeof item.createdAt === 'string' ? item.createdAt : undefined,
      message: typeof item.message === 'string' ? item.message : undefined,
      snapshot,
    });
  });

  let draft: Snapshot | undefined;
  if (isSnapshotLike(raw.draft)) draft = sanitizeSnapshot(raw.draft);
  else if (isSnapshotLike(raw.snapshot)) draft = sanitizeSnapshot(raw.snapshot);
  else if (isSnapshotLike(raw)) draft = sanitizeSnapshot(raw);

  if (!draft && versions.length === 0) {
    return { ok: false, error: 'No nodes or versions were found in this file.' };
  }
  if (!draft && versions.length) draft = versions[versions.length - 1].snapshot;

  const comments: ImportedWorkflowData['comments'] = Array.isArray(raw.comments)
    ? raw.comments
        .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
        .filter((c) => typeof c.nodeId === 'string' && typeof c.text === 'string')
        .map((c) => ({
          nodeId: c.nodeId as string,
          authorName: typeof c.authorName === 'string' ? c.authorName : undefined,
          text: c.text as string,
          createdAt: typeof c.createdAt === 'string' ? c.createdAt : undefined,
          replies: Array.isArray(c.replies)
            ? c.replies
                .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
                .filter((r) => typeof r.text === 'string')
                .map((r) => ({
                  authorName: typeof r.authorName === 'string' ? r.authorName : undefined,
                  text: r.text as string,
                  createdAt: typeof r.createdAt === 'string' ? r.createdAt : undefined,
                }))
            : [],
        }))
    : [];

  return {
    ok: true,
    data: { title, description, ownerName, draft, versions, comments },
  };
}

export function workflowFilename(workflow: Workflow, extension: string): string {
  return `${slugify(workflow.title)}.${extension}`;
}

// --- PNG ----------------------------------------------------------------------------------

export async function exportWorkflowPng(snapshot: Snapshot, filename: string): Promise<void> {
  const svg = snapshotToSvg(snapshot, { padding: 80 });
  const dataUrl = await svgToPngDataUrl(svg, 2);
  downloadDataUrl(dataUrl, filename.endsWith('.png') ? filename : `${filename}.png`);
}

// --- PDF ----------------------------------------------------------------------------------

export async function exportWorkflowPdf(
  workflow: Workflow,
  users: User[],
  snapshot: Snapshot,
  filename: string,
): Promise<void> {
  const doc = new jsPDF({ unit: 'pt', format: 'a4', orientation: 'portrait' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 48;

  doc.setFillColor(248, 248, 250);
  doc.rect(0, 0, pageWidth, pageHeight, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(124, 108, 246);
  doc.text('FLOW · WORKFLOW SUMMARY', margin, 58);

  doc.setFontSize(24);
  doc.setTextColor(25, 25, 34);
  const titleLines = doc.splitTextToSize(workflow.title, pageWidth - margin * 2);
  doc.text(titleLines, margin, 90);

  let cursorY = 90 + titleLines.length * 28;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  doc.setTextColor(91, 91, 107);
  if (workflow.description) {
    const descriptionLines = doc.splitTextToSize(workflow.description, pageWidth - margin * 2);
    doc.text(descriptionLines, margin, cursorY);
    cursorY += descriptionLines.length * 15 + 12;
  }

  const owner = users.find((u) => u.id === workflow.ownerId)?.name ?? 'Unknown';
  const latest = [...workflow.versions].sort((a, b) => b.number - a.number)[0];
  const meta = [
    `Owner: ${owner}`,
    `Versions: ${workflow.versions.length}`,
    `Steps: ${snapshot.nodes.length}`,
    `Connections: ${snapshot.edges.length}`,
    `Last edited: ${formatLongDate(workflow.updatedAt)}`,
  ];
  doc.setFontSize(9.5);
  doc.setTextColor(109, 109, 124);
  doc.text(meta.join('    ·    '), margin, cursorY);
  cursorY += 26;

  // Diagram
  const svg = snapshotToSvg(snapshot, { padding: 56 });
  const png = await svgToPngDataUrl(svg, 2);
  const image = new Image();
  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error('Unable to render the workflow diagram'));
    image.src = png;
  });
  const maxWidth = pageWidth - margin * 2;
  const maxHeight = 300;
  const ratio = Math.min(maxWidth / image.width, maxHeight / image.height);
  const drawWidth = image.width * ratio;
  const drawHeight = image.height * ratio;
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(margin - 8, cursorY - 8, drawWidth + 16, drawHeight + 16, 10, 10, 'F');
  doc.addImage(png, 'PNG', margin, cursorY, drawWidth, drawHeight);
  cursorY += drawHeight + 32;

  // Version history
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(25, 25, 34);
  doc.text('Version history', margin, cursorY);
  cursorY += 18;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  const sorted = [...workflow.versions].sort((a, b) => b.number - a.number);
  for (const version of sorted.slice(0, 8)) {
    if (cursorY > pageHeight - 90) {
      doc.addPage();
      cursorY = 60;
    }
    const authorName = users.find((u) => u.id === version.authorId)?.name ?? 'Unknown';
    const isCurrent = latest?.id === version.id;
    doc.setTextColor(37, 99, 235);
    doc.setFont('helvetica', 'bold');
    doc.text(`v${version.number}${isCurrent ? ' (Current)' : ''}`, margin, cursorY);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(91, 91, 107);
    doc.text(`${authorName} · ${formatLongDate(version.createdAt)}`, margin + 74, cursorY);
    const message = doc.splitTextToSize(version.message, maxWidth - 74);
    doc.setTextColor(37, 37, 48);
    doc.text(message[0], margin + 74, cursorY + 13);
    cursorY += 32;
  }

  // Activity
  if (cursorY < pageHeight - 120) {
    cursorY += 4;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(25, 25, 34);
    doc.text('Recent activity', margin, cursorY);
    cursorY += 18;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    for (const event of workflow.activity.slice(0, 6)) {
      const actor = users.find((u) => u.id === event.actorId)?.name ?? 'Unknown';
      doc.setTextColor(91, 91, 107);
      const line = doc.splitTextToSize(`${actor} ${event.text}`, maxWidth - 10)[0];
      doc.text(`•  ${line}`, margin, cursorY);
      cursorY += 14;
    }
  }

  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page);
    doc.setFontSize(8);
    doc.setTextColor(163, 163, 176);
    doc.text(`Flow · ${workflow.title}`, margin, pageHeight - 28);
    doc.text(`Page ${page} of ${pages}`, pageWidth - margin, pageHeight - 28, { align: 'right' });
  }

  // Use our own download path (jsPDF's save() relies on file-saver/window.open fallbacks).
  const blob = doc.output('blob');
  downloadBlob(blob, filename.endsWith('.pdf') ? filename : `${filename}.pdf`, 'application/pdf');
}

// --- CSV of node positions (bonus export) --------------------------------------------------

export function snapshotToCsv(snapshot: Snapshot): string {
  const rows = [['id', 'kind', 'label', 'apps', 'x', 'y']];
  for (const node of snapshot.nodes) {
    const size = nodeSize(node);
    rows.push([node.id, node.kind, node.label, node.apps.join('|'), String(node.x), String(node.y + size.h)]);
  }
  return rows
    .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
    .join('\n');
}

// --- Clipboard / drag & drop helpers ------------------------------------------------------

export function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Unable to read the file'));
    reader.readAsText(file);
  });
}

export function readDroppedJson(file: File): Promise<{ ok: true; name: string; text: string } | { ok: false; error: string }> {
  const looksJson = file.name.toLowerCase().endsWith('.json') || file.type === 'application/json';
  if (!looksJson) {
    return Promise.resolve({ ok: false, error: 'Drop a .json workflow file to import it.' });
  }
  return readFileAsText(file).then(
    (text) => ({ ok: true as const, name: file.name, text }),
    () => ({ ok: false as const, error: 'Unable to read that file.' }),
  );
}
