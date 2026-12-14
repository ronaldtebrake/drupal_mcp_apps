const allowed = new Set(['openui_umami_generate', 'openui_umami_render']);

/** A host must explicitly forward progress; the SDK default only forwards results. */
export function forwardUmamiTools(bridge, client, { progress = true, observe = () => {} } = {}) {
  bridge.oncalltool = async (params, extra) => {
    if (!allowed.has(params.name)) throw new Error('This host only exposes the umami tools.');
    const token = extra.mcpReq._meta?.progressToken;
    observe({ type: 'call', name: params.name });
    const result = await client.callTool(params, undefined, {
      signal: extra.mcpReq.signal, timeout: params.name === 'openui_umami_generate' ? 180000 : 60000, resetTimeoutOnProgress: true, maxTotalTimeout: 180000,
      ...(progress && token !== undefined ? { onprogress(value) {
        observe({ type: 'progress', name: params.name });
        void extra.mcpReq.notify({ method: 'notifications/progress', params: { ...value, progressToken: token } });
      } } : {}),
    });
    observe({ type: 'result', name: params.name, result });
    return result;
  };
}
