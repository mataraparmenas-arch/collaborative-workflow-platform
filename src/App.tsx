import { useEffect } from 'react';
import { useWorkflowStore } from './store/workflowStore';
import { Dashboard } from './components/Dashboard';
import { WorkflowView } from './components/WorkflowView';
import { Toaster } from './components/ui/Toaster';
import { AppHeader } from './components/AppHeader';

export default function App() {
  const view = useWorkflowStore((s) => s.view);
  const workflow = useWorkflowStore((s) => {
    if (s.view.name !== 'workflow') return undefined;
    const id = s.view.workflowId;
    return s.workflows.find((w) => w.id === id);
  });
  const goDashboard = useWorkflowStore((s) => s.goDashboard);

  useEffect(() => {
    const onPop = () => {
      if (window.location.hash.startsWith('#/w/')) return;
      goDashboard();
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [goDashboard]);

  // Keep the URL in sync so a refresh lands back on the same workflow.
  useEffect(() => {
    const target = view.name === 'workflow' ? `#/w/${view.workflowId}` : '#/';
    if (window.location.hash !== target) {
      window.history.replaceState(null, '', target);
    }
  }, [view]);

  // Restore the workflow from the URL on first load.
  useEffect(() => {
    const match = /^#\/w\/([\w-]+)/.exec(window.location.hash);
    if (match) {
      const openWorkflow = useWorkflowStore.getState().openWorkflow;
      const exists = useWorkflowStore.getState().workflows.some((w) => w.id === match[1]);
      if (exists) openWorkflow(match[1]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const notFound = view.name === 'workflow' && !workflow;

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden">
      {view.name === 'dashboard' ? (
        <>
          <AppHeader />
          <main className="thin-scroll flex-1 overflow-y-auto">
            <Dashboard />
          </main>
        </>
      ) : workflow ? (
        <WorkflowView key={workflow.id} workflow={workflow} />
      ) : notFound ? (
        <div className="flex h-full flex-col items-center justify-center gap-3">
          <p className="text-[15px] font-semibold text-ink">This workflow no longer exists</p>
          <button type="button" className="primary-btn" onClick={goDashboard}>
            Back to dashboard
          </button>
        </div>
      ) : null}
      <Toaster />
    </div>
  );
}
