## Claude Code Action — Workflow System Overview

Purpose: Provide a concise technical overview of the hybrid workflow system and guidance on extensibility and reliability.

System Intent:

- Enable AI-driven automation as a GitHub Action and as a standalone, YAML-driven workflow engine.
- Provide repeatable, portable executions across environments with robust logging and output organization.

Key Components:

- Enhanced Runner: `src/enhanced-workflow-runner.ts` — parses YAML, validates config, executes `shell` and `claude` steps, manages paths and logs, supports batch runs and parallelization.
- Enhanced Runner v2: `src/enhanced-workflow-runner-v2.ts` — next-generation runner with integrated YAML file management system.
- YAML File Management: `src/file-management/` — declarative file organization with category-based routing, automatic path resolution, environment variable injection, and validation.
  - `YAMLFileManager` — main orchestrator for file operations
  - `PathResolver` — template-based path generation with variable substitution
  - `CategoryManager` — file categorization and policy management
  - `ValidationEngine` — file format validation and constraint checking
- Simple Runner: `src/workflow-runner.ts` — legacy/basic mode; kept for compatibility.
- Pathing: `UniversalPathManager` — establishes `WORKFLOW_OUTPUT_DIR`, `RUN_LOG_PATH`, search paths, and stable report locations.
- Logging: `WorkflowLogger` — levels, component filtering, formats, file logs, shell output modes.

Workflow Schema (concise):

- Workflow: `name`, `description`, `version`, optional `fileManagement{ strategy, basePath, categories }`, `config{ timeout, retry_attempts, vertex_ai }`, `steps[]`, optional `triggers`, `notifications`, `cleanup`.
- File Management: `strategy: structured|flat|timestamped|hybrid`, `categories{ [name]: { path, retention, formats, validation } }`, automatic environment variable generation.
- Step: `name`, `type: shell|claude`, optional `description`, `commands[]` for shell, `prompt` for Claude, `tools{allowed, disallowed}`, `fileInputs[]` (dependencies from prior steps), `fileOutputs[] {name, category, format, validation}`, legacy `inputs[]`, `outputs[]`.

Execution Semantics:

1. Config validated via `WorkflowConfigValidator`; critical issues abort, warnings proceed.
2. File management initialized with category definitions and path templates; environment variables generated for file operations.
3. Paths set by `UniversalPathManager` or `YAMLFileManager` (v2); outputs organized and a consolidated run log written.
4. Steps execute sequentially; batch mode can run multiple workflows sequentially or in parallel.
5. File dependencies validated before step execution; input files resolved from previous step outputs.
6. Claude steps can compose prompts from upstream outputs; results saved with stable paths and a `latest` symlink.
7. Shell steps receive file path environment variables (`WF_OUTPUT_*`, `WF_CATEGORY_*`) and run with controlled env and timeouts.
8. File outputs validated post-execution for format, size, and custom constraints.

Current Status vs Intent:

- The engine is repeatable and generic for mixed AI + shell flows.
- YAML schema is clear and extensible; validation is present with comprehensive file management support.
- Enhanced Runner v2 implements full YAML-driven file management with 100% test coverage.
- File management system provides declarative organization, automatic path resolution, and environment variable injection.
- Triggers/notifications/cleanup are placeholders; not yet executed.

Recommendations (next increments):

- Document validator rules and add a YAML reference page.
- Implement step-level retries and optional JSON run summary.
- Clarify status of `triggers/notifications/cleanup` (implement minimal behavior or log explicit no-ops).

Conclusion:
The workflow engine is mature enough for repeatable, portable workflows across security scans, code quality, and documentation generation. It is generic and can support new flows by composing `shell` and `claude` steps with strong logging and path hygiene.

## Positioning vs CrewAI

Scope Comparison:

- This project provides a hybrid execution model (GitHub Action + standalone runner) that executes YAML workflows mixing `shell` and `claude` steps with strict output pathing, logging, and batch processing. It is opinionated for repo-centric workflows and CI/CD.
- CrewAI focuses on multi-agent orchestration, agent roles/goals, and flows primarily in Python, with configuration-driven agent/task graphs and broad tool integrations.

Key Differentiators (this repo):

- Hybrid portability: identical workflows run locally and in CI with stable `WORKFLOW_OUTPUT_DIR` and consolidated run logs.
- Security-first workflows: a curated multi-scanner suite (Trivy, GitLeaks, Semgrep, Bandit, Gosec, etc.) with AI correlation and executive/technical reports out-of-the-box.
- GitHub-native ops: `src/github/**` implements comment lifecycles, permissions validation, and review updates purpose-built for PR/issue automation.
- Path/Logging discipline: `UniversalPathManager` and `WorkflowLogger` enforce reproducible paths, symlinks to latest, progress indicators, and machine-friendly logs.
- Batch processing: run multiple workflows or projects sequentially/parallel with explicit per-run output directories.

Overlap:

- Both systems define tasks that call tools and use LLMs to analyze outputs. CrewAI flows could be configured to run scanners and perform correlation.

Gaps vs CrewAI (intentionally out-of-scope here):

- Multi-agent reasoning, role specialization, and graph-based state machines.
- Python-first ecosystem with notebooks and extensive example gallery.

Net Assessment:

- Replicating this project in CrewAI would require substantial glue for GitHub review operations, universal pathing, standardized reports, and the security suite. Conversely, adding multi-agent planning from CrewAI would extend, not replace, the current strengths.
