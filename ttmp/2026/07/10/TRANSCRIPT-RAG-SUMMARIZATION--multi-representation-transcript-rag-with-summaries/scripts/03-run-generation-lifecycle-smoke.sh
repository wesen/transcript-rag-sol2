#!/usr/bin/env bash

set -euo pipefail

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
playground_dir="${script_dir}/playground"
spec="${playground_dir}/xgoja-vectors.yaml"
binary="${playground_dir}/dist/transcript-rag-representations-vectors"
sample="${playground_dir}/fixtures/sample.minitrace.json"
store="${playground_dir}/work/generation-smoke"
xgoja_checkout="/home/manuel/code/wesen/go-go-golems/go-go-goja"

mkdir -p "${playground_dir}/dist" "${playground_dir}/work"
rm -rf "${store}"
trap 'rm -rf "${store}"' EXIT

xgoja doctor -f "${spec}"
xgoja build \
  -f "${spec}" \
  --output "${binary}" \
  --xgoja-replace "${xgoja_checkout}"

"${binary}" playground generations build "${sample}" "${store}" \
  --chunk-size 120 \
  --chunk-overlap 18 \
  --embed-profile deterministic-hash-smoke-only \
  --output json

"${binary}" playground generations search "${store}" "semantic retrieval" \
  --limit 3 \
  --mode unit-rrf \
  --overfetch 20 \
  --output json

"${binary}" playground generations build "${sample}" "${store}" \
  --chunk-size 120 \
  --chunk-overlap 18 \
  --embed-profile deterministic-hash-smoke-only \
  --output json

"${binary}" playground generations verify-reuse "${store}" --output json

"${binary}" playground generations build "${sample}" "${store}" \
  --chunk-size 90 \
  --chunk-overlap 12 \
  --embed-profile deterministic-hash-smoke-only \
  --output json

"${binary}" playground generations status "${store}" --output json
"${binary}" playground generations verify-lifecycle "${store}" --output json
