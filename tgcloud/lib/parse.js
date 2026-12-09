// Parses "/add" arguments and pasted Uniswap links. Pure, unit-tested.
import { resolveChain } from './chains.js';

// https://app.uniswap.org/positions/v4/ethereum/12345 (also /pool/12345?chain=…)
const LINK = /app\.uniswap\.org\/positions\/v([34])\/([a-z_]+)\/(\d+)/i;
const LEGACY = /app\.uniswap\.org\/(?:#\/)?pools?\/(\d+)(?:\?chain=([a-z_]+))?/i;

export function parseLink(text) {
  const m = LINK.exec(text);
  if (m) return { version: Number(m[1]), chain: resolveChain(m[2]), tokenId: m[3], chainName: m[2] };
  const l = LEGACY.exec(text);
  if (l) return { version: 3, chain: resolveChain(l[2] || 'ethereum'), tokenId: l[1], chainName: l[2] || 'ethereum' };
  return null;
}

// "/add eth v3 12345 3%" in any order. -> { chain, version, tokenId, nearPct } | { error }
export function parseAdd(args) {
  const link = parseLink(args);
  const out = { chain: null, version: null, tokenId: null, nearPct: null };
  if (link) Object.assign(out, link);
  for (const raw of args.split(/\s+/).filter(Boolean)) {
    const t = raw.toLowerCase();
    if (t.includes('uniswap.org')) continue;
    const v = /^v([34])$/.exec(t);
    const pct = /^(?:near=)?(\d+(?:\.\d+)?)%$/.exec(t);
    if (v) out.version = Number(v[1]);
    else if (pct) out.nearPct = Number(pct[1]);
    else if (/^#?\d+$/.test(t) && !resolveChain(t)) out.tokenId = t.replace('#', '');
    else if (resolveChain(t)) out.chain = resolveChain(t);
    else return { error: `I don't understand "${raw}".` };
  }
  if (link && !link.chain) return { error: `Chain "${link.chainName}" is not supported yet.` };
  if (!out.chain) return { error: 'Which chain? Use eth or robinhood.' };
  if (!out.tokenId) return { error: 'Which position? Give its token id (the number in the Uniswap position URL).' };
  return out;
}
