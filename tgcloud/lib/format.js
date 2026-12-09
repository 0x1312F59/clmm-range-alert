// Message text (HTML parse mode).
import { CHAINS } from './chains.js';
import { describe, fmtNum, STATUS } from './uni.js';

export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const LABEL = {
  [STATUS.IN]: '🟢 In range',
  [STATUS.NEAR]: '🟡 Near the edge',
  [STATUS.OUT_BELOW]: '🔴 Out of range',
  [STATUS.OUT_ABOVE]: '🔴 Out of range',
  [STATUS.CLOSED]: '⚪ Closed',
};

export function positionLink(row) {
  const c = CHAINS[row.chain];
  if (c.uniswapSlug) return `https://app.uniswap.org/positions/v${row.version}/${c.uniswapSlug}/${row.tokenId}`;
  const nft = row.version === 3 ? c.v3.positionManager : c.v4.positionManager;
  return `${c.explorer}/nft/${nft}/${row.tokenId}`;
}

export function title(row) {
  return `<b>${esc(row.sym0)}/${esc(row.sym1)}</b> · v${row.version} · ${esc(CHAINS[row.chain].name)} · <a href="${positionLink(row)}">#${esc(row.tokenId)}</a>`;
}

export function detail(row, tick) {
  if (tick == null) return 'Price: waiting for the next check…';
  const d = describe(row, tick);
  const lines = [
    `Price: 1 ${esc(d.base)} = <b>${fmtNum(d.price)}</b> ${esc(d.quote)}`,
    `Range: ${fmtNum(d.lower)} – ${fmtNum(d.upper)} ${esc(d.quote)}`,
  ];
  if (tick >= row.tickLower && tick < row.tickUpper) {
    lines.push(`Room: −${fmtNum(d.downPct)}% / +${fmtNum(d.upPct)}% before leaving the range`);
  }
  return lines.join('\n');
}

export function statusLine(row, status) {
  if (status === STATUS.OUT_BELOW) return `${LABEL[status]}: now 100% ${esc(row.sym0)}, earning no fees`;
  if (status === STATUS.OUT_ABOVE) return `${LABEL[status]}: now 100% ${esc(row.sym1)}, earning no fees`;
  if (status === STATUS.NEAR) return `${LABEL[status]} (within ${fmtNum(row.nearPct)}%)`;
  return LABEL[status];
}

const isOut = (s) => s === STATUS.OUT_BELOW || s === STATUS.OUT_ABOVE;

export function alertText(row, status, tick, prev) {
  let head = statusLine(row, status);
  if (status === STATUS.CLOSED) head = '⚪ Position closed, alerts stopped';
  else if (status === STATUS.IN) head = '✅ Back in range';
  else if (status === STATUS.NEAR && isOut(prev)) head = '✅ Back in range, still near the edge';
  return [`<b>${head}</b>`, title(row), status === STATUS.CLOSED ? '' : detail(row, tick)].filter(Boolean).join('\n');
}

export function card(row, status, tick) {
  return [`<code>${row.id}</code> ${title(row)}`, statusLine(row, status), detail(row, tick)].join('\n');
}
