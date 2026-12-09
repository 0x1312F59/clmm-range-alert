# clmm-range-alert

A Telegram bot that watches Uniswap v3 and v4 liquidity positions and messages you when one
**leaves its price range**, **gets close to an edge**, or **comes back**. It runs entirely on
[Telegram Serverless](https://core.telegram.org/bots/serverless/): no server, no database to host,
no npm packages at runtime.

> **Status: not yet run on Telegram Serverless.** Access to the platform is behind a waitlist,
> and this project is waiting for it. What is tested so far: the chain reads (v3/v4 positions and
> pool ticks on Ethereum and Robinhood Chain, against real positions through public RPCs) and the
> unit tests below. The handlers, the scheduled task, the endpoints and the database code follow
> the SDK reference shipped with `@tgcloud/cli` 0.3.0 but have not been deployed yet.

Chains: **Ethereum** and **Robinhood Chain** (v3 + v4 on both). Read-only: the bot never asks for a
wallet, a signature or a key. Positions are public on-chain data, looked up by NFT token id.

```
🔴 Out of range: now 100% USDG, earning no fees
SPCX/USDG · v3 · Robinhood Chain · #1780606
Price: 1 SPCX = 133.41 USDG
Range: 131.26 – 133.24 USDG
```

## Using it

| | |
|---|---|
| `/add eth 1234567` | watch a position (v3 or v4 is detected; add `v3`/`v4` if both exist) |
| `/add robinhood v4 4461275 3%` | ...and warn when the price is within 3% of an edge (default 5%) |
| paste `app.uniswap.org/positions/v3/ethereum/…` | same as `/add` |
| `/list` | positions in this chat with live status, plus remove buttons |
| `/near <id> <pct>` | change the warning distance (`0` = only in/out alerts) |
| `/remove <id>`, `/mute`, `/unmute` | |

Works in groups too: anyone can add, only admins (or whoever added a position) can remove or
change it. Up to 20 positions per chat. The Mini App (`web/index.html`) shows the same list with
a range bar and lets you add/remove positions.

## How it works

```
tgcloud/
  schema.js               positions table (SQLite)
  handlers/message.js     commands and pasted links
  handlers/callback_query.js  "Remove" buttons
  tasks/check.js          every minute: one eth_call per pool, alert on status change
  endpoints/*.js          Mini App API (init data verified by the platform)
  lib/reader.js           reads positions/ticks through an injected `call` (testable in Node)
  lib/rpcCore.js          batched eth_call with RPC fallback
  lib/abi.js, keccak.js   minimal ABI + Keccak-256 (no npm in the runtime)
  lib/uni.js              range status, prices, display orientation
web/index.html            Mini App, plain HTML, served as static files
```

- **Reading positions.** v3: `NonfungiblePositionManager.positions(id)` → `factory.getPool`.
  v4: `PositionManager.getPoolAndPositionInfo(id)`; the PoolId is `keccak256(abi.encode(PoolKey))`
  and the ticks are unpacked from `PositionInfo`. Current tick: v3 `pool.slot0()`, v4
  `StateView.getSlot0(poolId)`.
- **Checking.** A schedule (`tgcloud.jsonc`, `* * * * *`) runs `tasks/check`. Positions are grouped by
  pool, so 100 positions in 10 pools cost 10 calls in one batch per chain. Every 10th minute it also
  reads liquidity, so closed or burned positions get one final message and stop being checked.
- **Alerts.** A position stores the last status the chat was told about (`in`, `near`, `out_below`,
  `out_above`, `closed`). A message goes out only when the status changes, at most once per 10
  minutes per position (`cache.add` cooldown), so a price chopping around an edge doesn't spam.
  Drifting from `near` back to `in` is recorded quietly. The status is written before sending:
  tasks run at most once, and a missed alert is better than a duplicate.
- **Prices** are shown the way people quote them (stables, then ETH, as the quote token), whatever
  the token0/token1 order is on-chain.
- **Current ticks** are cached for the Mini App and `/list`, so opening them costs no RPC calls.

## Deploy your own

Needs Node.js 18+ and a bot from [@BotFather](https://t.me/BotFather).

```bash
npm install
npx tgcloud login      # token from BotFather → your bot → Serverless → CLI Access
npx tgcloud push       # deploys code, schedule and the Mini App; prints the Mini App URL
npx tgcloud migrate    # creates the positions table
```

Then put the printed URL in `tgcloud/lib/config.js` (`MINI_APP_URL`) and push again, so `/start`
shows the dashboard button. In BotFather you can also set it as the menu button.

RPCs are public endpoints listed in `tgcloud/lib/chains.js`; the first one that answers a batch
is used. Adding a chain means adding an entry there with its v3 factory, v3/v4 position managers
and v4 StateView.

## Tests

```bash
npm test                                 # unit tests: keccak, ABI, range math, parsing
npm run live -- ethereum 3 1419604       # read a real position through public RPCs
npm run live -- robinhood 4 4461275
```

## Limits

- Checked once a minute; a schedule tick can start up to a minute late. Fine for range alerts,
  not for trading.
- Displayed prices come from the pool tick (±0.01%), not from `sqrtPriceX96`.
- Unclaimed fees and position value are not shown yet.
- Public RPCs can rate-limit. A failed minute is skipped, not retried.

## License

MIT
