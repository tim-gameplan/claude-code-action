# Workflow Authoring Guide

This guide explains how the system works and how to write reliable YAML workflows for the enhanced workflow runner and GitHub Action modes.

Related docs:

- Architecture overview: `docs/architecture/WORKFLOW_SYSTEM.md`
- Development/intent: `CLAUDE.md`
- Quick Reference: `docs/guides/WORKFLOW_QUICK_REFERENCE.md`
- Migration patterns: `docs/guides/WORKFLOW_MIGRATION_GUIDE.md`

## What this system is

- Dual-mode automation:
  - GitHub Action mode: PR/issue automation with comment lifecycles, permissions, and review updates.
  - Standalone runner: Execute YAML workflows locally or in CI/CD, mixing `shell` and `claude` steps.
- Opinionated execution:
  - Universal pathing: deterministic output directories, “latest” links.
  - Production logging: levels, component filtering, file logs, progress.
  - Batch processing: sequential/parallel runs with explicit output bases.

Core code paths:

- Runner: `src/enhanced-workflow-runner.ts` (primary), `src/workflow-runner.ts` (legacy/simple)
- Pathing/Logging: `src/utils/universal-path-manager.ts`, `src/utils/logger.ts`
- Action integration: `src/entrypoints/`, `src/github/**`, `src/modes/**`, `src/mcp/**`

## YAML workflow schema

Minimal structure:

```yaml
name: "My Workflow"
description: "What it does"
version: "1.0"

config:
  timeout: 600          # default step timeout (seconds)
  retry_attempts: 1     # reserved for future step-level retries

steps:
  - name: "step_name"
    type: "shell" | "claude"
    description: "Optional"
    commands: ["..."]           # for shell steps
    prompt: |                    # for claude steps
      ...
    tools:
      allowed: ["Read", "Grep"]  # tool gating for claude steps
      disallowed: ["Write"]
    inputs:                      # wire previous step outputs
      - step: "prior_step"
        output: "named_output"
    outputs:                     # declare produced artifacts
      - name: "alias"
        format: "json|markdown|text"
        file: "relative/path.ext"
```

Optional (planned/no-op today): `triggers`, `notifications`, `cleanup`.

## Step types

Shell steps (`type: shell`):

- Provide `commands` as an array. Each command runs independently; add `|| true` to tolerate non-zero exits.
- Use `$WORKFLOW_OUTPUT_DIR` for any files you write. Do not compute your own timestamped paths.
- The runner injects a `find_script` helper into the shell for portable script discovery.

Claude steps (`type: claude`):

- Provide a `prompt` string. The runner expands it with any `inputs` by inlining upstream file contents.
- `tools.allowed`/`tools.disallowed` constrain tool access (passed to Claude as flags).
- Declared `outputs` are written via the Universal Path Manager under the workflow’s report tree; you only specify the relative `file` name.

## Universal Path Manager and environment

The runner standardizes paths and logging. Environment variables it provides:

- `WORKFLOW_OUTPUT_DIR`: Output directory for the current workflow run
- `WORKFLOW_NAME`: Normalized workflow name
- `WORKFLOW_TIMESTAMP`: ISO-like timestamp for this run
- `WORKFLOW_ROOT_DIR`: Repository root for workflow tooling
- `WORKFLOW_SCRIPTS_DIR`: Primary scripts directory (`scripts/`)
- `WORKFLOW_TARGET_DIR`: Target codebase under analysis
- `REPORTS_ROOT`: Base reports directory for the project
- `RUN_LOG_PATH`: Consolidated run log for this execution

Best practices:

- Always write outputs to `$WORKFLOW_OUTPUT_DIR` in shell steps.
- Do not create manual symlinks; the runner manages “latest” links.
- Avoid legacy `OUTPUT_DIR` and user-specific paths.

## Inputs/outputs wiring

- A step can reference prior outputs by `step` and `output` name.
- For claude steps, the runner reads the referenced files and appends them to the prompt as structured sections.
- For shell steps, you produce files yourself; declare them under `outputs` so downstream steps can reference them.

Example wiring:

```yaml
steps:
  - name: scan
    type: shell
    commands:
      - "mkdir -p $WORKFLOW_OUTPUT_DIR/raw && trivy fs --format json --output $WORKFLOW_OUTPUT_DIR/raw/trivy.json . || true"
    outputs:
      - name: trivy
        format: json
        file: raw/trivy.json

  - name: analyze
    type: claude
    prompt: |
      Analyze the Trivy results and produce a prioritized remediation plan.
    tools:
      allowed: ["Read", "Grep"]
    inputs:
      - step: scan
        output: trivy
    outputs:
      - name: report
        format: markdown
        file: remediation-report.md
```

## Tool gating for Claude

- Use `tools.allowed` to grant the minimal set of tools necessary (e.g., `Read`, `Grep`, `Glob`).
- Add `Write` sparingly for reporting; avoid dangerous tools unless your prompt explicitly needs them.

## Running workflows

Enhanced runner CLI (recommended):

```bash
# List available workflows
npx tsx src/enhanced-workflow-runner.ts --list

# Run a workflow on the current project
npx tsx src/enhanced-workflow-runner.ts -w workflows/trivy-quick-scan.yml -t .

# Custom output directory and logging
npx tsx src/enhanced-workflow-runner.ts -w workflows/multi-scanner-security-audit.yml -t . -o ./reports \
  --log-level=info --output-format=summary --show-progress=true

# Batch processing
npx tsx src/enhanced-workflow-runner.ts -b config/batch-comprehensive-analysis.json --parallel --quiet
```

Logging options include `--log-level`, `--log-components`, `--output-format`, `--shell-logs`, `--show-commands`, `--silent`, and `--log-file` (see `CLAUDE.md`).

## Batch configuration

Clean format (supported by the enhanced runner):

```json
{
  "name": "comprehensive-analysis",
  "target": {
    "name": "project",
    "source_dir": ".",
    "output_base": "./reports/comprehensive-analysis"
  },
  "execution": { "parallel": false, "timeout_default": 900 },
  "workflows": [
    {
      "name": "security",
      "workflow": "workflows/trivy-quick-scan.yml",
      "output_subdir": "security"
    },
    {
      "name": "multi",
      "workflow": "workflows/multi-scanner-security-audit.yml",
      "output_subdir": "multi"
    }
  ]
}
```

Run with:

```bash
npx tsx src/enhanced-workflow-runner.ts -b config/batch-comprehensive-analysis.json
```

## Authoring tips and patterns

- Prefer `$WORKFLOW_OUTPUT_DIR` for all outputs you create in shell steps.
- Make commands idempotent; tolerate missing tools (download or no-op) and use `|| true` when scans return non-zero exits.
- Keep prompts short, specific, and structured; the runner will append prior outputs.
- Declare every file you want to reuse in downstream steps under `outputs`.
- Use smaller steps that each produce a single, well-defined artifact; compose via `inputs`.
- For portability, avoid hardcoded absolute paths and manual symlinks.

## GitHub Action mode

Use within a GitHub workflow to automate PRs/issues:

```yaml
jobs:
  review:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: anthropic-ai/claude-code-action@main
        with:
          anthropic_api_key: ${{ secrets.ANTHROPIC_API_KEY }}
          prompt: "Review this PR for security issues"
```

Action mode integrates with:

- Comment lifecycle updates (`src/github/operations/comments/**`)
- Permission/actor validation (`src/github/validation/**`)
- Mode system for triggers (`src/modes/**`)

## Validation and troubleshooting

- Validate YAML formatting and structure locally; prefer the enhanced runner’s `--list` and direct execution to surface errors early.
- Keep `timeout` reasonable (e.g., 300–1200s) for CI.
- If shell steps time out, reduce scope, exclude directories, or raise `config.timeout` while ensuring commands remain bounded.
- Log aggressively during development with `--verbose` and component filters.

Advanced utilities (optional):

- Config validators and migration tools live under `src/utils/` to help standardize paths and outputs (see Migration Guide).

## Examples to study

- `workflows/trivy-quick-scan.yml`: minimal, fast scan + AI summary
- `workflows/multi-scanner-security-audit.yml`: full multi-tool pipeline with AI correlation and reports
- `config/*.json`: batch configurations for quick, comprehensive, or project-specific runs

---

With these patterns, you can reliably compose new workflows that combine shell tools and Claude analysis, run them locally or in CI, and produce organized reports with consistent paths and logs.
