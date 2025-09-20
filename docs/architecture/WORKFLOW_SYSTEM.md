# Claude Code Action - Hybrid Workflow System

This repository now supports **both GitHub Action integration AND standalone workflow execution**, making it a versatile tool for AI-powered automation across different environments.

## 🎯 **Two Modes of Operation**

### 1. **GitHub Action Mode** (Original)

Use within GitHub workflows for PR/issue automation

```yaml
- uses: anthropic-ai/claude-code-action@main
  with:
    anthropic_api_key: ${{ secrets.ANTHROPIC_API_KEY }}
    prompt: "Review this PR for security issues"
```

### 2. **Standalone Workflow Mode** (New)

Execute YAML-defined workflows locally or in any environment

```bash
npx tsx src/workflow-runner.ts workflows/security-scan.yml .
```

---

## 🚀 **Standalone Workflow System**

### **Quick Start - Three Interface Levels**

#### **Level 1: Ultra Simple**

```bash
./claude-quick scan                    # Security scan
./claude-quick quality                 # Code quality analysis
./claude-quick docs                    # Generate documentation
```

#### **Level 2: Configurable**

```bash
./claude-run security-scan --output ./reports --format pdf
./claude-run code-quality --config my-config.yml
```

#### **Level 3: Custom Functions**

```bash
./run-function security                # Predefined security analysis
./run-function api-security            # API-focused security
./run-function full-security-audit     # Complete audit
```

### **YAML Workflow Definition**

Create workflows like `workflows/my-analysis.yml`:

```yaml
name: "Custom Analysis Workflow"
description: "AI-powered code analysis with multiple steps"

steps:
  - name: "scan_vulnerabilities"
    type: "shell"
    commands:
      - "trivy fs --format json --output reports/scan.json ."
    outputs:
      - name: "scan_results"
        format: "json"
        file: "reports/scan.json"

  - name: "analyze_results"
    type: "claude"
    prompt: |
      Analyze the security scan results and create an executive summary:
      1. Critical vulnerabilities requiring immediate attention
      2. Risk assessment and business impact
      3. Prioritized remediation plan
    tools:
      allowed: ["Read", "Grep"]
    inputs:
      - step: "scan_vulnerabilities"
        output: "scan_results"
    outputs:
      - name: "executive_summary"
        format: "markdown"
        file: "reports/executive-summary.md"
```

### **Configuration Files**

#### **`claude-config.yml` - Global Configuration**

```yaml
global:
  output_directory: "./analysis-results"
  vertex_ai:
    project_id: "${ANTHROPIC_VERTEX_PROJECT_ID}"
    region: "${CLOUD_ML_REGION}"

functions:
  security-scan:
    description: "Comprehensive security analysis"
    workflow: "trivy-security-scan.yml"
```

#### **`functions.yml` - Custom Functions**

```yaml
quick_functions:
  my-security:
    name: "Custom Security Check"
    description: "Security scan for our specific requirements"
    prompt: |
      Analyze this codebase for our company's security standards:
      1. Check for our security patterns
      2. Validate compliance requirements
      3. Identify risks specific to our domain
    tools: ["Read", "Grep", "Glob"]
    output_file: "custom-security-report.md"
```

---

## 📁 **Output Organization**

### **Automatic Organization**

```
./analysis-results/
├── security_20241216_143022/
│   ├── vulnerability-analysis.md
│   ├── remediation-plan.md
│   └── executive-dashboard.md
├── quality_20241216_143155/
│   └── code-quality-report.md
└── last-run.log
```

### **Custom Output Control**

```bash
# Custom directory
./claude-quick scan --output ./my-reports

# Multiple formats
./claude-run security-scan --format pdf,html,json

# Timestamped organization
./run-function security  # Auto: ./analysis-20241216_143022/
```

---

## 🛠 **Advanced Usage**

### **Environment Integration**

#### **Local Development**

```bash
# Daily security check
./claude-quick scan --summary

# Pre-commit quality check
./claude-quick quality --open
```

#### **CI/CD Integration**

```bash
# CI pipeline
npx tsx src/workflow-runner.ts workflows/ci-security.yml .

# Automated reporting
./claude-run security-scan --quiet --format json
```

#### **Multi-Environment Support**

- **Anthropic API**: Direct API access
- **Google Vertex AI**: `CLAUDE_CODE_USE_VERTEX=1`
- **AWS Bedrock**: Configure via environment variables

### **Workflow Composition**

#### **Sequential Steps**

```yaml
steps:
  - name: "static_analysis"
    type: "shell"
    commands: ["eslint . --format json --output reports/eslint.json"]

  - name: "security_scan"
    type: "shell"
    commands: ["trivy fs --format json --output reports/trivy.json ."]

  - name: "ai_analysis"
    type: "claude"
    prompt: "Analyze both static analysis and security results..."
    inputs:
      - step: "static_analysis"
        output: "eslint_results"
      - step: "security_scan"
        output: "trivy_results"
```

#### **Conditional Execution**

```yaml
triggers:
  file_changes:
    - "package*.json"
    - "requirements*.txt"
  schedule:
    - cron: "0 2 * * 1" # Weekly Monday 2 AM
```

---

## 🔧 **Installation & Setup**

### **Dependencies**

```bash
bun install                    # Install dependencies
```

### **Environment Variables**

```bash
# Anthropic API
export ANTHROPIC_API_KEY="your-api-key"

# Google Vertex AI
export CLAUDE_CODE_USE_VERTEX=1
export CLOUD_ML_REGION=us-east5
export ANTHROPIC_VERTEX_PROJECT_ID=your-project-id

# AWS Bedrock
export AWS_REGION=us-east-1
export CLAUDE_CODE_USE_BEDROCK=1
```

### **Tool Requirements**

- **Node.js** 18+ or Bun runtime
- **Claude CLI** (`npm install -g @anthropic-ai/claude-3-5-sonnet`)
- **Security Tools** (optional): Trivy, ESLint, etc.

---

## 📊 **Use Cases & Examples**

### **Security Analysis**

```bash
# Quick security scan
./claude-quick scan

# Comprehensive security audit
./run-function full-security-audit

# API security review
./run-function api-security /path/to/api
```

### **Code Quality**

```bash
# Code quality analysis
./claude-quick quality

# Architecture review
./claude-run architecture-review --format pdf

# Performance analysis
./run-function performance
```

### **Documentation**

```bash
# Generate documentation
./claude-quick docs

# API documentation
./run-function api-docs

# Executive summaries
./claude-run exec-summary --format html
```

---

## 🎯 **Benefits of Hybrid Approach**

### **GitHub Action Benefits**

- ✅ **Automated PR/Issue processing**
- ✅ **GitHub ecosystem integration**
- ✅ **Team collaboration features**
- ✅ **Built-in authentication**

### **Standalone Workflow Benefits**

- ✅ **Local development workflows**
- ✅ **CI/CD pipeline integration**
- ✅ **Custom environment deployment**
- ✅ **Flexible YAML configuration**

### **Combined Power**

- 🚀 **Use the same workflows** in GitHub Actions AND locally
- 🚀 **Consistent analysis** across all environments
- 🚀 **Team standardization** with shared YAML definitions
- 🚀 **Flexible deployment** from development to production

---

## 🔄 **Migration from GitHub Action Only**

Existing GitHub Action users can now:

1. **Run the same analysis locally**:

   ```bash
   ./claude-quick scan  # Same as your GitHub Action
   ```

2. **Test workflows before committing**:

   ```bash
   npx tsx src/workflow-runner.ts workflows/pr-review.yml .
   ```

3. **Extend with custom workflows**:
   ```yaml
   # workflows/custom-review.yml
   name: "Custom Review Workflow"
   # Your custom steps here
   ```

Your existing GitHub Action workflows continue to work unchanged, while gaining powerful standalone capabilities!

## 📚 **Additional Documentation**

- [GitHub Action Usage](./README.md) - Original GitHub Action documentation
- [YAML Workflow Reference](./docs/workflow-reference.md) - Complete YAML syntax
- [Configuration Guide](./docs/configuration.md) - Setup and customization
- [Examples](./examples/) - Real-world workflow examples
