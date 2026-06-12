import { pathToFileURL } from 'node:url';
import { formatWei, isAddress } from './rpc.ts';
import { watchBalances, type BalanceSample } from './watch.ts';

export interface CliOptions {
  address: string;
  rpcUrl: string;
  intervalMs: number;
  timeoutMs: number;
  once: boolean;
  json: boolean;
}

export class UsageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UsageError';
  }
}

export const HELP_TEXT = `Usage: wwatch <address> [options]

Watch an EVM-style address balance by polling a JSON-RPC endpoint.

Options:
  --rpc <url>        JSON-RPC endpoint (default: http://127.0.0.1:8545)
  --interval <ms>    Poll interval in milliseconds (default: 5000)
  --timeout <ms>     Request timeout in milliseconds (default: 4000)
  --once             Print one sample and exit
  --json             Emit newline-delimited JSON
  -h, --help         Show this help

Example:
  wwatch 0xabc --rpc http://localhost:8545 --interval 2000`;

function positiveInt(raw: string, flag: string): number {
  const value = Number(raw);
  if (!Number.isInteger(value) || value <= 0) {
    throw new UsageError(`${flag} expects a positive integer`);
  }
  return value;
}

export function parseCli(argv: string[]): CliOptions | null {
  if (argv.includes('--help') || argv.includes('-h')) {
    return null;
  }

  let address = '';
  let rpcUrl = 'http://127.0.0.1:8545';
  let intervalMs = 5000;
  let timeoutMs = 4000;
  let once = false;
  let json = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--rpc') {
      const next = argv[i + 1];
      if (!next) throw new UsageError('--rpc expects a url');
      rpcUrl = next;
      i += 1;
    } else if (arg === '--interval') {
      const next = argv[i + 1];
      if (!next) throw new UsageError('--interval expects milliseconds');
      intervalMs = positiveInt(next, '--interval');
      i += 1;
    } else if (arg === '--timeout') {
      const next = argv[i + 1];
      if (!next) throw new UsageError('--timeout expects milliseconds');
      timeoutMs = positiveInt(next, '--timeout');
      i += 1;
    } else if (arg === '--once') {
      once = true;
    } else if (arg === '--json') {
      json = true;
    } else if (arg.startsWith('-')) {
      throw new UsageError(`unknown option: ${arg}`);
    } else if (address === '') {
      address = arg;
    } else {
      throw new UsageError(`unexpected argument: ${arg}`);
    }
  }

  if (!address) {
    throw new UsageError('address is required');
  }
  if (!isAddress(address)) {
    throw new UsageError(`invalid address: ${address}`);
  }

  return { address, rpcUrl, intervalMs, timeoutMs, once, json };
}

export function formatSample(address: string, sample: BalanceSample, json: boolean): string {
  if (json) {
    return JSON.stringify({
      address,
      balance: formatWei(sample.balance),
      balanceWei: sample.balance.toString(),
      delta: sample.delta === null ? null : formatWei(sample.delta),
      deltaWei: sample.delta === null ? null : sample.delta.toString(),
      checkedAt: sample.checkedAt.toISOString(),
    });
  }

  const stamp = sample.checkedAt.toISOString();
  if (sample.delta === null) {
    return `[${stamp}] ${address} balance ${formatWei(sample.balance)} ETH (first sample)`;
  }
  const sign = sample.delta > 0n ? '+' : '';
  return `[${stamp}] ${address} balance ${formatWei(sample.balance)} ETH (${sign}${formatWei(sample.delta)} ETH)`;
}

export async function main(argv: string[]): Promise<number> {
  let options: CliOptions | null;
  try {
    options = parseCli(argv);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`wwatch: ${message}`);
    return 2;
  }

  if (options === null) {
    console.log(HELP_TEXT);
    return 0;
  }

  const cli = options;
  try {
    await watchBalances(
      {
        address: cli.address,
        rpcUrl: cli.rpcUrl,
        intervalMs: cli.intervalMs,
        timeoutMs: cli.timeoutMs,
        once: cli.once,
      },
      (sample) => {
        console.log(formatSample(cli.address, sample, cli.json));
      },
    );
    return 0;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`wwatch: ${message}`);
    return 1;
  }
}

const entry = process.argv[1];
if (entry && import.meta.url === pathToFileURL(entry).href) {
  main(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
  });
}
