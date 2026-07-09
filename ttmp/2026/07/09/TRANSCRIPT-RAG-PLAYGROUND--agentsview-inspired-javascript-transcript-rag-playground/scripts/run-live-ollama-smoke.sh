#!/usr/bin/env bash

set -euo pipefail

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
playground_dir="${script_dir}/playground"
spec="${playground_dir}/xgoja-vectors.yaml"
binary="${playground_dir}/dist/transcript-rag-playground-vectors"
sample="${playground_dir}/fixtures/sample.minitrace.json"
dataset="${playground_dir}/fixtures/evaluation.json"
store="${playground_dir}/work/live-ollama-generation"
report="${playground_dir}/work/live-ollama-evaluation.json"
xgoja_checkout="/home/manuel/code/wesen/go-go-golems/go-go-goja"

mkdir -p "${playground_dir}/dist" "${playground_dir}/work"
rm -rf "${store}" "${report}"
trap 'rm -rf "${store}" "${report}"' EXIT

command -v ollama >/dev/null
ollama list | grep -q '^nomic-embed-text:'

xgoja doctor -f "${spec}"
xgoja build \
  -f "${spec}" \
  --output "${binary}" \
  --xgoja-replace "${xgoja_checkout}"

"${binary}" playground generations build "${sample}" "${store}" \
  --chunk-size 120 \
  --chunk-overlap 18 \
  --output json

status_json="$("${binary}" playground generations status "${store}" --output json)"
jq -e '.[0].generations[] | select(.status == "active") | .plan.embedder |
  .provider == "geppetto" and
  .profile == "ollama-nomic-embedding" and
  .name == "nomic-embed-text" and
  .dimensions == 768' <<<"${status_json}"

"${binary}" playground generations search "${store}" \
  "conversation-aware transcript chunks and citations" \
  --mode semantic \
  --limit 3 \
  --overfetch 20 \
  --output json

"${binary}" playground generations search "${store}" \
  "combine lexical and semantic ranks" \
  --mode unit-rrf \
  --limit 3 \
  --overfetch 20 \
  --output json

"${binary}" playground rag-eval run "${dataset}" "${store}" \
  --modes lexical,semantic,native-rrf,unit-rrf \
  --limit 3 \
  --report-file "${report}" \
  --output json

jq -e '.generation.embedder |
  .provider == "geppetto" and
  .profile == "ollama-nomic-embedding" and
  .name == "nomic-embed-text" and
  .dimensions == 768' "${report}"

"${binary}" playground rag-eval verify-report "${report}" --output json
