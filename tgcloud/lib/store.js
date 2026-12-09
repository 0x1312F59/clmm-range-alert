import { db, cache, api } from 'sdk';
import { and, eq, asc } from 'sdk/db';
import { positions } from '../schema.js';
import { call } from './rpc.js';
import { CHAINS } from './chains.js';
import { readPosition, readTicks } from './reader.js';
import { rangeStatus, STATUS } from './uni.js';
import { MAX_PER_CHAT, DEFAULT_NEAR_PCT } from './config.js';

export class UserError extends Error {}

export const tickKey = (chain, pool) => `tick:${chain}:${pool}`;

export async function listPositions(chatId) {
  return db.select().from(positions)
    .where(eq(positions.chatId, chatId), eq(positions.active, true))
    .orderBy(asc(positions.id)).all();
}

export async function getPosition(chatId, id) {
  return db.select().from(positions)
    .where(eq(positions.chatId, chatId), eq(positions.id, id)).get();
}

// Current tick for display: the check task caches it every minute.
export async function currentTicks(rows) {
  if (rows.length === 0) return [];
  const vals = await cache.getMany(rows.map((r) => tickKey(r.chain, r.pool)));
  return vals.map((v) => (typeof v === 'number' ? v : null));
}

// version: 3 | 4 | null (null = try both, pick the one that exists)
export async function addPosition({ chatId, addedBy, chain, version, tokenId, nearPct }) {
  if (!CHAINS[chain]) throw new UserError('Unknown chain.');
  if (!/^\d{1,30}$/.test(tokenId)) throw new UserError('Token id must be a number.');
  const count = await db.$count(positions, and(eq(positions.chatId, chatId), eq(positions.active, true)));
  if (count >= MAX_PER_CHAT) throw new UserError(`Limit is ${MAX_PER_CHAT} positions per chat. Remove one first.`);

  let pos;
  if (version) {
    pos = await readPosition(call, chain, version, tokenId);
  } else {
    const [a, b] = await Promise.all([3, 4].map((v) => readPosition(call, chain, v, tokenId).catch(() => null)));
    if (a && b) throw new UserError(`#${tokenId} exists on both Uniswap v3 and v4 on ${CHAINS[chain].name}. Add "v3" or "v4".`);
    pos = a ?? b;
  }
  if (!pos) throw new UserError(`No Uniswap ${version ? 'v' + version : 'v3/v4'} position #${tokenId} on ${CHAINS[chain].name} (never minted or burned).`);
  if (pos.liquidity === 0n) throw new UserError(`Position #${tokenId} has no liquidity (closed).`);

  const ticks = await readTicks(call, chain, [pos]);
  const tick = ticks.get(pos.pool);
  if (tick == null) throw new UserError('Could not read the pool price. Try again in a minute.');
  const near = nearPct ?? DEFAULT_NEAR_PCT;
  const status = rangeStatus(tick, pos.tickLower, pos.tickUpper, near);
  await cache.set(tickKey(chain, pos.pool), tick, { ttl: 300 });

  const values = {
    chatId, addedBy, chain, version: pos.version, tokenId, pool: pos.pool,
    sym0: pos.sym0, sym1: pos.sym1, dec0: pos.dec0, dec1: pos.dec1, fee: pos.fee,
    tickLower: pos.tickLower, tickUpper: pos.tickUpper, nearPct: near, notified: status, active: true,
  };
  // re-adding a removed/closed position revives the same row
  const existing = await db.select({ id: positions.id }).from(positions).where(
    eq(positions.chatId, chatId), eq(positions.chain, chain),
    eq(positions.version, pos.version), eq(positions.tokenId, tokenId)).get();
  const [row] = existing
    ? await db.update(positions).set(values).where(eq(positions.id, existing.id)).returning()
    : await db.insert(positions).values(values).returning();
  return { row, tick };
}

export async function removePosition(chatId, id) {
  const r = await db.delete(positions).where(eq(positions.chatId, chatId), eq(positions.id, id));
  return r.rowsAffected > 0;
}

export async function setNear(chatId, id, pct) {
  if (!(pct >= 0 && pct <= 50)) throw new UserError('Warning distance must be between 0 and 50 (%).');
  const r = await db.update(positions).set({ nearPct: pct })
    .where(eq(positions.chatId, chatId), eq(positions.id, id));
  return r.rowsAffected > 0;
}

export { STATUS };

// In groups, only admins (or whoever added the position) may change things.
export async function canManage(chat, userId, addedBy) {
  if (chat.type === 'private') return true;
  if (userId != null && userId === addedBy) return true;
  try {
    const m = await api.getChatMember({ chat_id: chat.id, user_id: userId });
    return m.status === 'creator' || m.status === 'administrator';
  } catch {
    return false;
  }
}
