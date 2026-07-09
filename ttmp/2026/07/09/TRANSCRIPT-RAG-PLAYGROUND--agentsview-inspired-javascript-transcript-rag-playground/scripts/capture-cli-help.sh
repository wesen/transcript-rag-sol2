#!/usr/bin/env bash

set -euo pipefail

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
artifact_dir="${script_dir}/artifacts/cli-help"

mkdir -p "${artifact_dir}"

capture() {
  local command_name="$1"
  shift

  printf 'Capturing %s help...\n' "${command_name}"
  "$@" help --all >"${artifact_dir}/${command_name}.txt" 2>&1
}

capture_topic() {
  local command_name="$1"
  local topic="$2"
  shift 2

  printf 'Capturing %s topic %s...\n' "${command_name}" "${topic}"
  "$@" help "${topic}" >"${artifact_dir}/${command_name}--${topic}.txt" 2>&1
}

capture xgoja xgoja
capture goja-repl goja-repl
capture pinocchio pinocchio
capture go-minitrace go-minitrace

capture_topic xgoja user-guide xgoja
capture_topic xgoja xgoja-v2-reference xgoja
capture_topic xgoja provider-runtime-config-and-host-services xgoja
capture_topic xgoja overview xgoja

capture_topic goja-repl designing-dsls-with-go-go-goja goja-repl
capture_topic goja-repl creating-modules goja-repl
capture_topic goja-repl async-patterns goja-repl
capture_topic goja-repl protobuf-builders-user-guide goja-repl
capture_topic goja-repl typescript-declaration-generator goja-repl
capture_topic goja-repl nodejs-primitives goja-repl
capture_topic goja-repl db-module goja-repl
capture_topic goja-repl fs-module goja-repl

capture_topic pinocchio geppetto-js-api-reference pinocchio
capture_topic pinocchio geppetto-js-api-user-guide pinocchio
capture_topic pinocchio geppetto-js-api-getting-started pinocchio
capture_topic pinocchio geppetto-embeddings-package pinocchio
capture_topic pinocchio geppetto-tutorial-embeddings-workflows pinocchio
capture_topic pinocchio geppetto-turns pinocchio
capture_topic pinocchio geppetto-middlewares pinocchio
capture_topic pinocchio js-runner-scripts pinocchio

capture_topic go-minitrace js-api-reference go-minitrace
capture_topic go-minitrace minitrace-schema go-minitrace
capture_topic go-minitrace query-recipes go-minitrace
capture_topic go-minitrace analysis-guide go-minitrace

wc -l "${artifact_dir}"/*.txt
