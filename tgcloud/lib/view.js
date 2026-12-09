// The JSON shape the Mini App renders.
import { describe, rangeStatus } from './uni.js';
import { CHAINS } from './chains.js';
import { positionLink } from './format.js';

export function view(row, tick) {
  const d = describe(row, tick);
  return {
    id: row.id,
    chain: CHAINS[row.chain].name,
    version: row.version,
    tokenId: row.tokenId,
    pair: `${row.sym0}/${row.sym1}`,
    fee: row.fee,
    nearPct: row.nearPct,
    status: tick == null ? row.notified : rangeStatus(tick, row.tickLower, row.tickUpper, row.nearPct),
    link: positionLink(row),
    ...d,
  };
}
