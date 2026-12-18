import test from 'node:test';
import assert from 'node:assert/strict';
import { formatWei, getBalance, parseWei, RpcError } from '../src/rpc.ts';
import { balanceDelta, watchBalances } from '../src/watch.ts';
import { formatSample, parseCli, UsageError } from '../src/wwatch.ts';

test('parseCli reads the documented command', () => {
  const options = parseCli([
    '0xabc',
    '--rpc',
    'http://localhost:8545',
    '--interval',
    '2000',
    '--once',
    '--json',
  ]);
  assert.ok(options);
  assert.equal(options.address, '0xabc');
  assert.equal(options.rpcUrl, 'http://localhost:8545');
  assert.equal(options.intervalMs, 2000);
  assert.equal(options.once, true);
  assert.equal(options.json, true);
});

test('parseCli rejects missing address', () => {
  assert.throws(() => parseCli(['--once']), UsageError);
});

test('parseCli returns null for help', () => {
  assert.equal(parseCli(['--help']), null);
});

test('formatWei trims trailing zeroes', () => {
  assert.equal(formatWei(1_500_000_000_000_000_000n), '1.5');
  assert.equal(formatWei(0n), '0');
  assert.equal(formatWei(-250_000_000_000_000_000n), '-0.25');
});

test('parseWei handles hex quantities', () => {
  assert.equal(parseWei('0x10'), 16n);
  assert.throws(() => parseWei('10'), RpcError);
});

test('balanceDelta keeps the first sample neutral', () => {
  assert.equal(balanceDelta(null, 5n), null);
  assert.equal(balanceDelta(5n, 8n), 3n);
  assert.equal(balanceDelta(8n, 5n), -3n);
});

test('getBalance posts eth_getBalance', async () => {
  let body = '';
  const fakeFetch = async (_url: string, init: { body: string }) => {
    body = init.body;
    return { ok: true, status: 200, json: async () => ({ result: '0xde0b6b3a7640000' }) };
  };
  const balance = await getBalance('http://localhost:8545', '0xabc', {
    fetchImpl: fakeFetch,
    timeoutMs: 50,
  });
  assert.equal(balance, 1_000_000_000_000_000_000n);
  assert.match(body, /eth_getBalance/);
});

test('getBalance reports rpc errors', async () => {
  const fakeFetch = async () => ({
    ok: true,
    status: 200,
    json: async () => ({ error: { message: 'boom' } }),
  });
  await assert.rejects(
    () => getBalance('http://localhost:8545', '0xabc', { fetchImpl: fakeFetch, timeoutMs: 50 }),
    /boom/,
  );
});

test('watchBalances emits one sample in once mode', async () => {
  const samples: Array<{ balance: bigint; delta: bigint | null }> = [];
  await watchBalances(
    {
      address: '0xabc',
      rpcUrl: 'http://localhost:8545',
      intervalMs: 100,
      timeoutMs: 50,
      once: true,
    },
    (sample) => samples.push(sample),
    {
      fetchBalance: async () => 2_000_000_000_000_000_000n,
      now: () => new Date('2024-01-01T00:00:00Z'),
    },
  );
  assert.equal(samples.length, 1);
  assert.equal(samples[0].balance, 2_000_000_000_000_000_000n);
  assert.equal(samples[0].delta, null);
});

test('formatSample emits stable JSON fields', () => {
  const sample = {
    balance: 2_500_000_000_000_000_000n,
    delta: 500_000_000_000_000_000n,
    checkedAt: new Date('2024-01-01T00:00:00Z'),
  };
  const parsed = JSON.parse(formatSample('0xabc', sample, true)) as Record<string, unknown>;
  assert.equal(parsed.balance, '2.5');
  assert.equal(parsed.delta, '0.5');
  assert.equal(parsed.balanceWei, '2500000000000000000');
  assert.match(formatSample('0xabc', sample, false), /\+0\.5 ETH/);
});

test('formatSample includes raw wei for scripts', () => {
  const sample = {
    balance: 1n,
    delta: null,
    checkedAt: new Date('2024-01-01T00:00:00Z'),
  };
  const parsed = JSON.parse(formatSample('0xabc', sample, true)) as Record<string, unknown>;
  assert.equal(parsed.balanceWei, '1');
  assert.equal(parsed.deltaWei, null);
});
