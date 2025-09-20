# Configuration Example - Following Design Rules

This document demonstrates proper configuration patterns that follow our [System Design Rules](SYSTEM_DESIGN_RULES.md).

## 🎯 **Environment Setup (Recommended)**

### **Development Environment**

```bash
# Configure output location (outside project directory)
export CLAUDE_OUTPUT_DIR="$HOME/dev-security-analysis"

# Configure project naming
export PROJECT_NAME="my-api-service"

# Configure provider (choose one)
export CLAUDE_CODE_USE_VERTEX=1
export ANTHROPIC_VERTEX_PROJECT_ID="your-project-id"
export CLOUD_ML_REGION="us-east5"

# OR use Anthropic API directly
# export ANTHROPIC_API_KEY="your-api-key"

# Configure defaults
export CLAUDE_DEFAULT_FORMAT="markdown"
export CLAUDE_TIMEOUT="300"
```

### **Team Environment**

```bash
# Team shared configuration
export CLAUDE_OUTPUT_DIR="/shared/team-security-reports"
export PROJECT_NAME="${CI_PROJECT_NAME:-team-project}"
export CLAUDE_DEFAULT_FORMAT="json"  # For CI/CD integration
export CLAUDE_TIMEOUT="600"          # Longer for comprehensive scans

# Team notification settings
export SLACK_NOTIFICATIONS="true"
export SLACK_WEBHOOK_URL="https://hooks.slack.com/services/..."
export SLACK_CRITICAL_CHANNEL="#security-alerts"
```

### **CI/CD Environment**

```bash
# Production CI/CD configuration
export CLAUDE_OUTPUT_DIR="${WORKSPACE}/security-reports"
export PROJECT_NAME="${BUILD_TAG:-$(basename $(pwd))}"
export CLAUDE_CONFIG_FILE="./configs/ci-security-config.yml"
export CLAUDE_TIMEOUT="900"
export CLAUDE_RETRY="3"
```

## 📁 **Configuration Files**

### **Team Configuration** (`team-security-config.yml`)

```yaml
# Following Rule 2: Configuration Hierarchy
global:
  output_directory: "${TEAM_REPORTS_DIR:-/shared/security-reports}"
  project_name: "${CI_PROJECT_NAME:-team-project}"
  temp_directory: "${CLAUDE_TEMP_DIR:-/tmp/claude-team}"

defaults:
  format: "${TEAM_OUTPUT_FORMAT:-json}"
  timeout: "${TEAM_TIMEOUT:-600}"
  retry_attempts: "${TEAM_RETRY:-3}"

# Following Rule 4: Environment Neutrality
providers:
  vertex:
    enabled: "${CLAUDE_CODE_USE_VERTEX:-false}"
    project_id: "${ANTHROPIC_VERTEX_PROJECT_ID}"
    region: "${CLOUD_ML_REGION:-us-east5}"

# Following Rule 6: Extensibility
workflows:
  security_scan:
    description: "Team standard security analysis"
    timeout: 600
    output_files:
      - "${PROJECT_NAME}-security-analysis.json"
      - "${PROJECT_NAME}-executive-summary.md"
      - "${PROJECT_NAME}-remediation-plan.md"

# Following Rule 8: Error Handling
retry_policy:
  max_attempts: "${TEAM_RETRY:-3}"
  backoff_strategy: "exponential"

# Following Rule 1: No project-specific files
notifications:
  slack:
    enabled: "${SLACK_NOTIFICATIONS:-false}"
    webhook_url: "${TEAM_SLACK_WEBHOOK}"
    channels:
      critical: "${SLACK_CRITICAL_CHANNEL:-#security-alerts}"
```

### **Development Configuration** (`dev-config.yml`)

```yaml
# Optimized for local development
global:
  output_directory: "${CLAUDE_OUTPUT_DIR:-${HOME}/dev-analysis}"
  project_name: "dev-${USER}"

defaults:
  format: "markdown"
  timeout: 180 # Faster for development
  retry_attempts: 1

workflows:
  quick_security:
    description: "Fast security check for development"
    timeout: 180
    output_files:
      - "dev-security-check.md"
      - "dev-quick-fixes.md"
```

## 🚀 **Usage Examples**

### **✅ GOOD: Environment-Based Usage**

#### **Development Workflow**

```bash
# Set up development environment
export CLAUDE_OUTPUT_DIR="$HOME/project-analysis"
export PROJECT_NAME="my-awesome-api"

# Run security scan
./claude-quick scan

# Results go to: $HOME/project-analysis/my-awesome-api_20241216_143022/
```

#### **Team Workflow**

```bash
# Use team configuration
export CLAUDE_CONFIG_FILE="./team-security-config.yml"
export TEAM_REPORTS_DIR="/shared/security-reports"

# Run comprehensive scan
./claude-run security-scan

# Results go to: /shared/security-reports/team-project_20241216_143022/
```

#### **CI/CD Integration**

```bash
# GitHub Actions example
- name: Security Analysis
  run: |
    export CLAUDE_OUTPUT_DIR="${GITHUB_WORKSPACE}/security-reports"
    export PROJECT_NAME="${GITHUB_REPOSITORY##*/}"
    export ANTHROPIC_API_KEY="${{ secrets.ANTHROPIC_API_KEY }}"

    npx tsx src/workflow-runner.ts workflows/trivy-security-scan.yml .
```

### **❌ BAD: Hardcoded Usage (Violates Rules)**

```bash
# DON'T DO THIS - Hardcoded paths
./claude-run security-scan --output "./reports/my-specific-scan"

# DON'T DO THIS - Project-specific config
./claude-run security-scan --config "./my-project-only-config.yml"

# DON'T DO THIS - One-off workflow
npx tsx src/workflow-runner.ts workflows/my-specific-workflow.yml .
```

## 🔧 **Workflow Configuration Examples**

### **✅ GOOD: Configurable Workflow**

```yaml
# workflows/security-scan-template.yml
name: "Security Analysis"
description: "Configurable security scanning workflow"

# Following Rule 5: Template-based content
config:
  timeout: "${SCAN_TIMEOUT:-600}"
  output_format: "${OUTPUT_FORMAT:-markdown}"

steps:
  - name: "trivy_scan"
    type: "shell"
    commands:
      - "OUTPUT_DIR=${CLAUDE_OUTPUT_DIR:-${HOME}/security-analysis}/${PROJECT_NAME:-$(basename $(pwd))}_$(date +%Y%m%d_%H%M%S)"
      - "mkdir -p $OUTPUT_DIR"
      - "trivy fs --severity ${SCAN_SEVERITY:-CRITICAL,HIGH} --format json --output $OUTPUT_DIR/scan-results.json ."

    outputs:
      - name: "scan_results"
        format: "json"
        file: "${CLAUDE_OUTPUT_DIR:-${HOME}/security-analysis}/${PROJECT_NAME:-$(basename $(pwd))}_$(date +%Y%m%d_%H%M%S)/scan-results.json"

  - name: "ai_analysis"
    type: "claude"
    prompt: |
      Analyze the security scan results for ${PROJECT_NAME:-this project}:

      Focus on ${ANALYSIS_FOCUS:-critical vulnerabilities} and provide ${OUTPUT_STYLE:-detailed} recommendations.

      Generate output in ${OUTPUT_FORMAT:-markdown} format.

    outputs:
      - name: "analysis_report"
        format: "${OUTPUT_FORMAT:-markdown}"
        file: "${CLAUDE_OUTPUT_DIR:-${HOME}/security-analysis}/${PROJECT_NAME:-$(basename $(pwd))}_$(date +%Y%m%d_%H%M%S)/security-analysis.${OUTPUT_FORMAT:-md}"
```

### **❌ BAD: Hardcoded Workflow**

```yaml
# DON'T DO THIS
name: "My Specific Project Security Scan"
steps:
  - name: "hardcoded_scan"
    commands:
      - "mkdir -p ./reports/my-project"
      - "trivy fs . > ./reports/my-project/scan.txt"
```

## 📊 **Output Organization Examples**

### **✅ GOOD: Environment-Organized Output**

#### **Command:**

```bash
export CLAUDE_OUTPUT_DIR="/Users/yourname/security-analysis"
export PROJECT_NAME="my-api-service"
./claude-run security-scan
```

#### **Result Structure:**

```
/Users/yourname/security-analysis/
├── my-api-service_20241216_143022/    # Timestamped project directory
│   ├── security-analysis.md
│   ├── vulnerability-summary.json
│   ├── remediation-plan.md
│   └── scan-metadata.json
├── my-api-service_20241215_140000/    # Previous scan
└── history/
    └── completed-scans.log
```

### **❌ BAD: Project-Polluting Output**

```
# DON'T DO THIS - Files inside project
my-project/
├── src/
├── reports/                   # ❌ Violates Rule 1
│   ├── security-scan.md      # ❌ One-off report
│   └── my-project-results/   # ❌ Project-specific
└── trivy-output.json         # ❌ Temporary artifact
```

## 🎛️ **Advanced Configuration Patterns**

### **Multi-Environment Setup**

```bash
# Load environment-specific configuration
case "${ENVIRONMENT:-development}" in
  "production")
    export CLAUDE_CONFIG_FILE="./configs/production-security.yml"
    export CLAUDE_OUTPUT_DIR="/var/log/security-analysis"
    export CLAUDE_TIMEOUT="900"
    ;;
  "staging")
    export CLAUDE_CONFIG_FILE="./configs/staging-security.yml"
    export CLAUDE_OUTPUT_DIR="/staging/reports"
    export CLAUDE_TIMEOUT="600"
    ;;
  *)
    export CLAUDE_CONFIG_FILE="./configs/development-security.yml"
    export CLAUDE_OUTPUT_DIR="${HOME}/dev-analysis"
    export CLAUDE_TIMEOUT="180"
    ;;
esac
```

### **Custom Scanner Integration**

```yaml
# configs/custom-scanner-config.yml
scanners:
  trivy:
    enabled: true
    command: "trivy fs --format json"

  snyk:
    enabled: "${SNYK_ENABLED:-false}"
    command: "snyk test --json"
    api_key: "${SNYK_API_KEY}"

  custom:
    enabled: "${CUSTOM_SCANNER_ENABLED:-false}"
    command: "${CUSTOM_SCANNER_COMMAND}"
    config_file: "${CUSTOM_SCANNER_CONFIG}"
```

## 📋 **Best Practices Checklist**

### **✅ Configuration Compliance**

- [ ] Uses environment variables for all paths
- [ ] No hardcoded project names or directories
- [ ] Templates support parameter substitution
- [ ] Output goes outside project directory
- [ ] Configuration files are reusable across projects

### **✅ Environment Readiness**

- [ ] Works across development, staging, production
- [ ] No platform-specific assumptions
- [ ] Graceful degradation when tools missing
- [ ] Configurable timeouts and retry logic

### **✅ Output Organization**

- [ ] Timestamped output directories
- [ ] Consistent file naming patterns
- [ ] Metadata included with all reports
- [ ] History tracking enabled

### **✅ Team Adoption**

- [ ] Shared configuration templates
- [ ] Environment variable documentation
- [ ] CI/CD integration examples
- [ ] Notification system configured

This configuration approach ensures the system remains **configurable, reusable, and environment-agnostic** while following all established design rules.
