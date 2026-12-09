// Mini App: positions watched in the caller's private chat with the bot.
import { listPositions, currentTicks } from '../lib/store.js';
import { view } from '../lib/view.js';
import { CHAINS } from '../lib/chains.js';

export default async function (input, ctx) {
  const rows = await listPositions(ctx.initData.user.id);
  const ticks = await currentTicks(rows);
  return {
    positions: rows.map((r, i) => view(r, ticks[i])),
    chains: Object.entries(CHAINS).map(([key, c]) => ({ key, name: c.name })),
  };
}
