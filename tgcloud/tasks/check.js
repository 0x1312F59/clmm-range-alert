// Runs every minute (tgcloud.jsonc → schedules.check). One eth_call per pool,
// batched per chain; liquidity per position every 10th minute to catch closed
// positions. Alerts go out when the status differs from the last one sent.
import { db, api, cache, kv, BotApiError } from 'sdk';
import { eq, inArray } from 'sdk/db';
import { positions } from '../schema.js';
import { call } from '../lib/rpc.js';
import { readTicks, readLiquidity } from '../lib/reader.js';
import { rangeStatus, STATUS } from '../lib/uni.js';
import { alertText } from '../lib/format.js';
import { tickKey } from '../lib/store.js';
import { COOLDOWN_SEC } from '../lib/config.js';

export default async function (input, ctx) {
  const minute = Math.floor((ctx.task?.schedule?.time ?? ctx.task?.run_at ?? Date.now() / 1000) / 60);
  const checkLiquidity = input.liquidity === true || minute % 10 === 0;

  const rows = await db.select().from(positions).where(eq(positions.active, true)).all();
  const byChain = new Map();
  for (const r of rows) {
    if (!byChain.has(r.chain)) byChain.set(r.chain, []);
    byChain.get(r.chain).push(r);
  }

  const mutedCache = new Map();
  const isMuted = async (chatId) => {
    if (!mutedCache.has(chatId)) mutedCache.set(chatId, Boolean(await kv.get(`mute:${chatId}`)));
    return mutedCache.get(chatId);
  };

  let sent = 0;
  for (const [chain, list] of byChain) {
    let ticks, liq;
    try {
      const pools = [...new Map(list.map((r) => [r.pool, { version: r.version, pool: r.pool }])).values()];
      ticks = await readTicks(call, chain, pools);
      liq = checkLiquidity ? await readLiquidity(call, chain, list) : null;
    } catch (e) {
      console.warn(`${chain}: RPC failed, skipping this minute`, String(e));
      continue;
    }
    for (const [pool, tick] of ticks) {
      if (tick != null) await cache.set(tickKey(chain, pool), tick, { ttl: 300 });
    }

    const closedIds = [];
    for (let i = 0; i < list.length; i++) {
      const r = list[i];
      const tick = ticks.get(r.pool);
      const closed = liq && liq[i] === 0n;
      if (tick == null && !closed) continue;
      const status = closed ? STATUS.CLOSED : rangeStatus(tick, r.tickLower, r.tickUpper, r.nearPct);
      if (closed) closedIds.push(r.id);
      if (status === r.notified) continue;
      // drifting away from an edge again is not news: record it quietly
      if (status === STATUS.IN && r.notified === STATUS.NEAR) {
        await db.update(positions).set({ notified: status }).where(eq(positions.id, r.id));
        continue;
      }
      if (!closed && !(await cache.add(`cd:${r.id}`, 1, { ttl: COOLDOWN_SEC }))) continue;

      // record first: at-most-once beats a duplicate alert if sending fails half-way
      await db.update(positions).set({ notified: status }).where(eq(positions.id, r.id));
      if (await isMuted(r.chatId)) continue;
      try {
        await api.sendMessage({
          chat_id: r.chatId, text: alertText(r, status, tick, r.notified), parse_mode: 'HTML',
          link_preview_options: { is_disabled: true },
        });
        sent++;
      } catch (e) {
        // 403 = bot was blocked or removed from the group: stop watching for that chat
        if (e instanceof BotApiError && e.code === 403) {
          await db.update(positions).set({ active: false }).where(eq(positions.chatId, r.chatId));
        } else {
          console.warn('send failed', r.chatId, e.code ?? '', e.description ?? String(e));
        }
      }
    }
    if (closedIds.length) {
      await db.update(positions).set({ active: false }).where(inArray(positions.id, closedIds));
    }
  }
  if (rows.length) console.log(`checked ${rows.length} positions, ${sent} alerts${checkLiquidity ? ', liquidity checked' : ''}`);
}
