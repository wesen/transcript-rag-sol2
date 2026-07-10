#!/usr/bin/env bash

set -euo pipefail

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
playground_dir="${script_dir}/playground"
spec="${playground_dir}/xgoja.yaml"
binary="${playground_dir}/dist/transcript-rag-representations"
sample="${playground_dir}/fixtures/sample.minitrace.json"
xgoja_checkout="/home/manuel/code/wesen/go-go-golems/go-go-goja"

mkdir -p "${playground_dir}/dist"

xgoja doctor -f "${spec}"
xgoja build \
  -f "${spec}" \
  --output "${binary}" \
  --xgoja-replace "${xgoja_checkout}"

"${binary}" playground rag inspect "${sample}" \
  --max-runes 120 \
  --overlap-spans 1 \
  --output json

"${binary}" playground rag search "${sample}" "tool failure" \
  --max-runes 120 \
  --overlap-spans 1 \
  --limit 3 \
  --output json

"${binary}" playground rag embedding-model \
  --profile-registries "${playground_dir}/profiles.yaml" \
  --profile local-embedding-shape \
  --output json

"${binary}" playground rag-tests contract-tests --output json
