#!/usr/bin/env bash

set -euo pipefail

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
playground_dir="${script_dir}/playground"
spec="${playground_dir}/xgoja-vectors.yaml"
binary="${playground_dir}/dist/transcript-rag-representations-vectors"
sample="${playground_dir}/fixtures/sample.minitrace.json"
xgoja_checkout="/home/manuel/code/wesen/go-go-golems/go-go-goja"
index_path="${playground_dir}/work/vector-smoke.bleve"
native_index_path="${playground_dir}/work/vector-native-smoke.bleve"

mkdir -p "${playground_dir}/work"
rm -rf "${index_path}"
rm -rf "${native_index_path}"
trap 'rm -rf "${index_path}" "${native_index_path}"' EXIT

mkdir -p "${playground_dir}/dist"

xgoja doctor -f "${spec}"
xgoja build \
  -f "${spec}" \
  --output "${binary}" \
  --xgoja-replace "${xgoja_checkout}"

"${binary}" playground vector vector-search "${sample}" "semantic retrieval" \
  --max-runes 120 \
  --overlap-spans 1 \
  --limit 3 \
  --channels raw.lexical,raw.vector,summary.vector,question.vector \
  --collapse unit \
  --overfetch 20 \
  --index-path "${index_path}" \
  --output json

"${binary}" playground vector-tests representation-index-tests --output json

"${binary}" playground vector vector-search "${sample}" "semantic retrieval" \
  --max-runes 120 \
  --overlap-spans 1 \
  --limit 3 \
  --channels raw.lexical,summary.lexical,question.lexical \
  --collapse chunk \
  --overfetch 20 \
  --index-path "${native_index_path}" \
  --output json
