// Commands: /start /help /add /list /remove /near, or paste a Uniswap position link.
import { api, kv } from 'sdk';
import { parseAdd, parseLink } from '../lib/parse.js';
import { addPosition, listPositions, removePosition, setNear, currentTicks, getPosition, canManage, UserError } from '../lib/store.js';
import { card, statusLine, title, detail, esc } from '../lib/format.js';
import { rangeStatus } from '../lib/uni.js';
import { MINI_APP_URL, MAX_PER_CHAT, DEFAULT_NEAR_PCT } from '../lib/config.js';

const HELP = `I watch Uniswap v3/v4 liquidity positions and tell you when one leaves its price range, gets close to an edge, or comes back.

<b>Add a position</b>
/add eth 1234567 (v3 or v4 is detected)
/add robinhood v4 4461275 3%  (warn within 3% of an edge)
or paste a link like app.uniswap.org/positions/v3/ethereum/1234567

<b>Manage</b>
/list: positions in this chat, with live status
/near &lt;id&gt; &lt;percent&gt;: change the warning distance (0 = off)
/remove &lt;id&gt;
/mute, /unmute: pause or resume alerts in this chat

Chains: Ethereum, Robinhood Chain. Prices are checked every minute. Up to ${MAX_PER_CHAT} positions per chat; the default warning distance is ${DEFAULT_NEAR_PCT}%.
Read-only: the bot never asks for a wallet or a key.`;

export default async function (message) {
  const text = message.text?.trim();
  if (!text) return;
  const chatId = message.chat.id;
  const reply = (body, extra = {}) => api.sendMessage({
    chat_id: chatId, text: body, parse_mode: 'HTML',
    link_preview_options: { is_disabled: true },
    reply_parameters: { message_id: message.message_id, allow_sending_without_reply: true },
    ...extra,
  });

  const m = /^\/([a-z_]+)(?:@\w+)?(?:\s+([\s\S]*))?$/i.exec(text);
  const cmd = m ? m[1].toLowerCase() : null;
  const args = m ? (m[2] ?? '').trim() : text;

  // in groups, ignore chatter that is neither a command nor a Uniswap link
  if (!cmd && !parseLink(text)) {
    if (message.chat.type === 'private') await reply('Send /help to see what I can do.');
    return;
  }

  const allowed = async (id) => canManage(message.chat, message.from?.id, id ? (await getPosition(chatId, id))?.addedBy : undefined);
  const DENIED = 'Only group admins (or whoever added the position) can do that.';

  try {
    switch (cmd) {
      case 'start':
      case 'help':
        return await reply(HELP, MINI_APP_URL && message.chat.type === 'private'
          ? { reply_markup: { inline_keyboard: [[{ text: 'Open dashboard', web_app: { url: MINI_APP_URL } }]] } }
          : {});
      case null:
      case 'add': {
        const p = parseAdd(args);
        if (p.error) return await reply(`${esc(p.error)}\n\nExample: /add eth v3 1234567`);
        const { row, tick } = await addPosition({ ...p, chatId, addedBy: message.from?.id });
        const status = rangeStatus(tick, row.tickLower, row.tickUpper, row.nearPct);
        return await reply(`Watching <code>${row.id}</code> ${title(row)}\n${statusLine(row, status)}\n${detail(row, tick)}`);
      }
      case 'list': {
        const rows = await listPositions(chatId);
        if (rows.length === 0) return await reply('No positions yet. Add one with /add.');
        const ticks = await currentTicks(rows);
        const muted = await kv.get(`mute:${chatId}`);
        const body = rows.map((r, i) => card(r, ticks[i] == null ? r.notified : rangeStatus(ticks[i], r.tickLower, r.tickUpper, r.nearPct), ticks[i])).join('\n\n');
        return await reply((muted ? '🔕 Alerts are muted in this chat (/unmute).\n\n' : '') + body, {
          reply_markup: { inline_keyboard: rows.map((r) => [{ text: `Remove ${r.id} · ${r.sym0}/${r.sym1}`, callback_data: `rm:${r.id}` }]) },
        });
      }
      case 'remove':
      case 'rm': {
        const id = Number(args.replace('#', ''));
        if (!Number.isInteger(id) || id <= 0) return await reply('Usage: /remove &lt;id&gt; (the number from /list)');
        if (!(await allowed(id))) return await reply(DENIED);
        return await reply((await removePosition(chatId, id)) ? `Removed ${id}.` : `No position ${id} in this chat.`);
      }
      case 'near': {
        const [idS, pctS] = args.split(/\s+/);
        const id = Number(idS);
        const pct = Number(String(pctS ?? '').replace('%', ''));
        if (!Number.isInteger(id) || pctS == null || Number.isNaN(pct)) return await reply('Usage: /near &lt;id&gt; &lt;percent&gt;, for example /near 3 2.5');
        if (!(await allowed(id))) return await reply(DENIED);
        return await reply((await setNear(chatId, id, pct))
          ? (pct === 0 ? `Near-edge warning off for ${id}.` : `Position ${id} now warns within ${pct}% of an edge.`)
          : `No position ${id} in this chat.`);
      }
      case 'mute':
        if (!(await allowed())) return await reply(DENIED);
        await kv.set(`mute:${chatId}`, 1);
        return await reply('🔕 Alerts muted in this chat. /unmute to resume.');
      case 'unmute':
        if (!(await allowed())) return await reply(DENIED);
        await kv.delete(`mute:${chatId}`);
        return await reply('🔔 Alerts resumed.');
      default:
        if (message.chat.type === 'private') return await reply('Unknown command. Send /help.');
    }
  } catch (e) {
    if (e instanceof UserError) return await reply(esc(e.message));
    console.error(e);
    await reply('Something went wrong reading the chain. Try again in a minute.');
  }
}
