// JSON-RPC eth_call batching, independent of where `fetch` comes from.
// A reverted call yields null in its slot; a transport failure on every
// RPC of the chain throws.

const CHUNK = 40; // public RPCs cap batch size; 40 is accepted by all we use

export function makeCall(fetchFn, rpcsFor) {
  return async function call(chainKey, calls) {
    const out = [];
    for (let i = 0; i < calls.length; i += CHUNK) {
      out.push(...(await batch(fetchFn, rpcsFor(chainKey), calls.slice(i, i + CHUNK))));
    }
    return out;
  };
}

async function batch(fetchFn, urls, calls) {
  if (calls.length === 0) return [];
  const body = JSON.stringify(calls.map((c, id) => ({
    jsonrpc: '2.0', id, method: 'eth_call', params: [{ to: c.to, data: c.data }, 'latest'],
  })));
  let lastErr;
  for (const url of urls) {
    try {
      const res = await fetchFn(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'User-Agent': 'clmm-range-alert' },
        body,
      });
      if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
      const data = await res.json();
      if (!Array.isArray(data)) throw new Error(`${url}: not a batch reply`);
      const byId = new Map(data.map((r) => [r.id, r]));
      // a missing reply or a rate-limit error means this RPC is unreliable now
      if (calls.some((_, id) => !byId.has(id) || isTransportError(byId.get(id).error))) {
        throw new Error(`${url}: incomplete batch reply`);
      }
      return calls.map((_, id) => {
        const r = byId.get(id);
        return r.error || !r.result || r.result === '0x' ? null : r.result;
      });
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr;
}

// execution reverted = the contract said no (expected, e.g. burned NFT);
// anything else (rate limit, timeout, method missing) = try the next RPC
function isTransportError(err) {
  if (!err) return false;
  const msg = String(err.message || '').toLowerCase();
  return !(err.code === 3 || msg.includes('revert') || msg.includes('invalid token'));
}
