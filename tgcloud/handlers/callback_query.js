// Inline "Remove" buttons under /list.
import { api } from 'sdk';
import { removePosition, getPosition, canManage } from '../lib/store.js';

export default async function (q) {
  const m = /^rm:(\d+)$/.exec(q.data ?? '');
  const chat = q.message?.chat;
  if (!m || !chat) return api.answerCallbackQuery({ callback_query_id: q.id });
  const id = Number(m[1]);
  const row = await getPosition(chat.id, id);
  if (!row) return api.answerCallbackQuery({ callback_query_id: q.id, text: 'Already removed' });
  if (!(await canManage(chat, q.from.id, row.addedBy))) {
    return api.answerCallbackQuery({ callback_query_id: q.id, text: 'Only group admins can remove positions.', show_alert: true });
  }
  await removePosition(chat.id, id);
  await api.answerCallbackQuery({ callback_query_id: q.id, text: `Removed ${id} · ${row.sym0}/${row.sym1}` });
}
