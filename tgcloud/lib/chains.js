// Chains the bot watches. Addresses are verified on-chain (factory() /
// poolManager() of each manager). RPCs are public endpoints that accept
// JSON-RPC batches; the first one that answers wins.

export const CHAINS = {
  ethereum: {
    id: 1,
    name: 'Ethereum',
    native: { symbol: 'ETH', decimals: 18 },
    rpcs: ['https://ethereum-rpc.publicnode.com', 'https://eth.drpc.org'],
    explorer: 'https://etherscan.io',
    uniswapSlug: 'ethereum',
    v3: {
      factory: '0x1f98431c8ad98523631ae4a59f267346ea31f984',
      positionManager: '0xc36442b4a4522e871399cd717abdd847ab11fe88',
    },
    v4: {
      positionManager: '0xbd216513d74c8cf14cf4747e6aaa6420ff64ee9e',
      stateView: '0x7ffe42c4a5deea5b0fec41c94c136cf115597227',
    },
  },
  robinhood: {
    id: 4663,
    name: 'Robinhood Chain',
    native: { symbol: 'ETH', decimals: 18 },
    rpcs: ['https://rpc-robinhood.globalstake.io', 'https://rpc.chain.robinhood.com'],
    explorer: 'https://robin.etherscan.io',
    uniswapSlug: null,
    v3: {
      factory: '0x1f7d7550b1b028f7571e69a784071f0205fd2efa',
      positionManager: '0x73991a25c818bf1f1128deaab1492d45638de0d3',
    },
    v4: {
      positionManager: '0x58daec3116aae6d93017baaea7749052e8a04fa7',
      stateView: '0xf3334192d15450cdd385c8b70e03f9a6bd9e673b',
    },
  },
};

const ALIASES = {
  eth: 'ethereum', ethereum: 'ethereum', mainnet: 'ethereum', '1': 'ethereum',
  rh: 'robinhood', robinhood: 'robinhood', hood: 'robinhood', '4663': 'robinhood',
};

export function resolveChain(name) {
  return ALIASES[String(name || '').toLowerCase()] ?? null;
}
