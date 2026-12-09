import { fetch } from 'sdk';
import { CHAINS } from './chains.js';
import { makeCall } from './rpcCore.js';

export const call = makeCall(fetch, (chainKey) => CHAINS[chainKey].rpcs);
