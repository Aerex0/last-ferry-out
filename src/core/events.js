/** Minimal typed-by-convention event bus; event names are listed in docs/architecture.md. */
export function createEvents() {
  const listeners = new Map();
  return {
    on(name, listener) {
      if (!listeners.has(name)) listeners.set(name, new Set());
      listeners.get(name).add(listener);
      return () => listeners.get(name).delete(listener);
    },
    emit(name, payload = {}) {
      listeners.get(name)?.forEach((listener) => listener(payload));
    },
  };
}
