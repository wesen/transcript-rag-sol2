#!/usr/bin/env bash

set -euo pipefail

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
playground_dir="${script_dir}/playground"
spec="${playground_dir}/xgoja-vectors.yaml"
binary="${playground_dir}/dist/transcript-rag-representations-vectors"
sample="${playground_dir}/fixtures/sample.minitrace.json"
dataset="${playground_dir}/fixtures/evaluation.json"
store="${playground_dir}/work/evaluation-generation"
report="${playground_dir}/work/evaluation-report.json"
xgoja_checkout="/home/manuel/code/wesen/go-go-golems/go-go-goja"

mkdir -p "${playground_dir}/dist" "${playground_dir}/work"
rm -rf "${store}" "${report}"
trap 'rm -rf "${store}" "${report}"' EXIT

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

"${binary}" playground evaluation-tests metric-tests --output json

"${binary}" playground rag-eval run "${dataset}" "${store}" \
  --modes lexical,semantic,native-rrf,unit-rrf \
  --limit 3 \
  --report-file "${report}" \
  --output json

"${binary}" playground rag-eval verify-report "${report}" --output json
