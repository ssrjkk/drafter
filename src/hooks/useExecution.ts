/**
 * Task execution hook with agent and prompt modes
 * @module useExecution
 * @author ssrjkk
 */

import { useCallback, useRef, useEffect } from 'react';
import { useAppStore } from '../store/useAppStore';
import { QA_SYSTEM_PROMPT, SCREENSHOT_SYSTEM_PROMPT, TASK_TYPES, buildPrompt } from '../config';
import { useClaudeApi, useUseCases } from '../presentation';
import { QaAgent } from '../data/agent';
import { ErrorService } from '../lib/errorService';
import { redactSecrets } from '../data/api/requestUtils';
import { getModelInfo } from '../data/api/types';
import { t } from '../lib/i18n';
import { workspaceKey } from '../lib/workspaceDrafts';
import { SECURITY_CONFIG } from '../config';
import { LIMITS } from '../lib/constants';
import type { AgentStep } from '../data/agent/types';
import type { CodebaseProvider } from '../data/codebase/CodebaseProvider';
import type { useDatabase } from './useDatabase';

type UseDatabaseReturn = ReturnType<typeof useDatabase>;

export function useExecution(
  selectedProject: number | null,
  codebaseProvider: CodebaseProvider | null,
  db: UseDatabaseReturn,
) {
  const setIsLoading = useAppStore((s) => s.setIsLoading);
  const setError = useAppStore((s) => s.setError);
  const setOutput = useAppStore((s) => s.setOutput);
  const setAgentSteps = useAppStore((s) => s.setAgentSteps);
  const setSessions = useAppStore((s) => s.setSessions);
  const resetTask = useAppStore((s) => s.resetTask);
  const storeWorkspaceResult = useAppStore((s) => s.storeWorkspaceResult);
  const restoreWorkspaceResult = useAppStore((s) => s.restoreWorkspaceResult);
  const { execute: executeApi, abort: abortApi } = useClaudeApi();
  const { aiService } = useUseCases();
  const { createTask, getProject, getRecentSessions } = db;
  const activeRun = useRef<{
    projectId: number | null;
    taskType: string;
    controller: AbortController;
    agent?: QaAgent;
  } | null>(null);

  const cancelRun = useCallback(() => {
    const run = activeRun.current;
    activeRun.current = null;
    if (!run) return;
    run.controller.abort();
    run.agent?.abort();
    abortApi();
    restoreWorkspaceResult();
    setAgentSteps([]);
    useAppStore.setState({ runWorkspaceKey: null });
    setIsLoading(false);
  }, [abortApi, restoreWorkspaceResult, setAgentSteps, setIsLoading]);

  useEffect(() => cancelRun, [cancelRun]);

  const handleExecute = useCallback(async () => {
    if (activeRun.current) return;
    const s = useAppStore.getState();
    if (!s.selectedTask || !s.apiKey) return;
    if (s.selectedTask === 'screenshot_analysis' ? !s.screenshotBase64 : !s.context.trim()) return;
    if (s.selectedTask === 'screenshot_analysis' && getModelInfo(s.provider, s.model)?.supportsVision !== true) {
      setError(t('chat.visionRequired'));
      return;
    }
    if (s.mode === 'agent' && !codebaseProvider) return;

    const context = s.context.slice(0, SECURITY_CONFIG.maxContextLength);
    const run = {
      projectId: selectedProject,
      taskType: s.selectedTask,
      controller: new AbortController(),
      agent: s.mode === 'agent' && codebaseProvider ? new QaAgent(codebaseProvider, aiService) : undefined,
    };
    activeRun.current = run;
    const current = () => activeRun.current === run;
    const showingRun = () => {
      const state = useAppStore.getState();
      return current() && state.selectedProject === run.projectId && state.selectedTask === run.taskType;
    };
    let outputSoFar = '';
    let steps: AgentStep[] = [];
    const onChunk = (chunk: string) => {
      if (!current()) return;
      outputSoFar += chunk;
      if (showingRun()) setOutput(outputSoFar);
    };
    const reportFailure = (error: unknown) => {
      if (!current()) return;
      const message = redactSecrets(error instanceof Error ? error.message : String(error));
      if (showingRun()) { restoreWorkspaceResult(); setError(message); }
      ErrorService.report(run.agent ? 'AGENT_EXECUTION' : 'API_EXECUTION', message, { task: run.taskType });
    };
    const saveResult = async (output: string) => {
      if (!current() || !output) return;
      storeWorkspaceResult(run.projectId, run.taskType, { text: output, sourceContext: context });
      if (run.projectId === null) return;
      const saved = await createTask({
        projectId: run.projectId,
        taskType: run.taskType,
        context,
        output,
      });
      if (saved === false) {
        reportFailure('The result could not be saved to the project history.');
        return;
      }
      // History belongs to a project, not to the currently selected task.
      if (current() && useAppStore.getState().selectedProject === run.projectId) {
        // Keep the persisted row identity and chronology, rather than inventing
        // a second timestamp and session object for a task already in the DB.
        setSessions(getRecentSessions(run.projectId, LIMITS.maxSessions));
      }
    };

    useAppStore.setState({ runWorkspaceKey: workspaceKey(run.projectId, run.taskType) });
    setIsLoading(true);
    setError(null);
    setOutput('');
    setAgentSteps([]);
    performance.mark('execute:start');
    try {
      aiService.setProvider(s.provider, s.apiKey, s.model);
      if (run.agent) {
        const result = await run.agent.run(context, {
          signal: run.controller.signal,
          deliverable: TASK_TYPES.find(item => item.id === run.taskType)?.label ?? run.taskType,
          onStep: (step) => {
            if (!current()) return;
            steps = [...steps, step].slice(-LIMITS.maxAgentSteps);
            if (showingRun()) setAgentSteps(steps);
          },
        });
        if (result.status === 'complete') await saveResult(result.output);
        else if (result.status === 'failed') reportFailure(result.output);
        return;
      }

      let systemPrompt = QA_SYSTEM_PROMPT;
      let userPrompt = context;
      const screenshot = run.taskType === 'screenshot_analysis' ? s.screenshotBase64 : null;
      if (screenshot) {
        systemPrompt = SCREENSHOT_SYSTEM_PROMPT;
      } else {
        const project = run.projectId !== null ? getProject(run.projectId) : undefined;
        const prompt = buildPrompt(run.taskType, context, run.projectId !== null && run.projectId === s.selectedProject ? s.currentMemory : project?.memory);
        systemPrompt = prompt.system;
        userPrompt = prompt.user;
      }

      const result = await executeApi({
        apiKey: s.apiKey,
        systemPrompt,
        userMessage: userPrompt,
        screenshotBase64: screenshot,
        taskType: run.taskType,
        onChunk,
      });
      if (!current()) return;
      if (!result.success) {
        reportFailure(result.error || 'The provider did not complete the request.');
      } else if (result.output?.trim()) {
        await saveResult(result.output);
      } else {
        reportFailure(t('chat.emptyResult'));
      }
    } catch (error) {
      reportFailure(error);
    } finally {
      // A previous run resolving after Reset must not clear the new run's state.
      if (current()) {
        activeRun.current = null;
        useAppStore.setState({ runWorkspaceKey: null });
        setIsLoading(false);
        performance.mark('execute:end');
        performance.measure('execute', 'execute:start', 'execute:end');
      }
    }
  }, [selectedProject, executeApi, getProject, createTask, getRecentSessions, codebaseProvider, aiService, setIsLoading, setError, setOutput, setAgentSteps, setSessions, restoreWorkspaceResult, storeWorkspaceResult]);

  const handleReset = useCallback(() => {
    cancelRun();
    resetTask();
  }, [cancelRun, resetTask]);

  return {
    handleExecute,
    handleReset,
    handleStop: cancelRun,
  };
}
