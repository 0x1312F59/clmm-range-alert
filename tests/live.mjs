// Live read check against real chains (not part of `npm test`).
//   node tests/live.mjs                       # public RPCs from lib/chains.js
//   RPC_ethereum=http://127.0.0.1:8545 node tests/live.mjs
import { CHAINS } from '../tgcloud/lib/chains.js';
import { makeCall } from '../tgcloud/lib/rpcCore.js';
import { readPosition, readTicks, readLiquidity } from '../tgcloud/lib/reader.js';
import { rangeStatus, describe, fmtNum } from '../tgcloud/lib/uni.js';

const call = makeCall(fetch, (k) => (process.env[`RPC_${k}`] ? [process.env[`RPC_${k}`]] : CHAINS[k].rpcs));
const [chain, version, tokenId] = process.argv.slice(2);
const targets = chain ? [[chain, Number(version), tokenId]] : JSON.parse(process.env.TARGETS || '[]');

for (const [k, v, id] of targets) {
  const pos = await readPosition(call, k, v, id);
  if (!pos) { console.log(k, `v${v}`, id, '-> not found'); continue; }
  const ticks = await readTicks(call, k, [pos]);
  const [liq] = await readLiquidity(call, k, [{ version: v, tokenId: id }]);
  const tick = ticks.get(pos.pool);
  const d = describe(pos, tick);
  console.log(k, `v${v}`, id, `${pos.sym0}/${pos.sym1}`, `fee=${pos.fee}`, `ticks=[${pos.tickLower},${pos.tickUpper})`,
    `tick=${tick}`, rangeStatus(tick, pos.tickLower, pos.tickUpper, 5),
    `1 ${d.base} = ${fmtNum(d.price)} ${d.quote} range ${fmtNum(d.lower)}–${fmtNum(d.upper)}`,
    `liq=${liq === pos.liquidity ? 'match' : 'MISMATCH'}${liq === 0n ? ' (0)' : ''}`, `pool=${pos.pool}`);
}
