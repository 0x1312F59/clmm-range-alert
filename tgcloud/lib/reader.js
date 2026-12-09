// Reads positions and pool ticks from chain. Pure: takes `call`, an async
// function (chainKey, [{ to, data }]) -> [hex | null], so it runs the same
// in the tgcloud runtime (lib/rpc.js) and in local tests (plain fetch).

import { CHAINS } from './chains.js';
import { SEL, encUint, encAddress, encBytes32, words, wUint, wInt, wAddress, decodeSymbol } from './abi.js';
import { keccak256, hexToBytes } from './keccak.js';

const ZERO = '0x0000000000000000000000000000000000000000';

// -> { version, token0, token1, pool, tickLower, tickUpper, liquidity, fee, hooks? } or null
export async function readPositionCore(call, chainKey, version, tokenId) {
  const c = CHAINS[chainKey];
  if (version === 3) {
    const [r] = await call(chainKey, [{ to: c.v3.positionManager, data: SEL.positions + encUint(tokenId) }]);
    const w = words(r);
    if (w.length < 8) return null; // burned or never minted: the call reverts
    const token0 = wAddress(w[2]);
    const token1 = wAddress(w[3]);
    const fee = Number(wUint(w[4]));
    const [p] = await call(chainKey, [{ to: c.v3.factory, data: SEL.getPool + encAddress(token0) + encAddress(token1) + encUint(fee) }]);
    const pw = words(p);
    const pool = pw.length ? wAddress(pw[0]) : ZERO;
    if (pool === ZERO) return null;
    return {
      version, token0, token1, fee, pool,
      tickLower: Number(wInt(w[5], 24)),
      tickUpper: Number(wInt(w[6], 24)),
      liquidity: wUint(w[7]),
    };
  }
  if (version === 4) {
    const id = encUint(tokenId);
    const [r, l] = await call(chainKey, [
      { to: c.v4.positionManager, data: SEL.getPoolAndPositionInfo + id },
      { to: c.v4.positionManager, data: SEL.getPositionLiquidity + id },
    ]);
    const w = words(r);
    if (w.length < 6) return null;
    const info = wUint(w[5]);
    if (info === 0n) return null; // unminted ids return an empty struct
    // PoolId = keccak256(abi.encode(PoolKey)); the key is the first 5 words.
    const pool = keccak256(hexToBytes(w.slice(0, 5).join('')));
    return {
      version,
      token0: wAddress(w[0]),
      token1: wAddress(w[1]),
      fee: Number(wUint(w[2])),
      hooks: wAddress(w[4]),
      pool,
      // PositionInfo: | poolId 200 | tickUpper 24 | tickLower 24 | hasSubscriber 8 |
      tickLower: Number(BigInt.asIntN(24, info >> 8n)),
      tickUpper: Number(BigInt.asIntN(24, info >> 32n)),
      liquidity: words(l).length ? wUint(words(l)[0]) : 0n,
    };
  }
  throw new RangeError('version must be 3 or 4');
}

export async function readTokenMeta(call, chainKey, addrs) {
  const c = CHAINS[chainKey];
  const out = {};
  const todo = addrs.filter((a) => a !== ZERO);
  for (const a of addrs) if (a === ZERO) out[a] = { ...c.native };
  if (todo.length) {
    const res = await call(chainKey, todo.flatMap((a) => [
      { to: a, data: SEL.symbol },
      { to: a, data: SEL.decimals },
    ]));
    todo.forEach((a, i) => {
      const dw = words(res[i * 2 + 1]);
      out[a] = {
        symbol: decodeSymbol(res[i * 2]) ?? a.slice(0, 8),
        decimals: dw.length ? Number(wUint(dw[0])) : 18,
      };
    });
  }
  return out;
}

// Full read for /add: position + token symbols/decimals.
export async function readPosition(call, chainKey, version, tokenId) {
  const core = await readPositionCore(call, chainKey, version, tokenId);
  if (!core) return null;
  const meta = await readTokenMeta(call, chainKey, [core.token0, core.token1]);
  return {
    ...core,
    sym0: meta[core.token0].symbol,
    sym1: meta[core.token1].symbol,
    dec0: meta[core.token0].decimals,
    dec1: meta[core.token1].decimals,
  };
}

// Current tick per pool. pools: [{ version, pool }] -> Map(pool -> tick | null)
export async function readTicks(call, chainKey, pools) {
  const c = CHAINS[chainKey];
  const res = await call(chainKey, pools.map((p) => p.version === 3
    ? { to: p.pool, data: SEL.slot0 }
    : { to: c.v4.stateView, data: SEL.getSlot0 + encBytes32(p.pool) }));
  const out = new Map();
  pools.forEach((p, i) => {
    const w = words(res[i]);
    // slot0 / getSlot0 both return (uint160 sqrtPriceX96, int24 tick, ...)
    out.set(p.pool, w.length >= 2 && wUint(w[0]) !== 0n ? Number(wInt(w[1], 24)) : null);
  });
  return out;
}

// Liquidity per position, to notice closed positions. items: [{ version, tokenId }]
export async function readLiquidity(call, chainKey, items) {
  const c = CHAINS[chainKey];
  const res = await call(chainKey, items.map((it) => it.version === 3
    ? { to: c.v3.positionManager, data: SEL.positions + encUint(it.tokenId) }
    : { to: c.v4.positionManager, data: SEL.getPositionLiquidity + encUint(it.tokenId) }));
  return items.map((it, i) => {
    const w = words(res[i]);
    if (it.version === 3) return w.length >= 8 ? wUint(w[7]) : 0n; // revert = burned
    return w.length ? wUint(w[0]) : 0n;
  });
}
