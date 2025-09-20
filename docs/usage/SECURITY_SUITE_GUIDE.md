# Claude Security Suite Guide

Complete security automation combining comprehensive analysis with intelligent auto-remediation.

## Overview

The Claude Security Suite provides enterprise-grade security automation through a two-phase approach:

1. **Multi-Scanner Analysis**: Comprehensive vulnerability detection using 5+ security tools
2. **Intelligent Auto-Fix**: AI-powered remediation with safety mechanisms and verification

## Quick Start

```bash
# Install and run complete security suite
git clone https://github.com/anthropic-ai/claude-code-action
cd claude-code-action

# Full security suite (recommended)
./claude-security-suite /path/to/your/project

# Analysis only
./claude-scan /path/to/your/project

# Auto-fix only (requires previous scan)
./claude-fix /path/to/your/project
```

## Command Reference

### Primary Commands

#### `./claude-security-suite [PROJECT_PATH] [OPTIONS]`

Complete security automation with analysis and auto-fix.

**Options:**

- `--scan-only` - Run multi-scanner analysis only
- `--fix-only` - Run auto-fix only (requires previous scan)
- `--mode MODE` - Auto-fix mode: `safe`, `aggressive`, `audit-only`
- `--no-backup` - Skip backup creation before fixes
- `--dry-run` - Preview fixes without applying changes
- `--help` - Show detailed help

**Examples:**

```bash
# Full suite with default safe mode
./claude-security-suite .

# Preview what would be fixed
./claude-security-suite . --dry-run

# More aggressive fixing (minor version updates)
./claude-security-suite . --mode aggressive

# Analysis only, no fixes
./claude-security-suite . --scan-only
```

#### `./claude-scan [PROJECT_PATH]`

Comprehensive multi-scanner analysis without making any changes.

```bash
./claude-scan /path/to/project
```

#### `./claude-fix [PROJECT_PATH]`

Intelligent auto-remediation based on previous scan results.

```bash
./claude-fix /path/to/project
```

## Auto-Fix Modes

### Safe Mode (Default)

- Patch-level dependency updates only (1.2.3 → 1.2.4)
- Dockerfile security improvements
- .gitignore additions
- Environment variable extraction
- Configuration security fixes

### Aggressive Mode

- Minor version updates (1.2.x → 1.3.x)
- Configuration changes affecting behavior
- Lock file regeneration
- More comprehensive fixes

### Audit-Only Mode

- Analyzes fixable issues without applying changes
- Generates detailed fix plans and commands
- Perfect for compliance reporting
- Use `--dry-run` flag

## Environment Configuration

```bash
# Output configuration
export CLAUDE_OUTPUT_DIR="$HOME/security-reports"
export PROJECT_NAME="my-project"

# Auto-fix configuration
export AUTOFIX_MODE="safe"              # safe, aggressive, audit-only
export AUTOFIX_ENABLED="true"
export AUTOFIX_BACKUP="true"
export AUTOFIX_MAX_CHANGES="10"

# Provider configuration (if using Vertex AI)
export CLAUDE_CODE_USE_VERTEX=1
export ANTHROPIC_VERTEX_PROJECT_ID="your-project"
export CLOUD_ML_REGION="us-east5"
```

## Output Structure

All workflows create organized, timestamped outputs:

```
~/security-analysis/
├── project-name_2024-12-16T14-30-22/    # Single run
│   ├── raw_scans/                        # Individual tool outputs
│   │   ├── trivy-vulnerabilities.json
│   │   ├── gitleaks-secrets.json
│   │   ├── semgrep-findings.json
│   │   ├── bandit-python-issues.json
│   │   └── safety-dependencies.json
│   ├── analysis/                         # AI correlation results
│   │   ├── cross-tool-correlation.md
│   │   └── environment-detection.json
│   ├── reports/                          # Human-readable reports
│   │   ├── multi-scanner-executive-dashboard.md
│   │   ├── technical-findings-report.md
│   │   └── security-fix-report.md
│   ├── backups/                          # Pre-fix backups
│   │   ├── package.json
│   │   ├── requirements.txt
│   │   └── git-stash-info.txt
│   └── metadata/                         # Execution logs
│       ├── workflow-execution.log
│       └── autofix-plan.md
└── project-name_2024-12-16T15-45-10/    # Another run (no conflicts)
```

## Security Analysis Tools

The suite automatically detects your project environment and runs appropriate tools:

### Universal Tools (Always Run)

- **Trivy**: Vulnerabilities, secrets, misconfigurations
- **GitLeaks**: Secret detection and git history analysis
- **Semgrep**: SAST analysis with security rules

### Language-Specific Tools (Auto-Detected)

- **Python**: Bandit (SAST) + Safety (dependency vulnerabilities)
- **Go**: Gosec (security analysis)
- **Ruby**: Brakeman (Rails security)
- **JavaScript/TypeScript**: npm audit (dependency vulnerabilities)
- **Java**: Future support for SpotBugs/PMD

### Infrastructure Tools (File-Based Detection)

- **Docker**: Dockerfile analysis via Trivy
- **Kubernetes**: Manifest security analysis
- **Terraform**: Configuration security (future)

## Auto-Fix Capabilities

### Dependency Vulnerabilities

- **Patch Updates**: Safe version bumps (1.2.3 → 1.2.4)
- **Lock File Updates**: Regenerate package-lock.json, yarn.lock
- **Multi-Package Updates**: Bulk updates for efficiency
- **Breaking Change Detection**: Avoid risky major version updates

### Configuration Security

- **Dockerfile Hardening**: Base image updates, USER directives, security contexts
- **Container Security**: Resource limits, capability restrictions
- **CI/CD Security**: Workflow permission hardening
- **Infrastructure-as-Code**: Kubernetes security contexts, resource policies

### Secret Management

- **Environment Variable Extraction**: Replace hardcoded values
- **Gitignore Updates**: Prevent future secret commits
- **Template Creation**: .env.example files for development
- **Rotation Recommendations**: For compromised secrets

### Code Security Fixes

- **Input Validation**: Add missing parameter validation
- **SQL Injection Prevention**: Parameterized query implementation
- **XSS Prevention**: Output encoding and CSP headers
- **Path Traversal Protection**: Input sanitization

## Safety Mechanisms

### Backup System

- **Automatic Backups**: All modified files backed up before changes
- **Git Integration**: Automatic stash creation with descriptive messages
- **Rollback Instructions**: Detailed recovery procedures in reports
- **Backup Retention**: Configurable cleanup policies

### Validation & Verification

- **Pre-Fix Validation**: Verify current state before applying changes
- **Post-Fix Verification**: Re-scan to confirm fixes were effective
- **Functionality Testing**: Basic smoke tests after dependency updates
- **Lock File Validation**: Ensure package managers can resolve dependencies

### Conservative Approach

- **Risk Assessment**: Each fix evaluated for safety and impact
- **Incremental Application**: Apply fixes one at a time with validation
- **Failure Handling**: Stop on first error to prevent cascading issues
- **User Confirmation**: Prompt for risky changes in aggressive mode

## Business Value & Reporting

### Executive Dashboard

- **Security Score**: Overall security posture (0-10 scale)
- **Risk Metrics**: Vulnerability distribution and trend analysis
- **ROI Analysis**: Cost savings from automated remediation
- **Compliance Mapping**: Coverage against security frameworks (OWASP, CIS, etc.)

### Technical Reports

- **Correlation Analysis**: Cross-tool finding deduplication
- **False Positive Filtering**: AI-powered noise reduction
- **Fix Instructions**: Step-by-step remediation guidance
- **Test Recommendations**: Verification procedures for manual fixes

### Metrics & KPIs

- **Time to Fix**: Automated vs manual remediation speed
- **Coverage Metrics**: Percentage of vulnerabilities addressed
- **Security Debt**: Estimated effort for remaining issues
- **Tool Effectiveness**: Individual scanner performance analysis

## Integration Patterns

### CI/CD Integration

```yaml
# .github/workflows/security.yml
name: Security Analysis
on: [push, pull_request]
jobs:
  security:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Run Security Suite
        run: |
          git clone https://github.com/anthropic-ai/claude-code-action
          cd claude-code-action
          ./claude-security-suite ../project --mode audit-only
```

### Pre-commit Hooks

```bash
# Install pre-commit hook
echo './claude-scan .' > .git/hooks/pre-commit
chmod +x .git/hooks/pre-commit
```

### Scheduled Analysis

```bash
# Weekly security scan
0 0 * * 0 cd /path/to/project && /path/to/claude-security-suite . --scan-only
```

## Troubleshooting

### Common Issues

**Tool Installation Failures**

```bash
# Manual tool installation
curl -sfL https://raw.githubusercontent.com/aquasecurity/trivy/main/contrib/install.sh | sh
go install github.com/zricethezav/gitleaks/v8@latest
```

**Permission Errors**

```bash
# Fix script permissions
chmod +x claude-security-suite claude-scan claude-fix
```

**Output Directory Issues**

```bash
# Create output directory manually
mkdir -p ~/security-analysis
export CLAUDE_OUTPUT_DIR="$HOME/security-analysis"
```

### Debug Mode

```bash
# Enable verbose logging
export DEBUG=true
./claude-security-suite . --scan-only
```

### Performance Optimization

```bash
# Skip slow tools for quick scans
export SKIP_SLOW_SCANS=true
./claude-scan .

# Parallel execution
export MAX_PARALLEL_SCANS=4
./claude-security-suite .
```

## Best Practices

### Regular Scanning

- **Daily**: Quick dependency scans on active projects
- **Weekly**: Full multi-scanner analysis
- **Monthly**: Comprehensive audit with aggressive auto-fix
- **Release**: Security verification before deployment

### Team Integration

- **Developer Onboarding**: Include security suite in setup documentation
- **Code Review**: Require security scans for high-risk changes
- **Security Champions**: Train team members on tool usage and interpretation
- **Metrics Tracking**: Monitor security improvement over time

### Continuous Improvement

- **Tool Updates**: Keep security tools current
- **Rule Customization**: Tune scanners for your technology stack
- **False Positive Management**: Maintain suppression lists
- **Process Refinement**: Regular retrospectives on security automation effectiveness

## Advanced Usage

### Custom Workflow Integration

```bash
# Use individual workflows for specialized needs
npx tsx src/workflow-runner.ts workflows/multi-scanner-security-audit.yml .
npx tsx src/workflow-runner.ts workflows/trivy-security-scan-autofix.yml .
```

### Configuration Customization

```yaml
# custom-security-config.yml
autofix:
  enabled: true
  mode: "aggressive"
  max_changes: 20
  excluded_packages:
    - "legacy-package"
  custom_rules:
    - "require-user-directive"
```

### API Integration

```bash
# Generate machine-readable output
./claude-security-suite . --format json --output security-results.json
```

This comprehensive guide provides everything needed to effectively use the Claude Security Suite for automated security analysis and remediation.
