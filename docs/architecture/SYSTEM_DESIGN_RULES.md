# Claude Workflow System - Design Rules & Configuration Standards

## 🎯 **Core Design Principles**

The Claude Workflow System must be **configurable, reusable, and environment-agnostic**. These rules ensure consistency and prevent one-off implementations.

---

## 📁 **Rule 1: Output Management**

### **No Project-Specific Files**

- ❌ **NEVER** create test reports, results, or analysis files inside the main project
- ❌ **AVOID** hardcoded file paths or project-specific output locations
- ❌ **PREVENT** accumulation of temporary or test artifacts in the codebase

### **Output Location Standards**

```yaml
# ✅ GOOD: Configurable output locations
outputs:
  - name: "analysis_report"
    format: "markdown"
    file: "${OUTPUT_DIR}/security-analysis.md"

# ❌ BAD: Hardcoded project paths
outputs:
  - name: "analysis_report"
    format: "markdown"
    file: "reports/my-specific-analysis.md"
```

### **Environment-Based Output**

- ✅ **Use environment variables** for output directory configuration
- ✅ **Support relative and absolute paths** based on execution context
- ✅ **Default to user-specified locations** outside the project directory

---

## ⚙️ **Rule 2: Configuration Hierarchy**

### **Configuration Precedence (Highest to Lowest)**

1. **Command-line arguments** (`--output`, `--config`, etc.)
2. **Environment variables** (`CLAUDE_OUTPUT_DIR`, `CLAUDE_CONFIG_FILE`)
3. **Local configuration files** (`claude-config.yml`, `functions.yml`)
4. **Global configuration** (`~/.claude/config.yml`)
5. **System defaults** (temporary directories, standard locations)

### **Configuration File Structure**

```yaml
# claude-config.yml - Template structure
global:
  output_directory: "${CLAUDE_OUTPUT_DIR:-./analysis-results}"
  temp_directory: "${CLAUDE_TEMP_DIR:-/tmp/claude-workflows}"
  keep_artifacts: "${CLAUDE_KEEP_ARTIFACTS:-false}"

defaults:
  format: "${CLAUDE_DEFAULT_FORMAT:-markdown}"
  timeout: "${CLAUDE_TIMEOUT:-300}"
  retry_attempts: "${CLAUDE_RETRY:-2}"

providers:
  anthropic:
    api_key: "${ANTHROPIC_API_KEY}"
  vertex:
    project_id: "${ANTHROPIC_VERTEX_PROJECT_ID}"
    region: "${CLOUD_ML_REGION}"
  bedrock:
    region: "${AWS_REGION}"
```

---

## 🔧 **Rule 3: Workflow Modularity**

### **Atomic Workflow Components**

- ✅ **Each workflow** must be independently executable
- ✅ **Each step** must be reusable across different workflows
- ✅ **Each function** must accept standard input/output interfaces

### **Workflow Composition Patterns**

```yaml
# ✅ GOOD: Modular, reusable components
name: "Security Analysis Workflow"
extends: "base-security.yml"
steps:
  - import: "steps/trivy-scan.yml"
  - import: "steps/claude-analysis.yml"
  - import: "steps/report-generation.yml"

# ❌ BAD: Monolithic, hardcoded workflow
name: "My Specific Security Scan"
steps:
  - name: "hardcoded_scan"
    commands: ["trivy fs . > my-specific-output.txt"]
```

### **Function Library Structure**

```yaml
# functions.yml - Reusable function definitions
function_library:
  security:
    base_scan: &base_security_scan
      tools: ["Read", "Grep", "Glob"]
      timeout: 300
      output_format: "markdown"

    quick_scan:
      <<: *base_security_scan
      prompt: "security/quick-analysis.prompt"

    comprehensive_scan:
      <<: *base_security_scan
      prompt: "security/comprehensive-analysis.prompt"
      timeout: 600
```

---

## 🌍 **Rule 4: Environment Neutrality**

### **No Environment Assumptions**

- ❌ **NEVER** assume specific directory structures (`/Users/tim/...`)
- ❌ **AVOID** hardcoded tool paths (`/opt/homebrew/bin/trivy`)
- ❌ **PREVENT** platform-specific commands without alternatives

### **Environment Detection Patterns**

```bash
# ✅ GOOD: Environment-agnostic tool detection
detect_tool() {
    local tool_name="$1"
    command -v "$tool_name" >/dev/null 2>&1 || {
        install_tool "$tool_name"
    }
}

# ❌ BAD: Platform-specific assumptions
TRIVY_PATH="/opt/homebrew/bin/trivy"
```

### **Cross-Platform Support**

- ✅ **Support Windows, macOS, Linux** execution environments
- ✅ **Use portable shell commands** and standard tools
- ✅ **Provide installation scripts** for required dependencies

---

## 📝 **Rule 5: Template-Based Content**

### **Prompt Templates**

```yaml
# ✅ GOOD: Parameterized prompt templates
prompt_template: |
  Analyze the ${SCAN_TYPE} results for ${PROJECT_NAME}:

  {{#each findings}}
  - {{severity}}: {{description}}
  {{/each}}

  Focus on ${ANALYSIS_FOCUS} and provide ${OUTPUT_STYLE} recommendations.

# ❌ BAD: Hardcoded, specific prompts
prompt: "Analyze the Trivy results for claude-workflow-test project..."
```

### **Report Templates**

```yaml
# report-templates/security-executive.yml
template:
  sections:
    - name: "executive_summary"
      required: true
    - name: "critical_findings"
      condition: "${findings.critical.count} > 0"
    - name: "recommendations"
      required: true

  format:
    title: "Security Analysis Report - ${PROJECT_NAME}"
    subtitle: "Generated on ${SCAN_DATE}"
```

---

## 🔄 **Rule 6: Extensibility Requirements**

### **Plugin Architecture**

```yaml
# ✅ Plugin-based scanner integration
scanners:
  trivy:
    enabled: true
    config: "scanners/trivy.yml"
  snyk:
    enabled: false
    config: "scanners/snyk.yml"
  custom:
    enabled: true
    config: "${CUSTOM_SCANNER_CONFIG}"
```

### **Hook System**

```yaml
# ✅ Lifecycle hooks for customization
hooks:
  pre_scan:
    - "scripts/setup-environment.sh"
    - "scripts/validate-dependencies.sh"
  post_scan:
    - "scripts/cleanup.sh"
    - "scripts/notify-teams.sh"
  on_error:
    - "scripts/error-handling.sh"
```

---

## 📊 **Rule 7: Data Standards**

### **Standard Input/Output Formats**

```yaml
# ✅ Standardized data exchange
data_standards:
  vulnerability:
    format: "cve-schema-v1.1"
    required_fields: ["id", "severity", "description", "fix"]

  secret:
    format: "secret-detection-v1.0"
    required_fields: ["type", "location", "confidence"]

  analysis:
    format: "claude-analysis-v1.0"
    required_fields: ["summary", "recommendations", "score"]
```

### **Metadata Requirements**

```yaml
# ✅ Consistent metadata structure
metadata:
  scan_id: "${UUID}"
  timestamp: "${ISO8601_TIMESTAMP}"
  project: "${PROJECT_NAME}"
  version: "${PROJECT_VERSION}"
  environment: "${EXECUTION_ENVIRONMENT}"
  workflow: "${WORKFLOW_NAME}"
  configuration: "${CONFIG_HASH}"
```

---

## 🚨 **Rule 8: Error Handling & Recovery**

### **Graceful Degradation**

- ✅ **Continue execution** when non-critical steps fail
- ✅ **Provide meaningful error messages** with recovery suggestions
- ✅ **Support partial results** when some components fail

### **Retry Logic**

```yaml
# ✅ Configurable retry behavior
retry_policy:
  max_attempts: "${CLAUDE_RETRY_ATTEMPTS:-3}"
  backoff_strategy: "exponential"
  retry_on:
    - "network_error"
    - "rate_limit"
    - "temporary_failure"
  no_retry_on:
    - "authentication_error"
    - "configuration_error"
```

---

## 🏗️ **Rule 9: Deployment Patterns**

### **Container Support**

```dockerfile
# ✅ Containerized execution support
FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY . .
ENTRYPOINT ["npx", "tsx", "src/workflow-runner.ts"]
CMD ["workflows/default.yml", "."]
```

### **CI/CD Integration**

```yaml
# ✅ Standard CI/CD workflow integration
- name: Security Analysis
  uses: anthropic-ai/claude-code-action@main
  with:
    workflow: "workflows/security-scan.yml"
    output_dir: "./security-reports"
    config: ".claude/ci-config.yml"
```

---

## 📋 **Rule 10: Documentation Standards**

### **Self-Documenting Workflows**

```yaml
# ✅ Embedded documentation
name: "Security Analysis Workflow"
description: "Comprehensive security scanning with AI analysis"
version: "1.2.0"
author: "Security Team"
documentation: "docs/workflows/security-analysis.md"

parameters:
  target_directory:
    description: "Directory to scan for security issues"
    required: true
    type: "path"

  output_format:
    description: "Output format for analysis results"
    required: false
    default: "markdown"
    options: ["markdown", "json", "html", "pdf"]
```

### **Usage Examples**

```yaml
# ✅ Included usage examples
examples:
  basic_usage:
    command: "npx tsx src/workflow-runner.ts workflows/security-scan.yml ."
    description: "Basic security scan of current directory"

  custom_output:
    command: "npx tsx src/workflow-runner.ts workflows/security-scan.yml /path/to/project --output ./reports"
    description: "Security scan with custom output location"
```

---

## 🎯 **Implementation Priorities**

### **Phase 1: Core Standards** (Immediate)

1. Remove all project-specific output files from the repository
2. Implement environment variable-based configuration
3. Standardize output location handling
4. Create template-based prompt system

### **Phase 2: Modularity** (Short-term)

1. Refactor workflows into reusable components
2. Implement function library system
3. Create plugin architecture for scanners
4. Add hook system for customization

### **Phase 3: Extensibility** (Medium-term)

1. Container support and CI/CD templates
2. Cross-platform compatibility
3. Advanced error handling and recovery
4. Performance optimization and caching

---

## ✅ **Compliance Checklist**

Before any workflow or feature addition, verify:

- [ ] **No hardcoded paths** or project-specific references
- [ ] **Environment variables** used for all configuration
- [ ] **Template-based prompts** instead of static text
- [ ] **Modular components** that can be reused
- [ ] **Standard input/output formats** implemented
- [ ] **Error handling** with graceful degradation
- [ ] **Documentation** included with examples
- [ ] **Cross-platform compatibility** considered

This ensures every addition maintains the system's configurability and reusability principles.
