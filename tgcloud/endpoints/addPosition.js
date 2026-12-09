import { EndpointError } from 'sdk';
import { addPosition, UserError } from '../lib/store.js';
import { parseLink } from '../lib/parse.js';
import { view } from '../lib/view.js';

// input: { link } or { chain, version?, tokenId }
export default async function (input, ctx) {
  const user = ctx.initData.user;
  let req = { chain: input.chain, version: input.version ? Number(input.version) : null, tokenId: String(input.tokenId ?? '').trim() };
  if (input.link) {
    req = parseLink(String(input.link));
    if (!req) throw new EndpointError('That is not a Uniswap position link.', { code: 'BAD_LINK' });
    if (!req.chain) throw new EndpointError('That chain is not supported yet.', { code: 'BAD_CHAIN' });
  }
  try {
    const { row, tick } = await addPosition({ ...req, chatId: user.id, addedBy: user.id });
    return view(row, tick);
  } catch (e) {
    if (e instanceof UserError) throw new EndpointError(e.message, { code: 'REFUSED' });
    throw e;
  }
}
