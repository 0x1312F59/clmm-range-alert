import { test } from 'node:test';
import assert from 'node:assert/strict';
import { keccak256, hexToBytes } from '../tgcloud/lib/keccak.js';
import { decodeSymbol, wInt } from '../tgcloud/lib/abi.js';
import { rangeStatus, describe, invertDisplay, tickToPrice, STATUS, fmtNum } from '../tgcloud/lib/uni.js';
import { parseAdd, parseLink } from '../tgcloud/lib/parse.js';

test('keccak256 matches known vectors', () => {
  assert.equal(keccak256(new Uint8Array()), '0xc5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470');
  assert.equal(keccak256(new TextEncoder().encode('abc')), '0x4e03657aea45a94fc7d47ba826c8d667c0d1e6e33a64a036ec44f58fa12d6c45');
  // multi-block input (300 bytes > 136-byte rate), checked with `cast keccak`
  assert.equal(keccak256(hexToBytes('07'.repeat(300))), '0x4d8e06a2ea36a409a5388896fd1535153f4d61f2eb6601ae357e34e1bd73692a');
});

test('decodeSymbol handles string and bytes32 returns', () => {
  const str = '0x' + (32n).toString(16).padStart(64, '0') + (4n).toString(16).padStart(64, '0') + '55534443'.padEnd(64, '0');
  assert.equal(decodeSymbol(str), 'USDC');
  assert.equal(decodeSymbol('0x' + '4d4b52'.padEnd(64, '0')), 'MKR');
  assert.equal(decodeSymbol('0x'), null);
});

test('int24 decoding keeps the sign', () => {
  assert.equal(wInt('f'.repeat(58) + 'fbd2c8', 24), -273720n);
  assert.equal(wInt('0'.repeat(58) + '013e0c', 24), 81420n);
});

test('rangeStatus: edges are [lower, upper)', () => {
  assert.equal(rangeStatus(-10, 0, 100, 0), STATUS.OUT_BELOW);
  assert.equal(rangeStatus(0, 0, 100, 0), STATUS.IN);
  assert.equal(rangeStatus(100, 0, 100, 0), STATUS.OUT_ABOVE);
  assert.equal(rangeStatus(50, 0, 10000, 5), STATUS.NEAR);   // 0.5% above lower
  assert.equal(rangeStatus(5000, 0, 10000, 5), STATUS.IN);   // ~65% from both edges
  assert.equal(rangeStatus(50, 0, 10000, 0), STATUS.IN);     // warning off
});

test('prices: decimals and stable-quoted display', () => {
  // WETH(18)/USDC(6): USDC is token0 on mainnet, tick 195000 → 1 ETH ≈ 3401.6 USDC
  assert.ok(Math.abs(1 / tickToPrice(195000, 6, 18) - 3401.58) < 0.01);
  assert.equal(invertDisplay('USDC', 'WETH'), true);
  assert.equal(invertDisplay('WETH', 'USDC'), false);
  const pos = { sym0: 'USDC', sym1: 'WETH', dec0: 6, dec1: 18, tickLower: 190000, tickUpper: 200000 };
  const d = describe(pos, 195000);
  assert.equal(d.base, 'WETH');
  assert.equal(d.quote, 'USDC');
  assert.ok(d.lower < d.price && d.price < d.upper);
  assert.ok(d.downPct > 0 && d.upPct > 0);
  // the bar flips with the display: a tick near tickLower means a high ETH price
  assert.ok(describe(pos, 190500).bar > 0.9);
});

test('fmtNum', () => {
  assert.equal(fmtNum(3748.0412), '3,748.04');
  assert.equal(fmtNum(0.0000329512), '0.000032951');
  assert.equal(fmtNum(Infinity), '∞');
});

test('parseLink and parseAdd', () => {
  assert.deepEqual(parseLink('see https://app.uniswap.org/positions/v4/ethereum/549393 ok'),
    { version: 4, chain: 'ethereum', tokenId: '549393', chainName: 'ethereum' });
  assert.equal(parseLink('https://app.uniswap.org/positions/v3/base/1').chain, null);
  assert.deepEqual(parseAdd('eth v3 1419604'), { chain: 'ethereum', version: 3, tokenId: '1419604', nearPct: null });
  assert.deepEqual(parseAdd('#4461275 robinhood 2.5%'), { chain: 'robinhood', version: null, tokenId: '4461275', nearPct: 2.5 });
  assert.match(parseAdd('https://app.uniswap.org/positions/v3/base/1').error, /not supported/);
  assert.match(parseAdd('eth').error, /token id/);
  assert.match(parseAdd('123').error, /chain/);
  assert.match(parseAdd('eth 12 banana').error, /banana/);
});
