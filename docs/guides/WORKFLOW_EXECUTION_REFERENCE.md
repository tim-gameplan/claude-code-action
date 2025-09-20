# Workflow Execution Reference

**Definitive guide for engineers and LLM agents on how workflow execution actually works.**

## 🚨 **Critical Discovery: No `--env` Option Exists**

**IMPORTANT**: The Enhanced Workflow Runner **does NOT support `--env` command line options**.

### ❌ **These Commands DO NOT WORK:**

```bash
# WRONG - --env option does not exist
npx tsx src/enhanced-workflow-runner.ts workflows/enterprise-cve-resolution.yml --env AUTOFIX_MODE=audit-only

# WRONG - This will fail
npx tsx src/enhanced-workflow-runner.ts --env AUTOFIX_ENABLED=false workflows/trivy-security-scan.yml
```

## ✅ **How Environment Variables Actually Work**

### **Method 1: Set Environment Variables Before Command (RECOMMENDED)**

```bash
# Set environment variables in shell, then run
export AUTOFIX_MODE="audit-only"
export AUTOFIX_ENABLED="false"
npx tsx src/enhanced-workflow-runner.ts workflows/enterprise-cve-resolution.yml /path/to/project
```

### **Method 2: Inline Environment Variables**

```bash
# Set variables for single command execution
AUTOFIX_MODE=audit-only AUTOFIX_ENABLED=false \
  npx tsx src/enhanced-workflow-runner.ts workflows/enterprise-cve-resolution.yml /path/to/project
```

### **Method 3: Custom Parameters via Batch Configuration**

```json
{
  "workflows": [
    {
      "name": "enterprise-security-scan",
      "workflow": "workflows/enterprise-cve-resolution.yml",
      "output_subdir": "enterprise-scan",
      "custom_params": {
        "AUTOFIX_MODE": "audit-only",
        "AUTOFIX_ENABLED": "false",
        "MAX_FIXES": "10"
      }
    }
  ]
}
```

## 📋 **Complete CLI Options Reference**

### **Basic Options**

```bash
-w, --workflow <file>    # Workflow YAML file to execute
-t, --target <dir>       # Target directory (default: current directory)
-o, --output <dir>       # Output directory for reports
-c, --config <file>      # JSON configuration file
-b, --batch <file>       # Batch configuration file
-p, --parallel           # Run workflows in parallel
--timeout <seconds>      # Timeout for each step
-l, --list              # List available workflows
-h, --help              # Show help
```

### **Logging Options**

```bash
--log-level <level>          # error, warn, info, debug, trace (default: info)
-q, --quiet                  # Show errors only
-v, --verbose                # Show debug information
--silent                     # No terminal output (logs to file only)

--log-components <list>      # Only show logs from: workflow,path-manager,claude,shell-output,batch,validation,system
--exclude-logs <list>        # Hide logs from specified components

--output-format <format>     # minimal, summary, detailed, json (default: summary)
--log-file <path>           # Custom log file path
--log-file auto             # Auto-generated timestamped log file
--no-file-logs              # Disable file logging

--shell-logs <mode>         # all, errors-only, none (default: errors-only)
--show-commands <bool>      # Show executed commands: true, false (default: false)
--show-progress <bool>      # Show progress indicators: true, false (default: true)
```

## 🎯 **Correct Working Examples**

### **Enterprise CVE Analysis (Reports Only)**

```bash
# Method 1: Export variables first
export AUTOFIX_MODE="audit-only"
export EXECUTIVE_REPORT="true"
export TECHNICAL_REPORT="true"
npx tsx src/enhanced-workflow-runner.ts -w workflows/enterprise-cve-resolution.yml -t /path/to/project

# Method 2: Inline variables
AUTOFIX_MODE=audit-only EXECUTIVE_REPORT=true \
  npx tsx src/enhanced-workflow-runner.ts -w workflows/enterprise-cve-resolution.yml -t /path/to/project
```

### **Safe Auto-Fix Mode**

```bash
export AUTOFIX_MODE="safe"
export AUTOFIX_MAX_CHANGES="5"
export AUTOFIX_BACKUP="true"
npx tsx src/enhanced-workflow-runner.ts -w workflows/enterprise-cve-resolution.yml -t /path/to/project
```

### **Batch Processing with Custom Parameters**

```bash
# Create batch config with custom_params
npx tsx src/enhanced-workflow-runner.ts -b config/enterprise-batch.json --parallel
```

## 🏗️ **How Environment Variables Are Processed**

### **Workflow File Variable Substitution**

The workflow YAML uses shell parameter expansion:

```yaml
autofix:
  enabled: "${AUTOFIX_ENABLED:-true}" # Defaults to "true" if not set
  mode: "${AUTOFIX_MODE:-safe}" # Defaults to "safe" if not set
  max_changes: "${AUTOFIX_MAX_CHANGES:-15}" # Defaults to "15" if not set
```

### **Runner Sets Universal Path Variables**

The Enhanced Workflow Runner automatically sets these environment variables:

```bash
# Universal Path Manager Variables (Set Automatically)
WORKFLOW_OUTPUT_DIR=/path/to/reports/workflow-name/timestamp
WORKFLOW_NAME="Enterprise CVE Detection & Resolution Platform"
WORKFLOW_TIMESTAMP="2025-09-19T18-30-42"
WORKFLOW_ROOT_DIR=/path/to/claude-code-action
WORKFLOW_SCRIPTS_DIR=/path/to/claude-code-action/scripts
WORKFLOW_TARGET_DIR=/path/to/target/project

# Path Discovery
REPORTS_ROOT=/path/to/target/reports
RUN_LOG_PATH=/path/to/reports/workflow-name/timestamp/run-log.log
SCRIPT_SEARCH_PATHS=/scripts:/tools:/usr/local/bin:/usr/bin

# Legacy Compatibility (Deprecated)
OUTPUT_DIR=/path/to/reports/workflow-name/timestamp
CLAUDE_OUTPUT_DIR=/path/to/reports/workflow-name/timestamp
```

### **Custom Parameters Processing**

Custom parameters from batch configs are set as environment variables:

```typescript
// From enhanced-workflow-runner.ts lines 225-227
for (const [key, value] of Object.entries(this.customParams)) {
  process.env[key] = value;
}
```

## 🔍 **Enterprise CVE Workflow Supported Variables**

Based on analysis of `workflows/enterprise-cve-resolution.yml`:

### **Auto-Fix Configuration**

```bash
AUTOFIX_ENABLED="true"          # Enable/disable auto-fix (true/false)
AUTOFIX_MODE="safe"             # safe, aggressive, audit-only
AUTOFIX_BACKUP="true"           # Create backups before fixes (true/false)
AUTOFIX_MAX_CHANGES="15"        # Maximum number of changes per run
AUTOFIX_CONFIDENCE="0.85"       # Confidence threshold for fixes (0.0-1.0)
```

### **Universal Path Variables (Set Automatically)**

```bash
WORKFLOW_OUTPUT_DIR             # Primary output directory
WORKFLOW_NAME                   # Workflow name
WORKFLOW_TIMESTAMP              # Run timestamp
WORKFLOW_TARGET_DIR             # Target project directory
```

## 📊 **Execution Flow**

1. **CLI Parsing**: Enhanced Workflow Runner parses command line arguments
2. **Path Setup**: Universal Path Manager creates output directories and sets path variables
3. **Custom Parameters**: Any custom_params from batch config are set as environment variables
4. **YAML Processing**: Workflow YAML variables are expanded using shell parameter substitution
5. **Step Execution**: Each step runs with the complete environment variable set

## 🚨 **Common Mistakes to Avoid**

### ❌ **Wrong: Using Non-Existent `--env` Option**

```bash
# This does NOT work - --env option doesn't exist
npx tsx src/enhanced-workflow-runner.ts --env AUTOFIX_MODE=safe workflows/enterprise-cve-resolution.yml
```

### ❌ **Wrong: Setting Variables After Command**

```bash
# This does NOT work - variables need to be set before command
npx tsx src/enhanced-workflow-runner.ts workflows/enterprise-cve-resolution.yml AUTOFIX_MODE=safe
```

### ❌ **Wrong: Using Legacy Environment Variables**

```bash
# Deprecated - use WORKFLOW_OUTPUT_DIR instead
export OUTPUT_DIR="/custom/path"
```

### ✅ **Correct: Proper Environment Variable Usage**

```bash
# Set variables before command
export AUTOFIX_MODE="audit-only"
npx tsx src/enhanced-workflow-runner.ts -w workflows/enterprise-cve-resolution.yml -t /path/to/project

# Or inline
AUTOFIX_MODE=audit-only npx tsx src/enhanced-workflow-runner.ts -w workflows/enterprise-cve-resolution.yml -t /path/to/project
```

## 📚 **Quick Reference Commands**

### **Basic CVE Analysis**

```bash
npx tsx src/enhanced-workflow-runner.ts -w workflows/enterprise-cve-resolution.yml -t /path/to/project
```

### **Reports Only (No Auto-Fix)**

```bash
AUTOFIX_MODE=audit-only npx tsx src/enhanced-workflow-runner.ts -w workflows/enterprise-cve-resolution.yml -t /path/to/project
```

### **Safe Auto-Fix with Limits**

```bash
AUTOFIX_MODE=safe AUTOFIX_MAX_CHANGES=5 npx tsx src/enhanced-workflow-runner.ts -w workflows/enterprise-cve-resolution.yml -t /path/to/project
```

### **Quiet Mode for Automation**

```bash
AUTOFIX_MODE=audit-only npx tsx src/enhanced-workflow-runner.ts -w workflows/enterprise-cve-resolution.yml -t /path/to/project --quiet
```

### **Debug Mode with Detailed Logging**

```bash
npx tsx src/enhanced-workflow-runner.ts -w workflows/enterprise-cve-resolution.yml -t /path/to/project --verbose --log-components=workflow,claude
```

---

**This reference provides the definitive, tested commands for workflow execution. No `--env` option exists - use environment variables set before the command instead.**
