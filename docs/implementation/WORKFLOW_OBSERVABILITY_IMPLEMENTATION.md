# Workflow Observability & Path Tracking Implementation

## Problem Statement

During CVE analysis execution, we discovered critical gaps in workflow observability that prevented us from understanding execution failures and path resolution behavior. Current logging is inadequate for debugging complex multi-step workflows.

## Issues Identified from CVE Analysis Run

### **Logging Inadequacies**

- **Run log captured only 1 line**: `🚀 Starting workflow: enterprise-cve-resolution`
- **No step progression**: Could not determine which step failed (stuck on step 3 of 8)
- **No Claude visibility**: 44+ minutes of Claude processing with zero logs
- **No data size warnings**: 576KB Bandit file processed without size alerts
- **No path confirmation**: Could not verify where Universal Path Manager was directing outputs
- **No error capture**: Process hung with no error messages or timeout handling

### **Path Management Confusion**

- **Expected location**: `/Users/tim/_demonstration/nprgpt` (via `-o` flag)
- **Actual behavior**: Files correctly placed there, but no confirmation logging
- **False assumption**: Initially thought path management was broken due to lack of visibility
- **Root cause**: Path management worked correctly, but logging didn't confirm this

### **Data Processing Issues**

- **Large dataset handling**: 576KB Bandit scan (99% noise, 1% signal) caused Claude to hang
- **No filtering**: Virtual environment files scanned unnecessarily
- **No progress indicators**: No way to monitor Claude analysis progress
- **No timeouts**: Process could hang indefinitely

## Implementation Requirements

### **1. Comprehensive Step Logging**

#### **Before Each Step**

```typescript
logger.info(
  LogComponent.WORKFLOW,
  `🔄 Step ${stepIndex + 1}/${totalSteps}: ${step.name}`,
);
logger.info(
  LogComponent.WORKFLOW,
  `📋 Description: ${step.description || "No description"}`,
);
logger.info(
  LogComponent.WORKFLOW,
  `⏱️  Timeout: ${step.timeout || config.timeout || "default"}s`,
);
logger.info(LogComponent.WORKFLOW, `🎯 Type: ${step.type}`);

if (step.type === "claude") {
  logger.info(
    LogComponent.CLAUDE,
    `🧠 Claude step with ${step.tools?.allowed?.length || "all"} tools`,
  );
  if (step.inputs?.length) {
    logger.info(
      LogComponent.CLAUDE,
      `📥 Processing ${step.inputs.length} input files`,
    );
  }
}

if (step.type === "shell") {
  logger.info(
    LogComponent.SHELL,
    `🖥️  Executing ${step.commands?.length || 0} shell commands`,
  );
}
```

#### **During Step Execution**

```typescript
// For shell steps
logger.info(
  LogComponent.SHELL,
  `▶️  Command ${cmdIndex + 1}/${commands.length}: ${command.slice(0, 100)}...`,
);

// For Claude steps
logger.info(
  LogComponent.CLAUDE,
  `📤 Sending prompt (${promptSize} bytes) to Claude`,
);
logger.info(LogComponent.CLAUDE, `⏳ Waiting for Claude response...`);

// Data size warnings
if (dataSize > 100_000) {
  logger.warn(
    LogComponent.VALIDATION,
    `⚠️  Large dataset: ${Math.round(dataSize / 1024)}KB - may cause processing delays`,
  );
}
if (dataSize > 500_000) {
  logger.warn(
    LogComponent.VALIDATION,
    `🚨 Very large dataset: ${Math.round(dataSize / 1024)}KB - consider filtering`,
  );
}
```

#### **After Each Step**

```typescript
const duration = Date.now() - stepStartTime;
logger.info(
  LogComponent.WORKFLOW,
  `✅ Step ${stepIndex + 1}/${totalSteps}: ${step.name} completed in ${duration}ms`,
);

if (step.outputs?.length) {
  logger.info(
    LogComponent.WORKFLOW,
    `📁 Generated ${step.outputs.length} outputs:`,
  );
  for (const output of step.outputs) {
    const filePath = getOutputPath(output);
    const fileSize = await getFileSize(filePath);
    logger.info(
      LogComponent.WORKFLOW,
      `  📄 ${output.name}: ${filePath} (${fileSize} bytes)`,
    );
  }
}
```

### **2. Path Tracking & Verification**

#### **Path Manager Enhancement**

```typescript
export class UniversalPathManager {
  private logger: WorkflowLogger;

  getWorkflowOutputDir(
    workflowName: string,
    explicitOutputDir?: string,
  ): string {
    if (explicitOutputDir) {
      this.logger.info(
        LogComponent.PATH_MANAGER,
        `📂 Using explicit output directory: ${explicitOutputDir}`,
      );
      this.logger.info(
        LogComponent.PATH_MANAGER,
        `✅ Path validation: ${this.validatePath(explicitOutputDir)}`,
      );
      return explicitOutputDir;
    }

    const autoPath = this.generateAutoPath(workflowName);
    this.logger.info(
      LogComponent.PATH_MANAGER,
      `📂 Auto-generated path: ${autoPath}`,
    );
    this.logger.info(
      LogComponent.PATH_MANAGER,
      `📍 Relative to project: ${path.relative(this.projectRoot, autoPath)}`,
    );
    return autoPath;
  }

  async ensureDirectoryExists(dirPath: string): Promise<void> {
    this.logger.debug(
      LogComponent.PATH_MANAGER,
      `🔍 Checking directory: ${dirPath}`,
    );

    if (!existsSync(dirPath)) {
      this.logger.info(
        LogComponent.PATH_MANAGER,
        `📁 Creating directory: ${dirPath}`,
      );
      await fs.mkdir(dirPath, { recursive: true });
      this.logger.info(
        LogComponent.PATH_MANAGER,
        `✅ Directory created successfully`,
      );
    } else {
      this.logger.debug(
        LogComponent.PATH_MANAGER,
        `✅ Directory exists: ${dirPath}`,
      );
    }

    // Verify permissions
    try {
      await fs.access(dirPath, fs.constants.W_OK);
      this.logger.debug(
        LogComponent.PATH_MANAGER,
        `✅ Write permissions confirmed`,
      );
    } catch (error) {
      this.logger.error(
        LogComponent.PATH_MANAGER,
        `❌ Write permission denied: ${dirPath}`,
      );
      throw new PathManagerError(
        `Write permission denied: ${dirPath}`,
        "PERMISSION_DENIED",
      );
    }
  }
}
```

#### **File Operation Logging**

```typescript
async saveFile(filePath: string, content: string, step: WorkflowStep): Promise<void> {
  const fileSize = Buffer.byteLength(content, 'utf8');

  logger.info(LogComponent.WORKFLOW, `💾 Saving file: ${path.basename(filePath)}`);
  logger.debug(LogComponent.WORKFLOW, `📍 Full path: ${filePath}`);
  logger.info(LogComponent.WORKFLOW, `📊 Size: ${fileSize} bytes (${Math.round(fileSize / 1024)}KB)`);

  try {
    await writeFile(filePath, content, 'utf-8');
    logger.info(LogComponent.WORKFLOW, `✅ File saved successfully`);

    // Verify file was written
    const actualSize = (await fs.stat(filePath)).size;
    if (actualSize !== fileSize) {
      logger.warn(LogComponent.WORKFLOW, `⚠️  Size mismatch: expected ${fileSize}, actual ${actualSize}`);
    }
  } catch (error) {
    logger.error(LogComponent.WORKFLOW, `❌ Failed to save file: ${error.message}`);
    throw error;
  }
}
```

### **3. Claude Processing Observability**

#### **Pre-Processing Analysis**

```typescript
async analyzeClaudeInputs(step: WorkflowStep): Promise<void> {
  if (!step.inputs?.length) {
    logger.info(LogComponent.CLAUDE, `📝 Using direct prompt (${step.prompt?.length || 0} chars)`);
    return;
  }

  logger.info(LogComponent.CLAUDE, `📥 Analyzing ${step.inputs.length} input files for Claude processing:`);

  let totalSize = 0;
  const fileAnalysis = [];

  for (const input of step.inputs) {
    const filePath = this.resolveInputPath(input);
    const fileSize = (await fs.stat(filePath)).size;
    const lineCount = (await readFile(filePath, 'utf-8')).split('\n').length;

    totalSize += fileSize;
    fileAnalysis.push({ file: filePath, size: fileSize, lines: lineCount });

    logger.info(LogComponent.CLAUDE, `  📄 ${path.basename(filePath)}: ${Math.round(fileSize / 1024)}KB, ${lineCount} lines`);
  }

  logger.info(LogComponent.CLAUDE, `📊 Total dataset: ${Math.round(totalSize / 1024)}KB across ${step.inputs.length} files`);

  // Size warnings with specific recommendations
  if (totalSize > 200_000) {
    logger.warn(LogComponent.CLAUDE, `⚠️  Large dataset may cause processing delays`);
  }
  if (totalSize > 500_000) {
    logger.warn(LogComponent.CLAUDE, `🚨 Very large dataset - consider implementing filtering or chunking`);
    logger.info(LogComponent.CLAUDE, `💡 Recommendation: Pre-filter data to focus on high-severity findings only`);
  }
}
```

#### **Claude Processing Monitoring**

```typescript
async executeClaude(step: WorkflowStep): Promise<string> {
  const startTime = Date.now();

  logger.info(LogComponent.CLAUDE, `🚀 Starting Claude analysis...`);
  logger.info(LogComponent.CLAUDE, `🛠️  Tools: ${step.tools?.allowed?.join(', ') || 'all available'}`);

  // Start progress monitoring
  const progressInterval = setInterval(() => {
    const elapsed = Math.round((Date.now() - startTime) / 1000);
    logger.info(LogComponent.CLAUDE, `⏳ Claude processing... ${elapsed}s elapsed`);
  }, 30000); // Every 30 seconds

  try {
    const result = await this.callClaude(step);
    clearInterval(progressInterval);

    const duration = Date.now() - startTime;
    const resultSize = Buffer.byteLength(result, 'utf8');

    logger.info(LogComponent.CLAUDE, `✅ Claude analysis completed in ${Math.round(duration / 1000)}s`);
    logger.info(LogComponent.CLAUDE, `📊 Response size: ${Math.round(resultSize / 1024)}KB`);

    return result;
  } catch (error) {
    clearInterval(progressInterval);
    const duration = Date.now() - startTime;
    logger.error(LogComponent.CLAUDE, `❌ Claude analysis failed after ${Math.round(duration / 1000)}s: ${error.message}`);
    throw error;
  }
}
```

### **4. Enhanced Error Capture & Recovery**

#### **Step Error Handling**

```typescript
async executeStep(step: WorkflowStep, stepIndex: number): Promise<void> {
  const stepId = `${stepIndex + 1}-${step.name.replace(/\s+/g, '-').toLowerCase()}`;

  try {
    logger.info(LogComponent.WORKFLOW, `🔄 Starting step: ${stepId}`);

    await this.executeStepWithTimeout(step, stepId);

    logger.info(LogComponent.WORKFLOW, `✅ Completed step: ${stepId}`);
  } catch (error) {
    logger.error(LogComponent.WORKFLOW, `❌ Step failed: ${stepId}`);
    logger.error(LogComponent.WORKFLOW, `💥 Error: ${error.message}`);
    logger.error(LogComponent.WORKFLOW, `📍 Location: ${error.stack?.split('\n')[1] || 'Unknown'}`);

    // Enhanced error context
    if (error.name === 'TimeoutError') {
      logger.error(LogComponent.WORKFLOW, `⏰ Step timed out - consider increasing timeout or optimizing data`);
    }

    if (step.type === 'claude' && error.message.includes('content too large')) {
      logger.error(LogComponent.WORKFLOW, `📊 Data too large for Claude - implement filtering or chunking`);
    }

    // Save error state for debugging
    await this.saveErrorState(stepId, error, step);

    throw new WorkflowStepError(`Step ${stepId} failed: ${error.message}`, stepId, error);
  }
}
```

#### **Workflow State Persistence**

```typescript
async saveWorkflowState(stepIndex: number, stepResults: Map<string, any>): Promise<void> {
  const stateFile = path.join(this.outputDir, 'workflow-state.json');
  const state = {
    timestamp: new Date().toISOString(),
    currentStep: stepIndex,
    completedSteps: stepIndex,
    totalSteps: this.config.steps.length,
    stepResults: Object.fromEntries(stepResults),
    paths: {
      outputDir: this.outputDir,
      workingDir: this.workingDir,
      runLogPath: this.runLogPath
    }
  };

  await writeFile(stateFile, JSON.stringify(state, null, 2), 'utf-8');
  logger.debug(LogComponent.WORKFLOW, `💾 Workflow state saved: ${stateFile}`);
}
```

### **5. New Log Components**

Add these to `LogComponent` enum:

```typescript
export enum LogComponent {
  WORKFLOW = "workflow",
  PATH_MANAGER = "path-manager",
  CLAUDE = "claude",
  SHELL_OUTPUT = "shell-output",
  BATCH = "batch",
  VALIDATION = "validation",
  SYSTEM = "system",
  // NEW COMPONENTS
  DATA_PROCESSING = "data-processing",
  ERROR_RECOVERY = "error-recovery",
  PERFORMANCE = "performance",
  FILE_OPERATIONS = "file-operations",
}
```

### **6. Execution Summary Report**

Generate detailed execution summary at completion:

```typescript
async generateExecutionSummary(): Promise<void> {
  const summaryPath = path.join(this.outputDir, 'execution-summary.md');
  const summary = `
# Workflow Execution Summary

**Workflow:** ${this.config.name}
**Started:** ${this.startTime.toISOString()}
**Completed:** ${new Date().toISOString()}
**Duration:** ${this.getDuration()}ms

## Steps Executed
${this.generateStepSummary()}

## Files Generated
${this.generateFilesSummary()}

## Path Resolution
- **Output Directory:** ${this.outputDir}
- **Working Directory:** ${this.workingDir}
- **Run Log:** ${this.runLogPath}

## Performance Metrics
- **Total Execution Time:** ${this.getDuration()}ms
- **Largest File Processed:** ${this.getLargestFileProcessed()}
- **Total Files Generated:** ${this.getGeneratedFileCount()}

## Warnings & Issues
${this.getWarningsAndIssues()}
`;

  await writeFile(summaryPath, summary, 'utf-8');
  logger.info(LogComponent.WORKFLOW, `📄 Execution summary saved: ${summaryPath}`);
}
```

## Implementation Priority

1. **Phase 1: Critical Observability** (Immediate)

   - Step progression logging
   - Path verification logging
   - Data size warnings
   - Claude processing progress

2. **Phase 2: Enhanced Error Handling** (Next)

   - Timeout management
   - Error state persistence
   - Recovery mechanisms
   - Performance monitoring

3. **Phase 3: Advanced Analytics** (Future)
   - Execution summaries
   - Performance profiling
   - Historical analysis
   - Optimization recommendations

## Success Criteria

After implementation, the CVE analysis failure scenario should produce logs like:

```
🔄 Step 1/8: detect_project_environment
✅ Step 1/8: detect_project_environment completed in 2.3s
📁 Generated 1 outputs:
  📄 environment-detection.json: /Users/tim/_demonstration/nprgpt/environment-detection.json (1,103 bytes)

🔄 Step 2/8: run_comprehensive_cve_scans
🖥️  Executing 6 shell commands
▶️  Command 1/6: bandit -r . --exclude "./backend/.env,./venv" -f json...
✅ Step 2/8: run_comprehensive_cve_scans completed in 45.2s
📁 Generated 9 outputs in raw_scans/

🔄 Step 3/8: analyze_cve_correlation
📥 Analyzing 9 input files for Claude processing:
  📄 bandit-python.json: 576KB, 16,578 lines
  📄 trivy-vulnerabilities.json: 42KB, 813 lines
  📄 npm-audit.json: 7KB, 305 lines
📊 Total dataset: 625KB across 9 files
🚨 Very large dataset - consider implementing filtering or chunking
💡 Recommendation: Pre-filter data to focus on high-severity findings only
🚀 Starting Claude analysis...
⏳ Claude processing... 30s elapsed
⏳ Claude processing... 60s elapsed
⏳ Claude processing... 90s elapsed
❌ Step 3/8 failed: analyze_cve_correlation
💥 Error: Claude processing timeout after 120s
📊 Data too large for Claude - implement filtering or chunking
```

This level of observability would have immediately identified the root cause and provided actionable guidance for resolution.
