import { useState } from 'react';
import type { jsPDF as JsPdfType } from 'jspdf';
import { Download, FileImage, FileJson, FileText, Loader2 } from 'lucide-react';
import clsx from 'clsx';
import type { Workflow } from '../types/workflow';
import { useWorkflowStore } from '../store/workflowStore';
import {
  exportWorkflowPng,
  serializeWorkflow,
  triggerDownload,
  workflowFilename,
} from '../lib/exportImport';
import { Modal } from './ui/Modal';
import { formatLongDate } from '../lib/time';

interface Props {
  workflow: Workflow;
  open: boolean;
  onClose: () => void;
  filenameBase?: string;
}

let pdfModule: Promise<{ jsPDF: typeof JsPdfType }> | null = null;
function loadPdf() {
  if (!pdfModule) pdfModule = import('jspdf') as unknown as Promise<{ jsPDF: typeof JsPdfType }>;
  return pdfModule;
}

export function ExportModal({ workflow, open, onClose, filenameBase }: Props) {
  const users = useWorkflowStore((s) => s.users);
  const pushToast = useWorkflowStore((s) => s.pushToast);
  const [busy, setBusy] = useState<'json' | 'png' | 'pdf' | null>(null);

  const base = filenameBase ?? workflowFilename(workflow, 'json').replace('.json', '');

  const toastError = (description: string) =>
    pushToast({ title: 'Export failed', description, tone: 'error', icon: 'alert' });

  const handleJson = () => {
    setBusy('json');
    try {
      triggerDownload(serializeWorkflow(workflow, users), `${base}.json`, 'application/json');
      pushToast({
        title: 'Workflow exported',
        description: `${base}.json downloaded.`,
        tone: 'success',
        icon: 'check',
      });
      onClose();
    } catch {
      toastError('The browser blocked the download.');
    } finally {
      setBusy(null);
    }
  };

  const handlePng = async () => {
    setBusy('png');
    try {
      await exportWorkflowPng(workflow.draft, `${base}.png`);
      pushToast({ title: 'PNG exported', description: 'High-resolution canvas snapshot saved.', tone: 'success', icon: 'check' });
      onClose();
    } catch {
      toastError('The canvas could not be rendered to an image.');
    } finally {
      setBusy(null);
    }
  };

  const handlePdf = async () => {
    setBusy('pdf');
    try {
      await loadPdf();
      const { exportWorkflowPdf } = await import('../lib/exportImport');
      await exportWorkflowPdf(workflow, users, workflow.draft, `${base}-summary.pdf`);
      pushToast({ title: 'PDF summary exported', description: 'Includes diagram, versions and activity.', tone: 'success', icon: 'check' });
      onClose();
    } catch {
      toastError('The PDF could not be generated.');
    } finally {
      setBusy(null);
    }
  };

  const options = [
    {
      id: 'json' as const,
      icon: FileJson,
      title: 'JSON workflow',
      description: 'Full fidelity — versions, comments and collaborators. Re-import any time.',
      meta: `${workflow.versions.length} versions`,
      action: handleJson,
    },
    {
      id: 'png' as const,
      icon: FileImage,
      title: 'PNG canvas',
      description: 'A 2× snapshot of the current canvas, perfect for specs and slides.',
      meta: '2× resolution',
      action: handlePng,
    },
    {
      id: 'pdf' as const,
      icon: FileText,
      title: 'PDF summary',
      description: 'Cover page, diagram, version history and the latest activity.',
      meta: 'A4 · print ready',
      action: handlePdf,
    },
  ];

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Export workflow"
      description={`${workflow.title} · updated ${formatLongDate(workflow.updatedAt)}`}
      icon={<Download size={18} />}
    >
      <div className="grid gap-2.5">
        {options.map((option) => {
          const Icon = option.icon;
          const loading = busy === option.id;
          return (
            <button
              key={option.id}
              type="button"
              onClick={() => void option.action()}
              disabled={busy !== null}
              className={clsx(
                'flex items-start gap-3 rounded-2xl border border-line bg-white p-3.5 text-left transition',
                'hover:border-accent/40 hover:bg-accent-soft/30 disabled:opacity-60',
              )}
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-app text-accent">
                {loading ? <Loader2 size={17} className="animate-spin" /> : <Icon size={17} />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className="text-[13px] font-semibold text-ink">{option.title}</span>
                  <span className="rounded-full bg-panel px-1.5 py-[1px] text-[10px] font-semibold text-ink-muted">
                    {option.meta}
                  </span>
                </span>
                <span className="mt-0.5 block text-[11.5px] leading-[17px] text-ink-muted">{option.description}</span>
              </span>
              <Download size={14} className="mt-1 shrink-0 text-ink-faint" />
            </button>
          );
        })}
      </div>
    </Modal>
  );
}
