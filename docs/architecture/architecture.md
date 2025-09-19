## Claude Code Action — Workflow System Overview

Purpose: Provide a concise technical overview of the hybrid workflow system and guidance on extensibility and reliability.

System Intent:
- Enable AI-driven automation as a GitHub Action and as a standalone, YAML-driven workflow engine.
- Provide repeatable, portable executions across environments with robust logging and output organization.

Key Components:
- Enhanced Runner: `src/enhanced-workflow-runner.ts` — parses YAML, validates config, executes `shell` and `claude` steps, manages paths and logs, supports batch runs and parallelization.
- Simple Runner: `src/workflow-runner.ts` — legacy/basic mode; kept for compatibility.
- Pathing: `UniversalPathManager` — establishes `WORKFLOW_OUTPUT_DIR`, `RUN_LOG_PATH`, search paths, and stable report locations.
- Logging: `WorkflowLogger` — levels, component filtering, formats, file logs, shell output modes.

Workflow Schema (concise):
- Workflow: `name`, `description`, `version`, `config{ timeout, retry_attempts, vertex_ai }`, `steps[]`, optional `triggers`, `notifications`, `cleanup`.
- Step: `name`, `type: shell|claude`, optional `description`, `commands[]` for shell, `prompt` for Claude, `tools{allowed, disallowed}`, `inputs[]` (from prior step outputs), `outputs[] {name, format, file}`.

Execution Semantics:
1) Config validated via `WorkflowConfigValidator`; critical issues abort, warnings proceed.
2) Paths set by `UniversalPathManager`; outputs organized and a consolidated run log written.
3) Steps execute sequentially; batch mode can run multiple workflows sequentially or in parallel.
4) Claude steps can compose prompts from upstream outputs; results saved with stable paths and a `latest` symlink.
5) Shell steps receive a `find_script` helper and run with controlled env and timeouts.

Current Status vs Intent:
- The engine is repeatable and generic for mixed AI + shell flows.
- YAML schema is clear and extensible; validation is present, though documentation of rules should be expanded.
- Triggers/notifications/cleanup are placeholders; not yet executed.

Recommendations (next increments):
- Document validator rules and add a YAML reference page.
- Implement step-level retries and optional JSON run summary.
- Clarify status of `triggers/notifications/cleanup` (implement minimal behavior or log explicit no-ops).

Conclusion:
The workflow engine is mature enough for repeatable, portable workflows across security scans, code quality, and documentation generation. It is generic and can support new flows by composing `shell` and `claude` steps with strong logging and path hygiene.


