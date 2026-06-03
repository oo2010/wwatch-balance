import { getBalance } from './rpc.ts';

export interface WatchOptions {
  address: string;
  rpcUrl: string;
  intervalMs: number;
  timeoutMs: number;
  once: boolean;
}

export interface BalanceSample {
  balance: bigint;
  delta: bigint | null;
  checkedAt: Date;
}

export type BalanceFetcher = (rpcUrl: string, address: string, timeoutMs: number) => Promise<bigint>;

export interface WatchDeps {
  fetchBalance?: BalanceFetcher;
  sleep?: (ms: number) => Promise<void>;
  now?: () => Date;
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function balanceDelta(previous: bigint | null, current: bigint): bigint | null {
  return previous === null ? null : current - previous;
}

export async function watchBalances(
  options: WatchOptions,
  onSample: (sample: BalanceSample) => void,
  deps: WatchDeps = {},
): Promise<void> {
  const fetchBalance =
    deps.fetchBalance ??
    ((rpcUrl, address, timeoutMs) => getBalance(rpcUrl, address, { timeoutMs }));
  const sleep = deps.sleep ?? defaultSleep;
  const now = deps.now ?? (() => new Date());
  let previous: bigint | null = null;

  while (true) {
    const balance = await fetchBalance(options.rpcUrl, options.address, options.timeoutMs);
    const delta = balanceDelta(previous, balance);
    previous = balance;
    onSample({ balance, delta, checkedAt: now() });

    if (options.once) {
      return;
    }
    await sleep(options.intervalMs);
  }
}
