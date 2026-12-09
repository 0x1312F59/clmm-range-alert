import { EndpointError } from 'sdk';
import { setNear, UserError } from '../lib/store.js';

export default async function (input, ctx) {
  try {
    const ok = await setNear(ctx.initData.user.id, Number(input.id), Number(input.pct));
    if (!ok) throw new EndpointError('No such position.', { code: 'NOT_FOUND' });
    return { id: Number(input.id), nearPct: Number(input.pct) };
  } catch (e) {
    if (e instanceof UserError) throw new EndpointError(e.message, { code: 'REFUSED' });
    throw e;
  }
}
