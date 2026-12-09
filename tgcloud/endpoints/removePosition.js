import { EndpointError } from 'sdk';
import { removePosition } from '../lib/store.js';

export default async function (input, ctx) {
  const ok = await removePosition(ctx.initData.user.id, Number(input.id));
  if (!ok) throw new EndpointError('No such position.', { code: 'NOT_FOUND' });
  return { removed: Number(input.id) };
}
