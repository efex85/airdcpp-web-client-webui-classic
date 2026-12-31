// Share refreshes that the client has queued or is running

/** A refresh task as the client lists it (share/refresh/tasks) */
export interface ShareRefreshTask {
  id: number;
  real_paths: string[];
  type: string;
  running: boolean;
  canceled: boolean;
}

/** What the share refreshes are doing, for the tooltip */
export const refreshTooltip = (tasks: ShareRefreshTask[]): string => {
  const running = tasks.filter((t) => t.running);
  const queued = tasks.length - running.length;
  const paths = running.flatMap((t) => t.real_paths);
  const lines = [
    running.length ? 'Refreshing the share' : 'A share refresh is queued',
    ...paths.slice(0, 10),
    ...(paths.length > 10 ? [`and ${paths.length - 10} more folders`] : []),
    ...(running.length && queued ? [`${queued} more queued`] : []),
  ];
  return lines.join('\n');
};

/** A task that the client reported as queued or started, added to the list or put in place of its old state */
export const updateRefreshTask = (tasks: ShareRefreshTask[], task: ShareRefreshTask | undefined): ShareRefreshTask[] =>
  !task || typeof task.id !== 'number'
    ? tasks
    : tasks.some((t) => t.id === task.id)
      ? tasks.map((t) => (t.id === task.id ? task : t))
      : [...tasks, task];

/** A task that the client reported as completed */
export const removeRefreshTask = (tasks: ShareRefreshTask[], task: ShareRefreshTask | undefined): ShareRefreshTask[] =>
  task ? tasks.filter((t) => t.id !== task.id) : tasks;
