# Batch Configuration Files

This directory contains clean, standardized batch configuration files that work with the Enhanced Workflow Runner's Universal Path Manager and logging system.

## Available Configurations

### 🚀 Production Ready Configurations

- **`batch-all-niprgpt-CLEAN.json`** - Complete analysis suite for niprgpt project

  - Target: `/Users/tim/gameplan.ai/nprgpt/open-webui`
  - Output: `/Users/tim/_demonstration/nprgpt/consolidated-reports-02`
  - Workflows: Security, release readiness, code quality, technical debt
  - Execution: Parallel processing enabled

- **`batch-security-quick.json`** - Fast security scans for CI/CD

  - Target: Current directory (.)
  - Output: `./reports/security-quick`
  - Workflows: Quick Trivy scan, release readiness
  - Execution: Parallel processing, 300s timeout

- **`batch-comprehensive-analysis.json`** - Complete development intelligence

  - Target: Current directory (.)
  - Output: `./reports/comprehensive-analysis`
  - Workflows: Security, multi-scanner, code quality, technical debt, documentation
  - Execution: Sequential processing for thorough analysis

- **`batch-markitdown-complete.json`** - Complete analysis for markitdown project
  - Target: `/Users/tim/_demonstration/markitdown`
  - Output: `/Users/tim/_demonstration/workflow-reports/markitdown-analysis`
  - Workflows: Security, code quality, technical debt analysis
  - Execution: Parallel processing enabled

## Configuration Format

All configurations use the **clean format** with Universal Path Manager support:

```json
{
  "name": "Configuration Name",
  "description": "Brief description of what this batch does",
  "target": {
    "name": "target-identifier",
    "source_dir": "/path/to/analyze",
    "output_base": "/path/to/output/reports"
  },
  "execution": {
    "parallel": true,
    "timeout_default": 600
  },
  "workflows": [
    {
      "name": "workflow-identifier",
      "workflow": "workflows/workflow-file.yml",
      "output_subdir": "subdirectory-name",
      "timeout": 600,
      "custom_params": {
        "PARAM_NAME": "value"
      }
    }
  ]
}
```

## Usage Examples

### Quick Security Scan

```bash
npx tsx src/enhanced-workflow-runner.ts -b config/batch-security-quick.json --quiet
```

### Comprehensive Analysis (Silent Mode)

```bash
npx tsx src/enhanced-workflow-runner.ts -b config/batch-comprehensive-analysis.json --silent --log-file=./analysis.log
```

### Parallel Processing with Debug Output

```bash
npx tsx src/enhanced-workflow-runner.ts -b config/batch-markitdown-complete.json --parallel --verbose
```

### Custom Target Directory

```bash
# Edit the source_dir in the config file or create a custom config
npx tsx src/enhanced-workflow-runner.ts -b config/batch-security-quick.json --target /path/to/your/project
```

## Legacy Configurations

Legacy batch configurations (using the old `projects`/`defaults` format) have been moved to `config/legacy/` for reference. These configurations are deprecated and may not work correctly with the new logging and path management systems.

## Creating Custom Configurations

1. Copy one of the existing configurations as a template
2. Update the `target.source_dir` to point to your project
3. Update the `target.output_base` to your desired output location
4. Select the workflows you want to run
5. Adjust timeouts based on your project size
6. Choose parallel vs sequential execution based on your needs

## Workflow Selection Guidelines

- **Quick feedback**: Use `trivy-quick-scan.yml` and `release-readiness-intelligence.yml`
- **Security focus**: Include `trivy-security-scan.yml` and `multi-scanner-security-audit.yml`
- **Code quality**: Add `code-quality.yml` and `technical-debt-intelligence.yml`
- **Documentation**: Include `documentation.yml` for comprehensive docs generation
- **Complete analysis**: Use all workflows for thorough project assessment

## Path Management

The Enhanced Workflow Runner automatically:

- Creates output directories if they don't exist
- Sets environment variables (`WORKFLOW_OUTPUT_DIR`, `REPORTS_ROOT`)
- Generates timestamped subdirectories for each run
- Creates symlinks for latest results
- Handles both absolute and relative paths correctly
