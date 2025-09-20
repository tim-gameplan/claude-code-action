# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Development Tools

- Runtime: Bun 1.2.11
- TypeScript with strict configuration

## Project Organization

- **config/**: Configuration files for workflows, batch processing, and AI tools
- **scripts/**: Executable scripts and automation tools
- **reports/**: Generated reports and analysis outputs (gitignored)
- **workflows/**: YAML workflow definitions for enhanced workflow runner
- **src/**: Core source code and implementation
- **docs/**: Documentation and research materials

## Common Development Tasks

### Available npm/bun scripts from package.json:

```bash
# Test
bun test

# Formatting
bun run format          # Format code with prettier
bun run format:check    # Check code formatting

# Type checking
bun run typecheck       # Run TypeScript type checker

# Install git hooks
bun run install-hooks   # Install pre-commit/pre-push hooks
```

### Local Testing

```bash
# Test main action locally using act
./test-local.sh         # Requires ANTHROPIC_API_KEY environment variable

# Test base action locally (from base-action/ directory)
cd base-action && ./test-local.sh

# Test specific test files
bun test test/specific-test.test.ts

# Enhanced Workflow Runner
npx tsx src/enhanced-workflow-runner.ts --help                    # Show help and logging options
npx tsx src/enhanced-workflow-runner.ts --list                    # List workflows

# Basic workflow execution
npx tsx src/enhanced-workflow-runner.ts workflows/trivy-quick-scan.yml

# Quick security scan for CI/CD (clean, fast output) - both formats supported
npx tsx src/enhanced-workflow-runner.ts -b config/batch-security-quick.json --quiet
npx tsx src/enhanced-workflow-runner.ts --batch=config/batch-security-quick.json --quiet

# Comprehensive analysis with parallel processing
npx tsx src/enhanced-workflow-runner.ts -b config/batch-comprehensive-analysis.json --parallel --verbose
npx tsx src/enhanced-workflow-runner.ts --batch=config/batch-comprehensive-analysis.json --parallel --verbose

# Silent batch processing with file logging only
npx tsx src/enhanced-workflow-runner.ts -b config/batch-markitdown-complete.json --silent --log-file=./batch-run.log
npx tsx src/enhanced-workflow-runner.ts --batch=config/batch-markitdown-complete.json --silent --log-file=./batch-run.log

# Custom logging configuration for debugging - both formats supported
npx tsx src/enhanced-workflow-runner.ts --log-level=debug --log-components=workflow,claude --output-format=detailed
npx tsx src/enhanced-workflow-runner.ts --log-level debug --log-components workflow,claude --output-format detailed
```

## Architecture Overview

This is a GitHub Action that enables Claude to interact with GitHub PRs and issues. The action operates in two main phases:

### Phase 1: Preparation (`src/entrypoints/prepare.ts`)

1. **Authentication Setup**: Establishes GitHub token via OIDC or GitHub App
2. **Permission Validation**: Verifies actor has write permissions
3. **Trigger Detection**: Uses mode-specific logic to determine if Claude should respond
4. **Context Creation**: Prepares GitHub context and initial tracking comment

### Phase 2: Execution (`base-action/`)

The `base-action/` directory contains the core Claude Code execution logic, which serves a dual purpose:

- **Standalone Action**: Published separately as `@anthropic-ai/claude-code-base-action` for direct use
- **Inner Logic**: Used internally by this GitHub Action after preparation phase completes

Execution steps:

1. **MCP Server Setup**: Installs and configures GitHub MCP server for tool access
2. **Prompt Generation**: Creates context-rich prompts from GitHub data
3. **Claude Integration**: Executes via multiple providers (Anthropic API, AWS Bedrock, Google Vertex AI)
4. **Result Processing**: Updates comments and creates branches/PRs as needed

### Key Architectural Components

#### Mode System (`src/modes/`)

- **Tag Mode** (`tag/`): Responds to `@claude` mentions and issue assignments
- **Agent Mode** (`agent/`): Direct execution when explicit prompt is provided
- Extensible registry pattern in `modes/registry.ts`

#### GitHub Integration (`src/github/`)

- **Context Parsing** (`context.ts`): Unified GitHub event handling
- **Data Fetching** (`data/fetcher.ts`): Retrieves PR/issue data via GraphQL/REST
- **Data Formatting** (`data/formatter.ts`): Converts GitHub data to Claude-readable format
- **Branch Operations** (`operations/branch.ts`): Handles branch creation and cleanup
- **Comment Management** (`operations/comments/`): Creates and updates tracking comments

#### MCP Server Integration (`src/mcp/`)

- **GitHub Actions Server** (`github-actions-server.ts`): Workflow and CI access
- **GitHub Comment Server** (`github-comment-server.ts`): Comment operations
- **GitHub File Operations** (`github-file-ops-server.ts`): File system access
- Auto-installation and configuration in `install-mcp-server.ts`

#### Authentication & Security (`src/github/`)

- **Token Management** (`token.ts`): OIDC token exchange and GitHub App authentication
- **Permission Validation** (`validation/permissions.ts`): Write access verification
- **Actor Validation** (`validation/actor.ts`): Human vs bot detection

### Project Structure

```
src/
├── entrypoints/           # Action entry points
│   ├── prepare.ts         # Main preparation logic
│   ├── update-comment-link.ts  # Post-execution comment updates
│   └── format-turns.ts    # Claude conversation formatting
├── github/               # GitHub integration layer
│   ├── api/              # REST/GraphQL clients
│   ├── data/             # Data fetching and formatting
│   ├── operations/       # Branch, comment, git operations
│   ├── validation/       # Permission and trigger validation
│   └── utils/            # Image downloading, sanitization
├── modes/                # Execution modes
│   ├── tag/              # @claude mention mode
│   ├── agent/            # Automation mode
│   └── registry.ts       # Mode selection logic
├── mcp/                  # MCP server implementations
├── prepare/              # Preparation orchestration
└── utils/                # Shared utilities
```

## Important Implementation Notes

### Authentication Flow

- Uses GitHub OIDC token exchange for secure authentication
- Supports custom GitHub Apps via `APP_ID` and `APP_PRIVATE_KEY`
- Falls back to official Claude GitHub App if no custom app provided

### MCP Server Architecture

- Each MCP server has specific GitHub API access patterns
- Servers are auto-installed in `~/.claude/mcp/github-{type}-server/`
- Configuration merged with user-provided MCP config via `mcp_config` input

### Mode System Design

- Modes implement `Mode` interface with `shouldTrigger()` and `prepare()` methods
- Registry validates mode compatibility with GitHub event types
- Agent mode triggers when explicit prompt is provided

### Comment Threading

- Single tracking comment updated throughout execution
- Progress indicated via dynamic checkboxes
- Links to job runs and created branches/PRs
- Sticky comment option for consolidated PR comments

## Code Conventions

- Use Bun-specific TypeScript configuration with `moduleResolution: "bundler"`
- Strict TypeScript with `noUnusedLocals` and `noUnusedParameters` enabled
- Prefer explicit error handling with detailed error messages
- Use discriminated unions for GitHub context types
- Implement retry logic for GitHub API operations via `utils/retry.ts`

## Testing Strategy

### Local Development Testing

- Uses `act` tool to simulate GitHub Actions workflows locally
- Requires `ANTHROPIC_API_KEY` environment variable for testing
- Both main action and base-action have separate test scripts
- Install act via `brew install act` on macOS

### Test File Structure

- Unit tests for individual components in `test/` directories
- Integration tests that validate end-to-end workflows
- MCP server testing in `base-action/test/mcp-test/`

## Enhanced Workflow Runner Logging

The Enhanced Workflow Runner includes a comprehensive logging system designed for production use:

### Logging Levels

- **ERROR**: Critical failures and errors only
- **WARN**: Warnings and deprecation notices
- **INFO**: General workflow progress (default)
- **DEBUG**: Detailed execution information
- **TRACE**: Verbose debugging including shell output

### Quick Start Examples

```bash
# Quiet mode for batch operations (90% less output) - both formats supported
npx tsx src/enhanced-workflow-runner.ts -b batch-config.json --parallel --quiet
npx tsx src/enhanced-workflow-runner.ts --batch=batch-config.json --parallel --quiet

# Debug mode for troubleshooting - both formats supported
npx tsx src/enhanced-workflow-runner.ts workflows/security-scan.yml --verbose
npx tsx src/enhanced-workflow-runner.ts --workflow=workflows/security-scan.yml --verbose

# Silent mode with file logging only - both formats supported
npx tsx src/enhanced-workflow-runner.ts -b batch-config.json --silent --log-file=./batch-run.log
npx tsx src/enhanced-workflow-runner.ts --batch=batch-config.json --silent --log-file=./batch-run.log

# Component-specific logging - both formats supported
npx tsx src/enhanced-workflow-runner.ts --log-components=workflow,claude --exclude-logs=shell-output
npx tsx src/enhanced-workflow-runner.ts --log-components workflow,claude --exclude-logs shell-output
```

### Logging Options

**Log Levels:**

- `--log-level=<level>`: Set specific level (error, warn, info, debug, trace)
- `--quiet` / `-q`: Show errors only (equivalent to --log-level=error)
- `--verbose` / `-v`: Show debug info (equivalent to --log-level=debug)
- `--silent`: No terminal output, logs to file only

**Component Filtering:**

- `--log-components=<list>`: Only show logs from specified components
- `--exclude-logs=<list>`: Hide logs from specified components
- Components: `workflow`, `path-manager`, `claude`, `shell-output`, `batch`, `validation`, `system`

**Output Formatting:**

- `--output-format=<format>`: `minimal`, `summary`, `detailed`, `json`
- `--shell-logs=<mode>`: Shell command logging: `all`, `errors-only`, `none`
- `--show-commands=<bool>`: Show executed commands
- `--show-progress=<bool>`: Show progress indicators

**File Logging:**

- `--log-file=auto`: Auto-generated timestamped log file (default)
- `--log-file=<path>`: Custom log file path
- `--no-file-logs`: Disable file logging

### Use Cases

**Batch Operations:** Use `--quiet` to reduce terminal noise by 90% while maintaining complete audit trails in log files.

**Debugging:** Use `--verbose` with `--log-components=workflow,claude` to focus on specific components.

**CI/CD Integration:** Use `--silent --log-file=ci-run.log --output-format=json` for automation.

**Development:** Use `--shell-logs=all --show-commands=true` to see all command execution.

## YAML File Management System

The Enhanced Workflow Runner now includes a comprehensive YAML-driven file management system that eliminates chronic file management issues and provides declarative control over file organization.

### Key Features

- **Declarative Configuration**: File management defined directly in workflow YAML
- **Category-Based Organization**: Structured file organization with retention policies
- **Automatic Path Resolution**: No more manual path configuration
- **Environment Variable Injection**: Seamless integration with shell commands
- **Validation & Error Handling**: Robust file validation and error reporting
- **Legacy Compatibility**: Works alongside existing workflow formats

### Enhanced Workflow Format

```yaml
name: "Enhanced Security Scan"
description: "Security scan with declarative file management"
version: "2.0"

# File management configuration
fileManagement:
  strategy: "structured"
  basePath: "${OUTPUT_DIR}"
  categories:
    security_scans:
      path: "scans/"
      retention: "7d"
      formats: ["json", "xml", "sarif"]
    reports:
      path: "reports/"
      retention: "30d"
      formats: ["html", "md", "txt"]

steps:
  - name: "vulnerability_scan"
    type: "shell"
    description: "Run security vulnerability scan"
    fileOutputs:
      - name: "vulnerabilities.json"
        category: "security_scans"
        description: "Vulnerability scan results"
        required: true
        format: "json"
        validation:
          minSize: 50
          formatCheck: true
    commands:
      - 'trivy fs --format json --output "${WF_OUTPUT_VULNERABILITIES_JSON}" .'

  - name: "generate_report"
    type: "shell"
    description: "Generate security report"
    fileInputs:
      - step: "vulnerability_scan"
        file: "vulnerabilities.json"
        variable: "VULNS_FILE"
        required: true
    fileOutputs:
      - name: "security-report.html"
        category: "reports"
        description: "Security analysis report"
        required: true
        format: "html"
    commands:
      - 'generate-report "${VULNS_FILE}" > "${WF_OUTPUT_SECURITY_REPORT_HTML}"'
```

### Usage Examples

```bash
# Run enhanced workflow with YAML file management
npx tsx src/cli-v2.ts run workflows/examples/trivy-quick-scan-enhanced.yml

# Validate enhanced workflow format
npx tsx src/cli-v2.ts validate workflows/examples/trivy-quick-scan-enhanced.yml

# Show enhanced workflow information
npx tsx src/cli-v2.ts info workflows/examples/trivy-quick-scan-enhanced.yml

# Dry run to see file organization without execution
npx tsx src/cli-v2.ts run workflows/security-scan.yml --dry-run

# Validate workflow structure only
npx tsx src/cli-v2.ts run workflows/security-scan.yml --validate-only
```

### File Management Strategies

- **structured**: Organized by category/workflow/timestamp (recommended)
- **flat**: All files in base directory
- **timestamped**: Organized by timestamp only
- **hybrid**: Custom path templates with fallbacks

### Environment Variables

The system automatically generates environment variables for shell steps:

- `WF_OUTPUT_<FILENAME>`: Full path to output file (underscores, uppercase)
- `WF_CATEGORY_<CATEGORY>`: Directory path for category
- Input variables: Custom names specified in fileInputs

### Testing

```bash
# Run comprehensive validation test suite
npx tsx test-comprehensive-validation.ts

# Test specific file management features
bun test src/file-management/
```

## Advanced Workflow Development

This project includes comprehensive research and planning for next-generation AI-powered development intelligence:

- **📊 Research Documentation**: See `docs/research/` for comprehensive workflow analysis
- **🏗️ Implementation Plans**: See `docs/implementation/` for detailed development guides
- **📈 Progress Tracking**: See `docs/tracking/` for project management tools
- **🎯 Task Organization**: Follow naming conventions in `docs/research/TASK_ORGANIZATION_SYSTEM.md`

When working on advanced workflows:

1. Reference the task taxonomy for proper task naming
2. Follow implementation plans for detailed guidance
3. Use progress tracking tools for project management
4. Create ADRs in `docs/decisions/` for significant technical decisions

> **[Complete Documentation Hub →](./docs/README.md)**
