# Crypto market snapshot

A GitHub Action that puts live crypto prices and the Fear and Greed index into your README, an issue, a Slack message or any other step of a workflow.

Free. No API key. No dependencies. Data comes from [web3coverage](https://web3coverage.com/en/charts?utm_source=github&utm_medium=addon&utm_campaign=action).

## Keep a price table in your README

Add two markers to `README.md`:

```md
<!-- CRYPTO:START -->
<!-- CRYPTO:END -->
```

Then add `.github/workflows/crypto.yml`:

```yaml
name: Crypto snapshot
on:
  schedule:
    - cron: '0 * * * *'
  workflow_dispatch:
permissions:
  contents: write
jobs:
  update:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: web3coverage/crypto-market-action@v1.0.1
        with:
          symbols: BTC,ETH,SOL
          file: README.md
      - run: |
          git config user.name "github-actions[bot]"
          git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
          git diff --quiet || (git commit -am "Update crypto snapshot" && git push)
```

The block between the markers will look like this:

| Coin | Price | 24h | 7d |
|---|---:|---:|---:|
| BTC | $45,332 | +1.34% | -1.68% |
| ETH | $1,473 | 0.00% | +4.51% |
| SOL | $57.47 | +0.09% | +1.34% |

Market cap $1.71T · BTC dominance 53.34% · Fear and Greed 12 (Extreme fear)

Updated 2026-12-22 14:00 UTC · Data: [web3coverage](https://web3coverage.com/en/charts?utm_source=github&utm_medium=addon&utm_campaign=action)

Tickers in the real block link to the coin pages. Tickers outside the top 100 are skipped with a warning in the log.

## Use the numbers in other steps

```yaml
- id: crypto
  uses: web3coverage/crypto-market-action@v1.0.1
  with:
    symbols: BTC,ETH
- if: ${{ steps.crypto.outputs.fear_greed < 25 }}
  run: echo "Extreme fear today"
```

## Inputs

| Name | Default | What it does |
|---|---|---|
| `symbols` | `BTC,ETH,SOL` | Comma separated tickers, up to 50, from the top 100 coins |
| `file` | empty | File to update between the markers. Empty means outputs only |
| `marker` | `CRYPTO` | Marker name, for several blocks in one file |

## Outputs

| Name | What it holds |
|---|---|
| `markdown` | The table and the market line as Markdown |
| `json` | Raw prices and market overview |
| `fear_greed` | Fear and Greed index, 0 to 100, or `n/a` when it is unavailable |
| `changed` | `true` when the file was updated |

## Limits

The endpoint allows 120 requests per 10 minutes per IP. One run makes two requests. An hourly schedule is enough: prices on the site refresh every few minutes.

## License

MIT
