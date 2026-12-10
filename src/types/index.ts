export interface Project {
  /** Stable across databases; optional only for legacy imports. */
  sync_id?: string;
  id: number;
  name: string;
  description?: string;
  memory?: string;
  created_at: string;
  updated_at: string;
}

export interface Task {
  id: number;
  project_id: number;
  task_type: string;
  context?: string;
  output?: string;
  created_at: string;
}

export interface ConversationMessage {
  id: number;
  project_id: number;
  role: 'user' | 'assistant';
  content: string;
  task_type?: string;
  created_at: string;
}

export type TabType = 'new' | 'review' | 'history';

export * from './memory';
