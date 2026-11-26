import { planner } from "./runtime.mjs";
self.onmessage = async ({ data }) => {
  try {
    self.postMessage({
      id: data.id,
      value: await planner(data.action, data.input),
    });
  } catch (error) {
    self.postMessage({ id: data.id, error: error.message });
  }
};
