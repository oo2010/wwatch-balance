export type JsonResponse = {
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
};

export type FetchLike = (
  url: string,
  init: {
    method: string;
    headers: Record<string, string>;
    body: string;
    signal: AbortSignal;
  },
) => Promise<JsonResponse>;

export class RpcError extends Error {
  status: number | null;

  constructor(message: string, status: number | null = null) {
    super(message);
    this.name = 'RpcError';
    this.status = status;
  }
}

export function isAddress(value: string): boolean {
  return /^0x[0-9a-fA-F]{1,64}$/.test(value);
}

export function parseWei(value: string): bigint {
  if (!/^0x[0-9a-fA-F]+$/.test(value)) {
    throw new RpcError(`invalid balance value: ${value}`);
  }
  return BigInt(value);
}

const DECIMALS = 18;
const BASE = 10n ** 18n;

export function formatWei(value: bigint, precision = 6): string {
  const sign = value < 0n ? '-' : '';
  const abs = value < 0n ? -value : value;
  const whole = abs / BASE;
  const fraction = abs % BASE;
  const digits = fraction.toString().padStart(DECIMALS, '0');
  const clipped = digits.slice(0, precision).replace(/0+$/, '');
  return clipped.length > 0 ? `${sign}${whole}.${clipped}` : `${sign}${whole}`;
}

export interface BalanceRequestOptions {
  timeoutMs?: number;
  fetchImpl?: FetchLike;
}

export async function getBalance(
  rpcUrl: string,
  address: string,
  options: BalanceRequestOptions = {},
): Promise<bigint> {
  if (!isAddress(address)) {
    throw new RpcError(`invalid address: ${address}`);
  }

  const timeoutMs = options.timeoutMs ?? 5000;
  const fetchImpl = options.fetchImpl ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchImpl(rpcUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'eth_getBalance',
        params: [address, 'latest'],
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new RpcError(`rpc returned http ${response.status}`, response.status);
    }

    const payload = (await response.json()) as {
      result?: unknown;
      error?: { message?: string };
    };

    if (payload.error) {
      throw new RpcError(payload.error.message ?? 'rpc error');
    }
    if (typeof payload.result !== 'string') {
      throw new RpcError('rpc response missing result');
    }

    return parseWei(payload.result);
  } finally {
    clearTimeout(timer);
  }
}
