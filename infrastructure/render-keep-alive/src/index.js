// Pings the KAAJ API so Render's free instance does not go to sleep, and logs
// its state. /ready also touches the database and Redis.
// No fetch handler: the Worker has no public URL.
const TIMEOUT_MS = 90_000; // long enough to sit through one cold start

export async function ping(url, timeoutMs = TIMEOUT_MS) {
  const started = Date.now();
  try {
    const response = await fetch(url, {
      headers: { "user-agent": "kaaj-keep-alive", "cache-control": "no-store" },
      signal: AbortSignal.timeout(timeoutMs),
    });
    await response.body?.cancel();
    return {
      ok: response.ok,
      status: response.status,
      ms: Date.now() - started,
    };
  } catch (error) {
    return {
      ok: false,
      status: 0,
      error: error.name,
      ms: Date.now() - started,
    };
  }
}

export default {
  async scheduled(_controller, env) {
    const result = await ping(env.PING_URL);
    const line = JSON.stringify({ event: "keep-alive", ...result });
    if (result.ok) console.log(line);
    else console.error(line);
  },
};
