import { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import type { Workflow } from '../types/workflow';
import { useWorkflowStore } from '../store/workflowStore';
import { diffChips, diffVersions, latestVersion, summarizeDiff } from '../lib/versioning';
import { DiffBadges } from './ui/Bits';
import { Modal } from './ui/Modal';

const SUGGESTIONS = [
  'Updating flow to follow new guidelines.',
  'Added the billing branch',
  'Cleaned up node labels',
  'Fixed broken connections',
];

export function SaveVersionModal({ open, onClose, workflow }: { open: boolean; onClose: () => void; workflow: Workflow }) {
  const saveVersion = useWorkflowStore((s) => s.saveVersion);
  const [message, setMessage] = useState('');
  const latest = latestVersion(workflow);
  const draftDelta = latest ? diffVersions(latest.snapshot, workflow.draft) : diffVersions({ nodes: [], edges: [] }, workflow.draft);

  useEffect(() => {
    if (open) setMessage('');
  }, [open]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Save a new version"
      description={`Creates Version ${(latest?.number ?? 0) + 1} from the current draft.`}
      icon={<Save size={17} />}
      footer={
        <div className="flex items-center justify-between gap-3">
          <p className="text-[11px] text-ink-muted">Visible to everyone with access.</p>
          <div className="flex gap-2">
            <button type="button" className="ghost-btn" onClick={onClose}>
              Cancel
            </button>
            <button
              type="button"
              className="primary-btn"
              onClick={() => {
                const created = saveVersion(message || 'Updated flow');
                if (created) {
                  setMessage('');
                  onClose();
                }
              }}
            >
              Save Version {(latest?.number ?? 0) + 1}
            </button>
          </div>
        </div>
      }
    >
      <label className="label-caps" htmlFor="workflow-version-message">
        What changed?
      </label>
      <textarea
        id="workflow-version-message"
        autoFocus
        value={message}
        onChange={(event) => setMessage(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
            const created = saveVersion(message || 'Updated flow');
            if (created) onClose();
          }
        }}
        rows={3}
        placeholder="Updating flow to follow new guidelines."
        className="field mt-1.5 resize-none leading-5"
      />
      <div className="mt-2 flex flex-wrap gap-1.5">
        {SUGGESTIONS.map((suggestion) => (
          <button
            key={suggestion}
            type="button"
            onClick={() => setMessage(suggestion)}
            className="rounded-full bg-panel px-2.5 py-1 text-[11px] font-medium text-ink-soft transition hover:bg-accent-soft hover:text-accent"
          >
            {suggestion}
          </button>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-panel px-3 py-2">
        <span className="text-[11px] font-semibold text-ink-muted">
          Changes vs Version {latest?.number ?? 0}: {summarizeDiff(draftDelta)}
        </span>
        <DiffBadges chips={diffChips(draftDelta)} />
      </div>
    </Modal>
  );
}
