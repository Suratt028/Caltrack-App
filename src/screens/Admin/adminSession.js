export function createAdminSession(token, send, onExpired) {
  let active = true;
  return {
    isActive: () => active,
    close() { active = false; },
    async request(path, options) {
      if (!active) throw new Error('Admin session closed');
      try {
        const result = await send(path, token, options);
        if (!active) throw new Error('Admin session closed');
        return result;
      } catch (error) {
        if (active && error.status === 401) {
          active = false;
          onExpired();
        }
        throw error;
      }
    },
  };
}

export function createLogInspector() {
  let version = 0;
  return {
    cancel() { version++; },
    async load(fetchLogs, publish) {
      const current = ++version;
      let result;
      try {
        const data = await fetchLogs();
        result = { logs: data.logs || [] };
      } catch (error) {
        result = { error };
      }
      if (current === version) publish(result);
    },
  };
}
