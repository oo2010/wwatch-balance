# wwatch-balance

`wwatch` polls an EVM-style address balance over JSON-RPC and prints a line whenever it samples. It is a single Node 22 process with no runtime dependencies.

## Quick start

```sh
node --experimental-strip-types src/wwatch.ts 0xabc --rpc http://localhost:8545 --interval 2000
```

For a single reading:

```sh
node --experimental-strip-types src/wwatch.ts 0xabc --rpc http://localhost:8545 --once
```

The CLI is named `wwatch`; the examples invoke it through Node 22's type stripping.

## Options

| Flag | Default | Description |
| --- | --- | --- |
| `--rpc <url>` | `http://127.0.0.1:8545` | JSON-RPC endpoint used for `eth_getBalance`. |
| `--interval <ms>` | `5000` | Delay between polls. Positive integer. |
| `--timeout <ms>` | `4000` | Request timeout. Positive integer. |
| `--once` | off | Print one sample and exit. |
| `--json` | off | Emit one JSON object per line. |
| `-h`, `--help` | | Print usage. |

The address is the first positional argument. It must start with `0x` and contain hex characters. Short values such as `0xabc` are accepted for local stubs.

## Output

Human output includes an ISO timestamp, address, balance in ETH, and the delta from the previous sample:

```text
[2024-01-01T00:00:00.000Z] 0xabc balance 1.5 ETH (first sample)
[2024-01-01T00:00:02.000Z] 0xabc balance 1.75 ETH (+0.25 ETH)
```

`--json` keeps the same fields in a newline-delimited object:

```json
{"address":"0xabc","balance":"1.5","balanceWei":"1500000000000000000","delta":null,"deltaWei":null,"checkedAt":"2024-01-01T00:00:00.000Z"}
```

Balances and deltas are formatted to six decimal places. Raw wei values are included for scripts that need exact integers.

## Exit codes

| Code | Meaning |
| --- | --- |
| `0` | Successful sample or help output. |
| `1` | RPC, timeout, or transport error. |
| `2` | Invalid arguments. |

## Development

```sh
npm test
```

Tests use the Node test runner and a stub fetch function; no RPC node is required.
