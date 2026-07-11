#!/usr/bin/env bash

set -euo pipefail

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
playground_dir="${script_dir}/playground"
spec="${playground_dir}/xgoja.yaml"
binary="${playground_dir}/dist/transcript-rag-representations"
fixture="${playground_dir}/fixtures/summary-smoke.minitrace.json"
cache_root="${playground_dir}/work/live-summary-cache"
xgoja_checkout="/home/manuel/code/wesen/go-go-golems/go-go-goja"

mkdir -p "${playground_dir}/dist" "${playground_dir}/work"
rm -rf "${cache_root}"
trap 'rm -rf "${cache_root}"' EXIT

command -v ollama >/dev/null
ollama list | grep -q '^qwen3:4b'

xgoja doctor -f "${spec}"
xgoja build \
  -f "${spec}" \
  --output "${binary}" \
  --xgoja-replace "${xgoja_checkout}"

first="$("${binary}" playground rag summarize "${fixture}" \
  --max-runes 1000 \
  --overlap-spans 0 \
  --summary-profile ollama-summary-qwen3-4b \
  --cache-root "${cache_root}" \
  --question-count 3 \
  --output json)"

jq -e '.[0] |
  .chunkCount == 1 and
  .representationCount == 5 and
  .cache.misses == 1 and
  .cache.writes == 1 and
  .cache.hits == 0 and
  ([.generated[] | select(.kind == "summary")] | length) == 1 and
  ([.generated[] | select(.kind == "question")] | length) == 3' <<<"${first}"

second="$("${binary}" playground rag summarize "${fixture}" \
  --max-runes 1000 \
  --overlap-spans 0 \
  --summary-profile ollama-summary-qwen3-4b \
  --cache-root "${cache_root}" \
  --question-count 3 \
  --output json)"

jq -e '.[0].cache | .hits == 1 and .misses == 0 and .writes == 0 and .invalid == 0' <<<"${second}"

printf '%s\n' "${first}"
printf '%s\n' "${second}"
