/**
 * Task execution hook with agent and prompt modes
 * @module useExecution
 * @author ssrjkk
 */

import { useCallback, useRef, useEffect } from 'react';
import { useAppStore } from '../store/useAppStore';
import { QA_SYSTEM_PROMPT, SCREENSHOT_SYSTEM_PROMPT, buildPrompt } from '../config';
import { useClaudeApi, useUseCases } from '../presentation';
import { QaAgent } from '../data/agent';
import { ErrorService } from '../lib/errorService';
import { redactSecrets } from '../data/api/requestUtils';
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
  const addSession = useAppStore((s) => s.addSession);
  const resetTask = useAppStore((s) => s.resetTask);
  const { execute: executeApi, abort: abortApi } = useClaudeApi();
  const { aiService } = useUseCases();
  const { createTask, getProject } = db;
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
    setIsLoading(false);
  }, [abortApi, setIsLoading]);

  useEffect(() => {
    const unsubscribe = useAppStore.subscribe((state, previous) => {
      if (!activeRun.current) return;
      if (state.selectedProject !== previous.selectedProject || state.selectedTask !== previous.selectedTask) {
        // Don't leave chunks from the previous selection visible in the next one.
        setOutput('');
        setAgentSteps([]);
        setError(null);
      }
    });
    return () => {
      unsubscribe();
      cancelRun();
    };
  }, [cancelRun, setAgentSteps, setError, setOutput]);

  const handleExecute = useCallback(async () => {
    if (activeRun.current) return;
    const s = useAppStore.getState();
    if (!s.selectedTask || !s.apiKey) return;
    if (s.selectedTask === 'screenshot_analysis' ? !s.screenshotBase64 : !s.context.trim()) return;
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
      if (showingRun()) setError(message);
      ErrorService.report(run.agent ? 'AGENT_EXECUTION' : 'API_EXECUTION', message, { task: run.taskType });
    };
    const saveResult = async (output: string) => {
      if (!current() || !output) return;
      if (showingRun()) setOutput(output);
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
        addSession({ task_type: run.taskType, context, output, created_at: new Date().toISOString() });
      }
    };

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
          onChunk,
          onStep: (step) => {
            if (!current()) return;
            steps = [...steps, step].slice(-LIMITS.maxAgentSteps);
            if (showingRun()) setAgentSteps(steps);
          },
        });
        await saveResult(result.output);
        return;
      }

      let systemPrompt = QA_SYSTEM_PROMPT;
      let userPrompt = context;
      const screenshot = run.taskType === 'screenshot_analysis' ? s.screenshotBase64 : null;
      if (screenshot) {
        systemPrompt = SCREENSHOT_SYSTEM_PROMPT;
      } else {
        const project = run.projectId !== null ? getProject(run.projectId) : undefined;
        const prompt = buildPrompt(run.taskType, context, project?.memory);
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
      } else if (result.output) {
        await saveResult(result.output);
      }
    } catch (error) {
      reportFailure(error);
    } finally {
      // A previous run resolving after Reset must not clear the new run's state.
      if (current()) {
        activeRun.current = null;
        setIsLoading(false);
        performance.mark('execute:end');
        performance.measure('execute', 'execute:start', 'execute:end');
      }
    }
  }, [selectedProject, executeApi, getProject, createTask, codebaseProvider, aiService, setIsLoading, setError, setOutput, setAgentSteps, addSession]);

  const handleReset = useCallback(() => {
    cancelRun();
    resetTask();
  }, [cancelRun, resetTask]);

  return {
    handleExecute,
    handleReset,
    abortApi,
  };
}
