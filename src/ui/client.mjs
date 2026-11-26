let instance,
  sequence = 0;
const waiting = new Map();
export function calculate(action, input) {
  if (!instance) {
    instance = new Worker(new URL("../planner/worker.mjs", import.meta.url), {
      type: "module",
    });
    instance.onmessage = ({ data }) => {
      const task = waiting.get(data.id);
      if (!task) return;
      waiting.delete(data.id);
      if (data.error) task.reject(new Error(data.error));
      else task.resolve(data.value);
    };
    instance.onerror = () =>
      cancelCalculations("Planner could not load. Retry the journey.");
  }
  return new Promise((resolve, reject) => {
    const id = ++sequence;
    waiting.set(id, { resolve, reject });
    instance.postMessage({ id, action, input });
  });
}
export function cancelCalculations(message = "Journey changed.") {
  instance?.terminate();
  instance = null;
  for (const task of waiting.values()) task.reject(new Error(message));
  waiting.clear();
}
