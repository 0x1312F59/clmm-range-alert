// Range math and price formatting. Pure functions, unit-tested in tests/.

export const STATUS = {
  IN: 'in',               // tickLower <= tick < tickUpper, not near an edge
  NEAR: 'near',           // in range, within nearPct of an edge (price distance)
  OUT_BELOW: 'out_below', // tick < tickLower: position is 100% token0
  OUT_ABOVE: 'out_above', // tick >= tickUpper: position is 100% token1
  CLOSED: 'closed',       // liquidity 0 or the NFT was burned
};

const tickToRatio = (tick) => Math.pow(1.0001, tick);

// token1 per token0, adjusted for decimals
export function tickToPrice(tick, dec0, dec1) {
  return tickToRatio(tick) * Math.pow(10, dec0 - dec1);
}

// Price distance (percent) from the current tick to each edge.
export function edgeDistance(tick, tickLower, tickUpper) {
  return {
    toLower: (1 - tickToRatio(tickLower - tick)) * 100,
    toUpper: (tickToRatio(tickUpper - tick) - 1) * 100,
  };
}

export function rangeStatus(tick, tickLower, tickUpper, nearPct) {
  if (tick < tickLower) return STATUS.OUT_BELOW;
  if (tick >= tickUpper) return STATUS.OUT_ABOVE;
  const d = edgeDistance(tick, tickLower, tickUpper);
  if (nearPct > 0 && Math.min(d.toLower, d.toUpper) <= nearPct) return STATUS.NEAR;
  return STATUS.IN;
}

// Where the current tick sits inside [lower, upper], 0..1 (clamped), for a bar.
export function rangePosition(tick, tickLower, tickUpper) {
  if (tickUpper <= tickLower) return 0;
  return Math.min(1, Math.max(0, (tick - tickLower) / (tickUpper - tickLower)));
}

// Quote the pair the way people read it: stables last, then ETH.
const RANK = { USDC: 3, USDT: 3, USDG: 3, DAI: 3, USDS: 3, USDE: 3, FRAX: 3, PYUSD: 3, 'USDC.E': 3,
  WETH: 2, ETH: 2, WBTC: 1, CBBTC: 1 };
const rank = (sym) => RANK[String(sym || '').toUpperCase()] ?? 0;

// true when the display should be "1 token1 = x token0"
export function invertDisplay(sym0, sym1) {
  return rank(sym0) > rank(sym1);
}

export function fmtNum(x) {
  if (!Number.isFinite(x)) return '∞';
  if (x === 0) return '0';
  const a = Math.abs(x);
  if (a >= 1e15 || a < 1e-12) return x.toExponential(3);
  if (a >= 1000) return x.toLocaleString('en-US', { maximumFractionDigits: 2 });
  return Number(x.toPrecision(5)).toString();
}

// Everything a message or the Mini App shows about one position at one tick.
export function describe(pos, tick) {
  const inv = invertDisplay(pos.sym0, pos.sym1);
  const p = (t) => {
    const v = tickToPrice(t, pos.dec0, pos.dec1);
    return inv ? 1 / v : v;
  };
  let lo = p(pos.tickLower);
  let hi = p(pos.tickUpper);
  if (lo > hi) [lo, hi] = [hi, lo];
  const price = tick == null ? null : p(tick);
  return {
    base: inv ? pos.sym1 : pos.sym0,
    quote: inv ? pos.sym0 : pos.sym1,
    price,
    lower: lo,
    upper: hi,
    // how far the displayed price may fall / rise before leaving the range
    downPct: price == null ? null : ((price - lo) / price) * 100,
    upPct: price == null ? null : ((hi - price) / price) * 100,
    // bar position in display orientation (inverting flips the axis)
    bar: tick == null ? null : inv
      ? 1 - rangePosition(tick, pos.tickLower, pos.tickUpper)
      : rangePosition(tick, pos.tickLower, pos.tickUpper),
  };
}
