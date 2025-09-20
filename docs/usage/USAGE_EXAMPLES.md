# Claude Workflow System - Usage Examples

This document demonstrates proper usage patterns following the system design rules.

## 🎯 **Environment-Based Configuration**

### **Setting Up Your Environment**

```bash
# Configure output location (outside project directory)
export CLAUDE_OUTPUT_DIR="/Users/yourname/security-reports"

# Configure provider
export CLAUDE_CODE_USE_VERTEX=1
export ANTHROPIC_VERTEX_PROJECT_ID="your-project-id"
export CLOUD_ML_REGION="us-east5"

# Configure defaults
export CLAUDE_DEFAULT_FORMAT="markdown"
export CLAUDE_TIMEOUT="300"
```

### **Local Configuration**

```bash
# Copy template to your configuration
cp claude-config.template.yml ~/.claude/config.yml

# Or create project-specific config (temporary, not committed)
cp claude-config.template.yml ./claude-config.local.yml
export CLAUDE_CONFIG_FILE="./claude-config.local.yml"
```

## 🚀 **Running Workflows**

### **Using Environment Variables**

```bash
# Output to specific directory
CLAUDE_OUTPUT_DIR="/tmp/analysis-$(date +%Y%m%d)" ./claude-quick scan

# Use specific configuration
CLAUDE_CONFIG_FILE="./my-config.yml" ./claude-run security-scan

# Custom project name
PROJECT_NAME="my-api-service" ./claude-run security-scan
```

### **Using Command Line Options**

```bash
# Custom output location
./claude-quick scan --output "/Users/yourname/security-reports"

# Multiple format outputs
./claude-run security-scan --format "markdown,json,html"

# Specific configuration file
./claude-run security-scan --config "./team-security-config.yml"
```

## 📁 **Output Organization Examples**

### **Default Behavior** (Following Rules)

```bash
# Command:
./claude-quick scan

# Output Structure:
./analysis-results/
├── my-project_20241216_143022/
│   ├── security-summary.md
│   ├── vulnerability-data.json
│   └── scan-metadata.json
└── last-run.log
```

### **Custom Output Location**

```bash
# Command:
export CLAUDE_OUTPUT_DIR="/Users/yourname/project-reports"
./claude-run security-scan

# Output Structure:
/Users/yourname/project-reports/
├── my-project_20241216_143022/
│   ├── security-analysis.md
│   ├── vulnerability-summary.json
│   ├── remediation-plan.md
│   └── scan-metadata.json
└── history/
    ├── 20241215_140000/
    └── 20241214_120000/
```

## ⚙️ **Configuration Patterns**

### **Team Configuration**

```yaml
# team-security-config.yml
global:
  output_directory: "${TEAM_REPORTS_DIR:-./team-security-reports}"
  project_name: "${CI_PROJECT_NAME:-unknown-project}"

defaults:
  format: "json" # For CI/CD integration
  timeout: 600 # Longer timeout for CI

workflows:
  security_scan:
    output_files:
      - "security-analysis.json"
      - "compliance-report.json"
      - "executive-summary.md"

notifications:
  slack:
    enabled: true
    webhook_url: "${TEAM_SLACK_WEBHOOK}"
```

### **Development Configuration**

```yaml
# dev-config.yml
global:
  output_directory: "${HOME}/dev-analysis"
  project_name: "dev-${USER}"

defaults:
  format: "markdown"
  timeout: 180 # Faster for development

workflows:
  quick_security:
    output_files:
      - "dev-security-check.md"
```

## 🔄 **CI/CD Integration Examples**

### **GitHub Actions**

```yaml
name: Security Analysis
on: [push, pull_request]

jobs:
  security:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Security Scan
        run: |
          export CLAUDE_OUTPUT_DIR="${GITHUB_WORKSPACE}/security-reports"
          export PROJECT_NAME="${GITHUB_REPOSITORY##*/}"
          export ANTHROPIC_API_KEY="${{ secrets.ANTHROPIC_API_KEY }}"

          npx tsx src/workflow-runner.ts workflows/security-scan.yml .

      - name: Upload Results
        uses: actions/upload-artifact@v4
        with:
          name: security-analysis
          path: security-reports/
```

### **GitLab CI**

```yaml
security_analysis:
  script:
    - export CLAUDE_OUTPUT_DIR="${CI_PROJECT_DIR}/security-reports"
    - export PROJECT_NAME="${CI_PROJECT_NAME}"
    - export ANTHROPIC_API_KEY="${ANTHROPIC_API_KEY}"

    - npx tsx src/workflow-runner.ts workflows/security-scan.yml .

  artifacts:
    paths:
      - security-reports/
    expire_in: 30 days
```

## 🐳 **Container Usage**

### **Docker**

```dockerfile
FROM node:18-alpine

# Install dependencies
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production

# Copy application
COPY . .

# Set up environment
ENV CLAUDE_OUTPUT_DIR=/output
ENV CLAUDE_TEMP_DIR=/tmp/claude

# Create output directory
RUN mkdir -p /output /tmp/claude

ENTRYPOINT ["npx", "tsx", "src/workflow-runner.ts"]
CMD ["workflows/security-scan.yml", "/workspace"]
```

### **Running Container**

```bash
# Mount workspace and output directory
docker run -v $(pwd):/workspace -v ~/reports:/output \
  -e ANTHROPIC_API_KEY=$ANTHROPIC_API_KEY \
  -e PROJECT_NAME="my-project" \
  claude-workflow-system workflows/security-scan.yml /workspace
```

## 🎛️ **Advanced Configuration**

### **Multi-Environment Setup**

```bash
# Production environment
export CLAUDE_CONFIG_FILE="./configs/production.yml"
export CLAUDE_OUTPUT_DIR="/var/log/security-analysis"
export CLAUDE_TIMEOUT="900"

# Development environment
export CLAUDE_CONFIG_FILE="./configs/development.yml"
export CLAUDE_OUTPUT_DIR="${HOME}/dev-analysis"
export CLAUDE_TIMEOUT="180"

# Staging environment
export CLAUDE_CONFIG_FILE="./configs/staging.yml"
export CLAUDE_OUTPUT_DIR="/staging/reports"
export CLAUDE_TIMEOUT="600"
```

### **Custom Scanner Integration**

```yaml
# custom-scanner-config.yml
scanners:
  trivy:
    enabled: true
    command: "trivy fs --format json"

  snyk:
    enabled: "${SNYK_ENABLED:-false}"
    command: "snyk test --json"
    api_key: "${SNYK_API_KEY}"

  custom:
    enabled: true
    command: "${CUSTOM_SCANNER_COMMAND}"
    config_file: "${CUSTOM_SCANNER_CONFIG}"
```

## 📋 **Best Practices**

### **✅ DO: Environment-Based Configuration**

```bash
# Good: Uses environment variables
export CLAUDE_OUTPUT_DIR="/team/security-reports"
./claude-run security-scan

# Good: Configurable project naming
export PROJECT_NAME="${CI_PROJECT_NAME:-$(basename $(pwd))}"
```

### **❌ DON'T: Hardcoded Paths**

```bash
# Bad: Hardcoded output location
./claude-run security-scan --output "./reports/my-specific-scan"

# Bad: Project-specific configuration
./claude-run security-scan --config "./claude-config-for-this-project-only.yml"
```

### **✅ DO: Reusable Workflows**

```yaml
# Good: Parameterized workflow
name: "Security Analysis"
parameters:
  target_severity: "${SCAN_SEVERITY:-CRITICAL,HIGH}"
  output_format: "${OUTPUT_FORMAT:-markdown}"

steps:
  - name: "scan"
    command: "trivy fs --severity ${target_severity} --format json ."
```

### **❌ DON'T: One-off Workflows**

```yaml
# Bad: Hardcoded, specific workflow
name: "My Project Security Scan"
steps:
  - name: "specific_scan"
    command: "trivy fs . > my-project-scan-results.txt"
```

## 🎯 **Template Usage**

### **Creating New Workflows**

```bash
# Copy template workflow
cp workflows/templates/security-template.yml workflows/my-security-scan.yml

# Customize with environment variables
sed -i 's/${TEMPLATE_NAME}/my-security-scan/g' workflows/my-security-scan.yml
```

### **Creating Team Configurations**

```bash
# Copy base configuration template
cp claude-config.template.yml team-config.yml

# Customize for team needs
export TEAM_OUTPUT_DIR="/shared/security-reports"
export TEAM_SLACK_WEBHOOK="https://hooks.slack.com/..."
export TEAM_DEFAULT_FORMAT="json"

# Team can now use consistent configuration
CLAUDE_CONFIG_FILE="./team-config.yml" ./claude-run security-scan
```

This approach ensures the system remains configurable, reusable, and environment-agnostic while following all the established design rules.
