# Universal Path Resolution Strategy

## Problem Analysis

After auditing all 13 workflows, we identified critical inconsistencies in path resolution that prevent reliable workflow execution across different contexts.

### Current Issues

1. **Inconsistent Environment Variables**

   - Mixed usage: `OUTPUT_DIR`, `WORKFLOW_OUTPUT_DIR`, `CLAUDE_OUTPUT_DIR`
   - Inconsistent fallback chains
   - Some workflows create their own directories, others expect them

2. **Script Path Resolution Failures**

   - Only 1 workflow (trivy-security-scan.yml) has robust script path resolution
   - Other workflows would fail if they tried to execute scripts
   - No standardized script discovery mechanism

3. **Output Coordination Problems**
   - Shell steps and Claude steps use different path strategies
   - Symlink usage is inconsistent and fragile
   - No unified output structure

## Universal Path Strategy Design

### Core Principles

1. **Single Source of Truth**: Enhanced Workflow Runner sets all path variables
2. **Predictable Structure**: Standardized directory layouts regardless of workflow type
3. **Cross-Platform Compatibility**: Works on macOS, Linux, Windows
4. **Context Awareness**: Adapts to different execution environments
5. **Backward Compatibility**: Maintains support for existing workflows during transition

### Environment Variables Standard

The Enhanced Workflow Runner will set these standard variables for ALL workflows:

```bash
# Primary paths (NEW STANDARD)
WORKFLOW_OUTPUT_DIR="/path/to/reports/workflow-name/2025-09-19T00-00-00"
WORKFLOW_NAME="trivy-security-analysis"
WORKFLOW_TIMESTAMP="2025-09-19T00-00-00"
WORKFLOW_ROOT_DIR="/path/to/claude-code-action"
WORKFLOW_SCRIPTS_DIR="/path/to/claude-code-action/scripts"
WORKFLOW_TARGET_DIR="/path/to/target/project"

# Universal Path Manager integration
REPORTS_ROOT="/path/to/claude-code-action/reports"
RUN_LOG_PATH="/path/to/output/run.log"

# Script discovery paths
CLAUDE_CODE_ACTION_DIR="/path/to/claude-code-action"
SCRIPT_SEARCH_PATHS="/path1:/path2:/path3"

# Legacy compatibility (DEPRECATED but supported)
OUTPUT_DIR="$WORKFLOW_OUTPUT_DIR"  # For backward compatibility
CLAUDE_OUTPUT_DIR="$WORKFLOW_OUTPUT_DIR"  # For backward compatibility
```

### Directory Structure Standard

```
reports/
├── workflow-name/
│   ├── latest/                    # Symlink to most recent run
│   ├── 2025-09-19T00-00-00/      # Timestamped run directory
│   │   ├── input/                 # Input files and context
│   │   ├── output/                # Final outputs
│   │   ├── intermediate/          # Step-by-step intermediate files
│   │   ├── logs/                  # Execution logs
│   │   └── run.log               # Consolidated run log
│   └── archive/                   # Older runs (optional cleanup)
```

### Script Path Resolution Strategy

All workflows will use this standardized script resolution pattern:

```bash
# Universal script finder function (injected into all shell steps)
find_script() {
    local script_name="$1"
    local script_path=""

    # Strategy 1: Direct path via WORKFLOW_SCRIPTS_DIR
    if [ -n "$WORKFLOW_SCRIPTS_DIR" ] && [ -f "$WORKFLOW_SCRIPTS_DIR/$script_name" ]; then
        script_path="$WORKFLOW_SCRIPTS_DIR/$script_name"
        echo "✅ Found script via WORKFLOW_SCRIPTS_DIR: $script_path" >&2
        echo "$script_path"
        return 0
    fi

    # Strategy 2: Search in SCRIPT_SEARCH_PATHS
    if [ -n "$SCRIPT_SEARCH_PATHS" ]; then
        IFS=':' read -ra PATHS <<< "$SCRIPT_SEARCH_PATHS"
        for search_path in "${PATHS[@]}"; do
            if [ -f "$search_path/$script_name" ]; then
                script_path="$search_path/$script_name"
                echo "✅ Found script in search path: $script_path" >&2
                echo "$script_path"
                return 0
            fi
        done
    fi

    # Strategy 3: Relative paths from WORKFLOW_ROOT_DIR
    if [ -n "$WORKFLOW_ROOT_DIR" ]; then
        for rel_path in "scripts" "tools" "bin"; do
            if [ -f "$WORKFLOW_ROOT_DIR/$rel_path/$script_name" ]; then
                script_path="$WORKFLOW_ROOT_DIR/$rel_path/$script_name"
                echo "✅ Found script via relative path: $script_path" >&2
                echo "$script_path"
                return 0
            fi
        done
    fi

    # Strategy 4: System PATH search
    if command -v "$script_name" >/dev/null 2>&1; then
        script_path=$(command -v "$script_name")
        echo "✅ Found script in system PATH: $script_path" >&2
        echo "$script_path"
        return 0
    fi

    echo "❌ Script not found: $script_name" >&2
    echo "🔍 Searched in:" >&2
    echo "  - WORKFLOW_SCRIPTS_DIR: ${WORKFLOW_SCRIPTS_DIR:-unset}" >&2
    echo "  - SCRIPT_SEARCH_PATHS: ${SCRIPT_SEARCH_PATHS:-unset}" >&2
    echo "  - WORKFLOW_ROOT_DIR: ${WORKFLOW_ROOT_DIR:-unset}" >&2
    echo "  - System PATH" >&2
    return 1
}

# Usage in workflows:
SCRIPT_PATH=$(find_script "generate-html-report.js")
if [ $? -eq 0 ]; then
    node "$SCRIPT_PATH" "$WORKFLOW_OUTPUT_DIR" "$WORKFLOW_OUTPUT_DIR/report.html"
else
    echo "❌ Cannot execute: script not found"
    exit 1
fi
```

## Implementation Plan

### Phase 1: Enhanced Workflow Runner Updates

1. **Environment Variable Injection**

   ```typescript
   // Add to enhanced-workflow-runner.ts
   private setupUniversalPaths(): void {
     // Set all standard path variables
     process.env.WORKFLOW_OUTPUT_DIR = this.outputDir;
     process.env.WORKFLOW_NAME = this.config.name;
     process.env.WORKFLOW_TIMESTAMP = this.generateTimestamp();
     process.env.WORKFLOW_ROOT_DIR = path.resolve(__dirname, '..');
     process.env.WORKFLOW_SCRIPTS_DIR = path.resolve(__dirname, '..', 'scripts');
     process.env.WORKFLOW_TARGET_DIR = this.workingDir;

     // Universal Path Manager integration
     process.env.REPORTS_ROOT = this.pathManager.getReportsRoot();
     process.env.RUN_LOG_PATH = this.runLogPath;

     // Script discovery
     process.env.CLAUDE_CODE_ACTION_DIR = path.resolve(__dirname, '..');
     process.env.SCRIPT_SEARCH_PATHS = [
       path.resolve(__dirname, '..', 'scripts'),
       path.resolve(__dirname, '..', 'tools'),
       '/usr/local/bin',
       process.env.PATH || ''
     ].join(':');

     // Legacy compatibility
     process.env.OUTPUT_DIR = this.outputDir;
     process.env.CLAUDE_OUTPUT_DIR = this.outputDir;
   }
   ```

2. **Shell Step Enhancement**

   ```typescript
   private async executeShellStep(step: WorkflowStep, timeout: number): Promise<void> {
     // Inject universal script finder function
     const scriptFinderFunction = this.getScriptFinderFunction();
     const enhancedCommands = step.commands?.map(cmd =>
       `${scriptFinderFunction}\n${cmd}`
     ) || [];

     // Execute with enhanced commands
     for (const command of enhancedCommands) {
       await this.executeCommand(command, timeout);
     }
   }
   ```

### Phase 2: Workflow Migration Templates

Create standardized templates for different workflow types:

1. **Pure Claude Workflow Template**
2. **Mixed Shell+Claude Workflow Template**
3. **Script-Heavy Workflow Template**
4. **Multi-Tool Workflow Template**

### Phase 3: Workflow Updates

Systematically update all 13 workflows to use the universal path strategy:

1. Remove manual path creation logic
2. Replace hardcoded paths with environment variables
3. Add script resolution using `find_script` function
4. Standardize output file naming

### Phase 4: Validation and Testing

1. **Cross-Context Testing**: Verify workflows work from different execution directories
2. **Path Resolution Testing**: Test script discovery across all strategies
3. **Output Consistency Testing**: Verify unified output structure
4. **Backward Compatibility Testing**: Ensure existing configurations still work

## Benefits

1. **Reliability**: Workflows work consistently across all execution contexts
2. **Maintainability**: Single source of truth for path configuration
3. **Debugging**: Clear error messages and path discovery logging
4. **Extensibility**: Easy to add new scripts and tools
5. **Standardization**: Predictable structure for all workflow outputs

## Migration Strategy

1. **Non-Breaking**: Implement with full backward compatibility
2. **Gradual**: Update workflows one at a time
3. **Tested**: Verify each workflow after update
4. **Documented**: Provide clear migration guides

This universal path strategy will ensure that "our path strategy always works" for any arbitrary workflow we define, providing a solid foundation for reliable workflow execution.
