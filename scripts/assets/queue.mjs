/** Runs at most `limit` tasks at a time: queue(task) resolves with what the task returns. */
export function createQueue(limit) {
  const waiting = [];
  let running = 0;
  const next = () => {
    if (running === limit || waiting.length === 0) return;
    running++;
    const { task, resolve, reject } = waiting.shift();
    task().then(resolve, reject).finally(() => {
      running--;
      next();
    });
  };
  return (task) =>
    new Promise((resolve, reject) => {
      waiting.push({ task, resolve, reject });
      next();
    });
}
