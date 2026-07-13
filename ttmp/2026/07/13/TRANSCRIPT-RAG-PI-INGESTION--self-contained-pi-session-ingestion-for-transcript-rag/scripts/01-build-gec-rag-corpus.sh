#!/usr/bin/env bash

set -euo pipefail

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ticket_dir="$(cd "${script_dir}/.." && pwd)"
source_dir="${1:-${HOME}/.pi/agent/sessions/--home-manuel-code-gec-2026-03-16--gec-rag--}"
corpus_root="${2:-${ticket_dir}/work/corpus/gec-rag}"
archive_root="${corpus_root}/archive"

if [[ ! -d "${source_dir}" ]]; then
  echo "Pi source directory does not exist: ${source_dir}" >&2
  exit 1
fi

mapfile -t sources < <(find "${source_dir}" -maxdepth 1 -type f -name '*.jsonl' -print | sort)
if [[ "${#sources[@]}" -eq 0 ]]; then
  echo "No Pi JSONL sessions found in ${source_dir}" >&2
  exit 1
fi

case "${archive_root}" in
  "${ticket_dir}"/work/corpus/*) ;;
  *) echo "Refusing to remove archive outside ticket work/corpus: ${archive_root}" >&2; exit 1 ;;
esac

rm -rf "${archive_root}"
mkdir -p "${archive_root}"
go-minitrace convert pi --source-dir "${source_dir}" --output-dir "${archive_root}"

mapfile -t archives < <(find "${archive_root}" -type f -name '*.minitrace.json' -print | sort)
if [[ "${#archives[@]}" -eq 0 ]]; then
  echo "go-minitrace produced no .minitrace.json archives" >&2
  exit 1
fi

sources_json="$(for source in "${sources[@]}"; do
  jq -n --arg path "${source}" --arg sha256 "$(sha256sum "${source}" | awk '{print $1}')" --argjson bytes "$(wc -c < "${source}")" '{path: $path, sha256: $sha256, bytes: $bytes}'
done | jq -s '.')"
archives_json="$(printf '%s\n' "${archives[@]}" | jq -R . | jq -s .)"
jq -n \
  --arg schema "transcript-rag-pi-corpus-manifest/v1" \
  --arg sourceDirectory "${source_dir}" \
  --arg archiveRoot "${archive_root}" \
  --arg createdAt "$(date -u +%Y-%m-%dT%H:%M:%SZ)" \
  --arg converter "go-minitrace convert pi" \
  --argjson sources "${sources_json}" \
  --argjson archives "${archives_json}" \
  '{schema: $schema, sourceDirectory: $sourceDirectory, selection: {glob: "*.jsonl", sort: "lexicographic"}, converter: $converter, createdAt: $createdAt, sources: $sources, archiveRoot: $archiveRoot, archives: $archives}' \
  > "${corpus_root}/source-manifest.json"

echo "Built corpus from ${#sources[@]} Pi sessions into ${archive_root} (${#archives[@]} minitrace archives)."
