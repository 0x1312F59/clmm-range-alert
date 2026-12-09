import { table, integer, text, real, boolean, uniqueIndex, index, sql } from 'sdk/db';

// One row per watched position per chat. Positions are public on-chain data,
// so any chat can watch any token id; nothing here is a secret.
export const positions = table('positions', {
  id:        integer('id').primaryKey({ autoIncrement: true }),
  chatId:    integer('chat_id').notNull(),
  addedBy:   integer('added_by'),
  chain:     text('chain').notNull(),       // key of CHAINS in lib/chains.js
  version:   integer('version').notNull(),  // 3 | 4
  tokenId:   text('token_id').notNull(),    // decimal string (uint256)
  pool:      text('pool').notNull(),        // v3 pool address | v4 PoolId
  sym0:      text('sym0').notNull(),
  sym1:      text('sym1').notNull(),
  dec0:      integer('dec0').notNull(),
  dec1:      integer('dec1').notNull(),
  fee:       integer('fee').notNull(),
  tickLower: integer('tick_lower').notNull(),
  tickUpper: integer('tick_upper').notNull(),
  nearPct:   real('near_pct').notNull().default(5),
  notified:  text('notified').notNull(),    // last status the chat was told about
  active:    boolean('active').notNull().default(true),
  createdAt: integer('created_at').notNull().default(sql`(unixepoch())`),
}, (t) => ({
  uniqPerChat: uniqueIndex('uq_positions_chat_token').on(t.chatId, t.chain, t.version, t.tokenId),
  byChat:      index('idx_positions_chat').on(t.chatId),
  byPool:      index('idx_positions_active_chain').on(t.active, t.chain),
}));
