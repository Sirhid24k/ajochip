import { defineChain } from 'viem';

/** X Layer mainnet. Chain ID read from https://rpc.xlayer.tech (`eth_chainId` = 0xc4) on 2026-11-23. */
export const xLayer = defineChain({
  id: 196,
  name: 'X Layer',
  nativeCurrency: { name: 'OKB', symbol: 'OKB', decimals: 18 },
  rpcUrls: { default: { http: ['https://rpc.xlayer.tech'] } },
});
