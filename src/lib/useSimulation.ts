import { useEffect, useRef } from 'react';
import { useWorkflowStore } from '../store/workflowStore';

export const simulateTick = 0;

/**
 * Drives the "Albert is editing" simulation: every few seconds a simulated
 * collaborator adds a node to the shared draft and a toast is shown.
 */
export function useSimulation(enabled: boolean) {
  const addNode = useWorkflowStore((s) => s.addNode);
  const addReply = useWorkflowStore((s) => s.addReply);
  const workflowId = useWorkflowStore((s) => (s.view.name === 'workflow' ? s.view.workflowId : null));
  const intervalRef = useRef<number | null>(null);

  useEffect(() => {
    if (!enabled || !workflowId) return;
    const run = () => {
      const state = useWorkflowStore.getState();
      const workflow = state.workflows.find((w) => w.id === workflowId);
      if (!workflow) return;
      const latest = [...workflow.versions].sort((a, b) => b.number - a.number)[0];
      const viewingHistory = state.activeVersionId && latest && state.activeVersionId !== latest.id;
      if (viewingHistory) return;
      const openThread = workflow.comments.find((c) => !c.resolved && c.replies.length === 0);
      if (openThread && Math.random() < 0.28) {
        addReply(openThread.id, 'Checking this now — will update the flow shortly.');
        state.pushToast({
          title: 'Albert replied to a comment',
          description: '“Checking this now — will update the flow shortly.”',
          avatarUserId: 'u_albert',
          icon: 'info',
        });
        return;
      }
      useWorkflowStore.getState().simulateCollaboratorEdit();
    };
    const first = window.setTimeout(run, 2600);
    intervalRef.current = window.setInterval(run, 7000);
    return () => {
      window.clearTimeout(first);
      if (intervalRef.current) window.clearInterval(intervalRef.current);
    };
  }, [enabled, workflowId, addNode, addReply]);
}
