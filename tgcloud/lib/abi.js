// Minimal ABI helpers: just what the bot needs to read Uniswap contracts.
// Calldata in, 32-byte words out. No dependencies (npm is not available
// inside the tgcloud runtime).

export const SEL = {
  // Uniswap v3
  positions: '0x99fbab88',             // positions(uint256)
  getPool: '0x1698ee82',               // getPool(address,address,uint24)
  slot0: '0x3850c7bd',                 // slot0()
  // Uniswap v4
  getPoolAndPositionInfo: '0x7ba03aad', // getPoolAndPositionInfo(uint256)
  getPositionLiquidity: '0x1efeed33',   // getPositionLiquidity(uint256)
  getSlot0: '0xc815641c',               // StateView.getSlot0(bytes32)
  // ERC-20
  symbol: '0x95d89b41',
  decimals: '0x313ce567',
};

export function encUint(v) {
  const n = BigInt(v);
  if (n < 0n) throw new RangeError('negative uint');
  return n.toString(16).padStart(64, '0');
}

export function encAddress(a) {
  return a.toLowerCase().replace(/^0x/, '').padStart(64, '0');
}

export function encBytes32(h) {
  return h.toLowerCase().replace(/^0x/, '').padStart(64, '0');
}

export function words(hex) {
  const h = (hex || '').replace(/^0x/, '');
  const out = [];
  for (let i = 0; i + 64 <= h.length; i += 64) out.push(h.slice(i, i + 64));
  return out;
}

export const wUint = (w) => BigInt('0x' + w);
export const wInt = (w, bits) => BigInt.asIntN(bits, BigInt('0x' + w));
export const wAddress = (w) => '0x' + w.slice(24);

// ERC-20 symbol(): a dynamic string, or bytes32 for old tokens (MKR, SAI).
export function decodeSymbol(hex) {
  const ws = words(hex);
  if (ws.length === 0) return null;
  if (ws.length === 1) return bytesToText(ws[0]);
  const off = Number(wUint(ws[0])) / 32;
  const len = Number(wUint(ws[off]));
  const data = ws.slice(off + 1).join('').slice(0, len * 2);
  return bytesToText(data);
}

function bytesToText(h) {
  let s = '';
  for (let i = 0; i + 2 <= h.length; i += 2) {
    const c = parseInt(h.slice(i, i + 2), 16);
    if (c === 0) break;
    s += String.fromCharCode(c);
  }
  try {
    s = decodeURIComponent(escape(s)); // UTF-8 bytes to text
  } catch {}
  return s.replace(/[\u0000-\u001f]/g, '').trim().slice(0, 24) || null;
}
