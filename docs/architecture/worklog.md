## 2025-09-19 — Repository Review: Workflow Engine and Intent Alignment

Context: Per request, reviewed the standalone workflow system, YAML schema, logging, and execution semantics to assess whether the implementation meets stated intentions in `CLAUDE.md` and `docs/architecture/WORKFLOW_SYSTEM.md`.

Scope Reviewed:

- `src/enhanced-workflow-runner.ts` (primary runner)
- `src/workflow-runner.ts` (legacy/simple runner)
- `docs/architecture/WORKFLOW_SYSTEM.md` (design doc)
- Example workflows in `workflows/` directory

Key Findings:

- Enhanced Runner is source-of-truth: YAML is parsed via `js-yaml`; steps support `type: shell | claude`, `inputs`, `outputs`, tool gating, timeouts, and batch execution.
- Path strategy is consistent: `UniversalPathManager` sets `WORKFLOW_OUTPUT_DIR`, `WORKFLOW_NAME`, `RUN_LOG_PATH`, and script discovery vars, addressing portability and the earlier `OUTPUT_DIR` pitfalls.
- Logging is production-grade: pluggable `WorkflowLogger` with levels, component filtering, output formats, and file logs. CLI offers `--quiet`, `--verbose`, `--silent`, and granular shell log control.
- Batch modes: Supports both legacy and clean batch configs with optional parallel execution. Explicit output directories are supported in batch items.
- Claude steps: Prompts can be composed from prior step outputs; output files are saved to report paths with a stable "latest" symlink.
- Shell steps: Commands execute with injected `find_script` helper searching `WORKFLOW_SCRIPTS_DIR`, configured search paths, and system PATH.

Gaps / Risks:

- Validation surface: `WorkflowConfigValidator` is referenced and used but its rule coverage isn’t documented in `docs/`; add a reference of rules, severities, and examples.
- Triggers/notifications/cleanup fields: Present in schema but not yet executed (placeholders). Document status or implement minimal handlers or explicit no-op warnings.
- Cross-step output typing: `format` is declared but not validated against content; consider adding semantic validation (json/markdown) and failure modes.
- Retry policy: `retry_attempts` exists in config but not used per-step; consider per-step retry with backoff and idempotency guidance.
- Error taxonomy: Errors are logged, but standardized exit codes and machine-readable JSON summary output would help CI/CD integrations.

Recommendations:

1. Publish YAML reference (both simple and enhanced features) and link it from `CLAUDE.md` and `WORKFLOW_SYSTEM.md`.
2. Document `WorkflowConfigValidator` rules; add tests for common misconfigurations.
3. Implement or explicitly defer `triggers`, `notifications`, `cleanup` with clear logs.
4. Add `retries` at step-level with exponential backoff.
5. Add `--summary-json <path>` to emit machine-readable run summary (steps, durations, outputs, failures).

Follow-ups planned:

- Update `docs/architecture/architecture.md` with a concise overview and these recommendations.

## 2025-09-19 — Comparative Analysis: Project vs CrewAI

Context: Compare capabilities of this hybrid workflow system to CrewAI open-source platform and examples.

References:

- CrewAI Open Source overview: https://www.crewai.com/open-source
- CrewAI Examples repository: https://github.com/crewAIInc/crewAI-examples/tree/main

Findings:

- Scope: This repo is a GitHub-native automation system and a standalone YAML runner combining `shell` and `claude` steps with strict pathing/logging and batch execution. CrewAI centers on multi-agent orchestration with agent roles/goals and Python-first flows.
- Strengths (this repo): Universal path management, reproducible outputs, multi-scanner security workflow with AI correlation, GitHub PR/issue lifecycle integration, and portable execution across local/CI.
- Strengths (CrewAI): Agent graphs, role specialization, Python ecosystem, rich example gallery, and integrations for broader automation patterns.

Assessment:

- Overlap exists (LLM analysis of tool outputs), but this repo offers turnkey, CI-friendly security intelligence and GitHub review ops that would require nontrivial glue in CrewAI. Multi-agent planning from CrewAI could augment but does not obsolete this system.

Actions taken:

- Added “Positioning vs CrewAI” section to `docs/architecture/architecture.md` capturing differentiators, overlaps, and scope boundaries.

## 2025-09-19 — Added Workflow Authoring Guide

Context: Provide an end-to-end authoring guide aligned with the enhanced runner’s actual behavior and existing docs.

Files updated:

- Created `docs/guides/WORKFLOW_AUTHORING_GUIDE.md` with schema, step types, env vars, wiring, CLI, batch config, and authoring patterns.

Notes:

- Reflects Universal Path Manager variables (`WORKFLOW_OUTPUT_DIR`, etc.).
- Emphasizes not creating manual symlinks and avoiding user-specific paths.
