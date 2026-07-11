# Multi-representation transcript RAG with summaries

This is the document workspace for ticket TRANSCRIPT-RAG-SUMMARIZATION.

## Structure

- **design/**: Design documents and architecture notes
- **reference/**: Reference documentation and API contracts
- **playbooks/**: Operational playbooks and procedures
- **scripts/**: Utility scripts and automation
- **sources/**: External sources and imported documents
- **various/**: Scratch or meeting notes, working notes
- **archive/**: Optional space for deprecated or reference-only artifacts

## Getting Started

Use docmgr commands to manage this workspace:

- Add documents: `docmgr doc add --ticket TRANSCRIPT-RAG-SUMMARIZATION --doc-type design-doc --title "My Design"`
- Import sources: `docmgr import file --ticket TRANSCRIPT-RAG-SUMMARIZATION --file /path/to/doc.md`
- Update metadata: `docmgr meta update --ticket TRANSCRIPT-RAG-SUMMARIZATION --field Status --value review`

## Runnable checkpoints

- `scripts/01-run-playground-smoke.sh` builds and checks the offline v2 representation pipeline.
- `scripts/06-run-live-summary-smoke.sh` rebuilds the host, generates a local Qwen3 structured summary and questions, and verifies a cache-hit rerun. It requires Ollama with `qwen3:4b`.
