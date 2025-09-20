# Universal Path Manager Implementation Plan

## Executive Summary

**Objective**: Create a robust, cross-platform path management system that eliminates the current 50% workflow failure rate due to path-related issues and provides a foundation for all future workflow development.

**Impact**:

- 🎯 99% workflow reliability (from current ~50%)
- 🚀 Zero configuration overhead for new workflows
- 🔧 60% reduction in debugging time
- 📂 100% predictable output locations

---

## Current State Analysis

### Critical Issues Identified

1. **Fragmented Path Logic**: 4 different path resolution strategies across codebase
2. **Hardcoded User Paths**: `/Users/tim/` embedded in batch configurations
3. **Environment-Dependent Paths**: Unreliable `$OUTPUT_DIR` with timestamp variations
4. **Brittle Symlink Dependencies**: Complex symlink chains that frequently break

### Workflow Pattern Analysis

**12 Active Workflows Analyzed:**

- **Security Workflows** (4): trivy-security-scan, trivy-quick-scan, multi-scanner-security-audit, security-scan
- **Intelligence Workflows** (3): release-readiness-intelligence, technical-debt-intelligence, technical-debt-intelligence-enhanced
- **Quality Workflows** (2): code-quality, documentation
- **Test Workflows** (2): quick-test, trivy-simple-test
- **Specialized Workflows** (1): trivy-security-scan-autofix

**Common Output Patterns:**

- JSON scan results: `{workflow}-scan.json`, `{type}-analysis.json`
- Markdown reports: `{workflow}-analysis.md`, `{workflow}-dashboard.md`
- HTML dashboards: `{workflow}-report.html`
- Summary files: `{workflow}-summary.md`

---

## Universal Path Manager Architecture

### Core Design Principles

1. **Predictability**: All outputs go to `{project}/reports/{workflow-name}/`
2. **Cross-Platform**: Works on macOS, Linux, Windows, CI/CD environments
3. **Zero Configuration**: No path setup required for new workflows
4. **Extensibility**: Easy to add new output types and naming conventions
5. **Backward Compatibility**: Smooth migration from existing workflows

### System Architecture

```typescript
interface PathManager {
  // Core path resolution
  getWorkflowOutputDir(workflowName: string, projectPath: string): string;
  getReportPath(
    workflowName: string,
    fileName: string,
    projectPath: string,
  ): string;

  // Environment detection
  detectEnvironment(): Environment;

  // File operations
  ensureDirectoryExists(path: string): Promise<void>;
  cleanupOldReports(workflowName: string, retentionDays: number): Promise<void>;

  // Migration utilities
  migrateFromLegacyPaths(legacyConfig: LegacyConfig): PathConfig;
}
```

### Directory Structure Standard

```
{project-root}/
├── reports/                          # Primary output directory
│   ├── workflow-name/               # Per-workflow organization
│   │   ├── latest/                  # Always points to most recent run
│   │   ├── 2025-01-18_14-30-15/    # Timestamped run directories
│   │   │   ├── scan-results.json   # Raw data files
│   │   │   ├── analysis.md         # AI analysis output
│   │   │   ├── dashboard.html      # Visual reports
│   │   │   └── summary.md          # Executive summary
│   │   └── archive/                # Automated cleanup target
│   └── _meta/                      # System metadata
│       ├── path-config.json        # Path configuration
│       └── workflow-registry.json  # Workflow metadata
```

---

## Implementation Specification

### Phase 1: Core Path Manager (Week 1)

#### Task 1.1: Create Universal Path Manager Class

**Location**: `src/utils/universal-path-manager.ts`

```typescript
export class UniversalPathManager {
  private projectRoot: string;
  private environment: Environment;

  constructor(projectRoot: string = process.cwd()) {
    this.projectRoot = path.resolve(projectRoot);
    this.environment = this.detectEnvironment();
  }

  // Primary API for workflow output paths
  getWorkflowOutputDir(workflowName: string): string {
    const timestamp = this.generateTimestamp();
    const normalizedName = this.normalizeWorkflowName(workflowName);
    return path.join(this.projectRoot, "reports", normalizedName, timestamp);
  }

  // Standardized report file paths
  getReportPath(workflowName: string, fileName: string): string {
    const outputDir = this.getWorkflowOutputDir(workflowName);
    return path.join(outputDir, this.normalizeFileName(fileName));
  }

  // Cross-platform timestamp generation
  private generateTimestamp(): string {
    return new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19); // YYYY-MM-DDTHH-mm-ss
  }

  // Environment detection for different execution contexts
  private detectEnvironment(): Environment {
    if (process.env.CI) return Environment.CI;
    if (process.env.DOCKER_CONTAINER) return Environment.Container;
    if (process.platform === "win32") return Environment.Windows;
    return Environment.Local;
  }
}
```

#### Task 1.2: Environment Detection System

```typescript
enum Environment {
  Local = 'local',
  CI = 'ci',
  Container = 'container',
  Windows = 'windows'
}

interface EnvironmentConfig {
  pathSeparator: string;
  homeDirectory: string;
  tempDirectory: string;
  maxPathLength: number;
  supportsSym links: boolean;
}
```

#### Task 1.3: File Naming Standardization

```typescript
interface NamingConvention {
  // Raw data files
  scanResults: "{workflow}-{scanType}-{timestamp}.json";

  // AI analysis outputs
  analysis: "{workflow}-analysis-{timestamp}.md";
  remediation: "{workflow}-remediation-plan-{timestamp}.md";
  dashboard: "{workflow}-dashboard-{timestamp}.md";

  // Visual reports
  htmlReport: "{workflow}-report-{timestamp}.html";

  // Summary files
  summary: "{workflow}-summary-{timestamp}.md";

  // Latest links (symlinks or copies)
  latestScanResults: "{workflow}-scan-results-latest.json";
  latestAnalysis: "{workflow}-analysis-latest.md";
  latestReport: "{workflow}-report-latest.html";
}
```

### Phase 2: Enhanced Workflow Runner Integration (Week 1)

#### Task 2.1: Update Enhanced Workflow Runner

**Location**: `src/enhanced-workflow-runner.ts`

**Replace Lines 108-116** with:

```typescript
constructor(
  config: WorkflowConfig,
  workingDir: string = process.cwd(),
  outputDir?: string,
  customParams: Record<string, string> = {}
) {
  this.config = config;
  this.workingDir = workingDir;
  this.customParams = customParams;

  // Initialize Universal Path Manager
  this.pathManager = new UniversalPathManager(workingDir);
  this.outputDir = outputDir || this.pathManager.getWorkflowOutputDir(config.name);
}
```

#### Task 2.2: Update Output File Handling

**Replace Lines 264-288** with:

```typescript
// Save Claude response using Universal Path Manager
if (step.outputs) {
  for (const output of step.outputs) {
    const outputPath = this.pathManager.getReportPath(
      this.config.name,
      output.file,
    );
    await this.pathManager.ensureDirectoryExists(path.dirname(outputPath));
    await writeFile(outputPath, claudeResponse, "utf-8");

    // Create "latest" symlink for easy access
    const latestPath = this.pathManager.getLatestLinkPath(
      this.config.name,
      output.file,
    );
    await this.pathManager.createLatestLink(outputPath, latestPath);

    console.log(
      `📄 Output saved: ${path.relative(this.workingDir, outputPath)}`,
    );
  }
}
```

### Phase 3: Workflow YAML Standardization (Week 1)

#### Task 3.1: Create Standard Path Variables

**New Environment Variables** (automatically set by UniversalPathManager):

```bash
WORKFLOW_OUTPUT_DIR    # Primary output directory for current workflow
WORKFLOW_NAME          # Normalized workflow name
WORKFLOW_TIMESTAMP     # Current run timestamp
REPORTS_ROOT           # {project}/reports/ directory
```

#### Task 3.2: Update Workflow YAML Templates

**Replace hardcoded paths** in all workflow files:

**Before** (trivy-security-scan.yml:19-23):

```yaml
if [ -z "$OUTPUT_DIR" ]; then
OUTPUT_DIR=${CLAUDE_OUTPUT_DIR:-${HOME}/security-analysis}/$(basename $(pwd))_$(date +%Y%m%d_%H%M%S)
mkdir -p $OUTPUT_DIR
fi
```

**After**:

```yaml
# OUTPUT_DIR is automatically set by Universal Path Manager
mkdir -p $WORKFLOW_OUTPUT_DIR
```

#### Task 3.3: Eliminate Symlink Dependencies

**Replace** complex symlink logic:

```yaml
# Remove these lines from all workflows:
ln -sf $OUTPUT_DIR/filesystem-scan.json filesystem-scan.json
ln -sf $OUTPUT_DIR/secrets-scan.json secrets-scan.json
```

Files are automatically accessible via standardized paths.

### Phase 4: Batch Configuration Updates (Week 2)

#### Task 4.1: Create Universal Batch Configuration Schema

```typescript
interface UniversalBatchConfig {
  name: string;
  description?: string;
  defaults: {
    workflow: string;
    parallel?: boolean;
    outputStrategy: "separate" | "consolidated";
    retention: {
      days: number;
      maxRuns: number;
    };
  };
  projects: UniversalProjectConfig[];
}

interface UniversalProjectConfig {
  name: string;
  path: string;
  workflow?: string;
  config?: {
    timeout?: number;
    customParams?: Record<string, string>;
  };
  // outputDir is automatically managed - no manual configuration needed
}
```

#### Task 4.2: Migrate Existing Batch Configurations

**Replace hardcoded paths** in `config/batch-all-niprgpt.json`:

**Before**:

```json
{
  "defaults": {
    "output_base": "/Users/tim/gameplan.ai/nprgpt/open-webui-reports",
    "workflow": "workflows/trivy-security-scan.yml"
  },
  "projects": [
    {
      "name": "niprgpt-trivy-security",
      "path": "/Users/tim/gameplan.ai/nprgpt/open-webui",
      "output_dir": "${output_base}/${name}"
    }
  ]
}
```

**After**:

```json
{
  "defaults": {
    "workflow": "workflows/trivy-security-scan.yml",
    "outputStrategy": "separate"
  },
  "projects": [
    {
      "name": "niprgpt-trivy-security",
      "path": "/Users/tim/gameplan.ai/nprgpt/open-webui"
    }
  ]
}
```

### Phase 5: Script and Tool Updates (Week 2)

#### Task 5.1: Update HTML Report Generator

**Location**: `scripts/generate-universal-html-report.js`

**Replace hardcoded script path searches (lines 264-272)** with:

```javascript
// Use Universal Path Manager to locate reports
const pathManager = require("../src/utils/universal-path-manager");
const reportDir = pathManager.getWorkflowOutputDir(workflowName, projectPath);
```

#### Task 5.2: Update Security Suite Scripts

**Update all scripts** in `scripts/` directory to use Universal Path Manager:

- `claude-security-suite`
- `claude-autofix`
- `generate-html-security-report.js`

---

## Robust Migration Strategy (No Fallbacks)

### Core Principle: **Fail Fast, Warn Clearly**

Instead of fallbacks that hide issues, the Universal Path Manager will:

1. **Validate configurations explicitly** before execution
2. **Provide clear warnings** for any problematic configurations
3. **Fail fast** with actionable error messages
4. **Force explicit migration** rather than silent compatibility

### Phase 1: Validation and Discovery (Week 1)

#### Task 1.1: Pre-Migration Validation Tool

```typescript
class PathConfigurationValidator {
  validateWorkflowConfiguration(workflowPath: string): ValidationResult {
    const issues: ValidationIssue[] = [];
    const warnings: ValidationWarning[] = [];

    // Check for hardcoded paths
    if (this.containsHardcodedPaths(workflowPath)) {
      issues.push(
        new ValidationIssue(
          "HARDCODED_PATH",
          `Workflow contains hardcoded paths that must be migrated`,
          workflowPath,
        ),
      );
    }

    // Check for legacy environment variables
    if (this.usesLegacyEnvVars(workflowPath)) {
      warnings.push(
        new ValidationWarning(
          "LEGACY_ENV_VARS",
          `Workflow uses legacy environment variables like $OUTPUT_DIR`,
          workflowPath,
        ),
      );
    }

    // Check for symlink dependencies
    if (this.hasSymlinkDependencies(workflowPath)) {
      issues.push(
        new ValidationIssue(
          "SYMLINK_DEPENDENCY",
          `Workflow relies on fragile symlink patterns`,
          workflowPath,
        ),
      );
    }

    return new ValidationResult(issues, warnings);
  }

  validateBatchConfiguration(batchPath: string): ValidationResult {
    // Similar validation for batch configs with user-specific paths
    // Fail immediately if absolute paths detected
  }
}
```

#### Task 1.2: Migration Pre-Flight Check

```bash
# Pre-migration validation command
npx tsx src/utils/validate-path-migration.ts

# Example output:
❌ CRITICAL ISSUES FOUND (Must fix before migration):
  workflows/trivy-security-scan.yml:
    - Line 21: Hardcoded path "/Users/tim/gameplan.ai/..."
    - Line 43-46: Brittle symlink dependencies

  config/batch-all-niprgpt.json:
    - Line 5: User-specific absolute path in output_base
    - Line 13: Hardcoded project path

⚠️  WARNINGS (Recommended to address):
  workflows/release-readiness-intelligence.yml:
    - Line 16: Uses legacy $OUTPUT_DIR environment variable
    - Line 24: Non-standard file naming pattern

📋 MIGRATION REQUIRED: 4 workflows, 2 batch configs
   Run: npx tsx src/utils/migrate-path-configs.ts --dry-run
```

### Phase 2: Explicit Migration (Week 1-2)

#### Task 2.1: Automated Migration Tool

```typescript
class PathConfigurationMigrator {
  migrateWorkflow(
    workflowPath: string,
    options: MigrationOptions,
  ): MigrationResult {
    // NO FALLBACKS - explicit migration or failure
    const validation =
      this.validator.validateWorkflowConfiguration(workflowPath);

    if (validation.hasCriticalIssues()) {
      throw new MigrationError(
        `Cannot migrate ${workflowPath}: Critical issues must be resolved manually`,
        validation.issues,
      );
    }

    // Explicit transformations with clear logging
    const transformations = this.planTransformations(workflowPath);
    console.log(
      `🔧 Applying ${transformations.length} transformations to ${workflowPath}:`,
    );

    transformations.forEach((t) => {
      console.log(`  - ${t.description}`);
      console.log(`    Before: ${t.before}`);
      console.log(`    After:  ${t.after}`);
    });

    if (!options.dryRun) {
      this.applyTransformations(workflowPath, transformations);
    }

    return new MigrationResult(transformations, validation.warnings);
  }
}
```

#### Task 2.2: Strict Validation in Universal Path Manager

```typescript
export class UniversalPathManager {
  constructor(projectRoot: string = process.cwd()) {
    this.projectRoot = path.resolve(projectRoot);
    this.environment = this.detectEnvironment();

    // STRICT VALIDATION - No silent fallbacks
    this.validateConfiguration();
  }

  private validateConfiguration(): void {
    // Check for legacy environment variables
    if (process.env.CLAUDE_OUTPUT_DIR) {
      this.warn(
        "LEGACY_ENV_VAR",
        "CLAUDE_OUTPUT_DIR is deprecated. Remove from environment and use Universal Path Manager.",
      );
    }

    if (process.env.OUTPUT_DIR) {
      this.warn(
        "LEGACY_ENV_VAR",
        "OUTPUT_DIR should not be set manually. Universal Path Manager handles this automatically.",
      );
    }

    // Validate project structure
    if (!this.isValidProjectStructure()) {
      throw new PathManagerError(
        "Invalid project structure detected. Run migration tool first.",
        "PATH_VALIDATION_FAILED",
      );
    }
  }

  getWorkflowOutputDir(workflowName: string): string {
    // NO FALLBACKS - explicit validation
    if (!workflowName || workflowName.trim() === "") {
      throw new PathManagerError(
        "Workflow name cannot be empty. Check workflow configuration.",
        "INVALID_WORKFLOW_NAME",
      );
    }

    if (this.containsInvalidCharacters(workflowName)) {
      throw new PathManagerError(
        `Workflow name "${workflowName}" contains invalid characters. Use alphanumeric, hyphens, and underscores only.`,
        "INVALID_WORKFLOW_NAME",
      );
    }

    const timestamp = this.generateTimestamp();
    const normalizedName = this.normalizeWorkflowName(workflowName);
    const outputDir = path.join(
      this.projectRoot,
      "reports",
      normalizedName,
      timestamp,
    );

    // Log explicit path decisions
    console.log(
      `📂 Path Manager: ${normalizedName} → ${path.relative(this.projectRoot, outputDir)}`,
    );

    return outputDir;
  }

  private warn(code: string, message: string): void {
    console.warn(`⚠️  [PATH_MANAGER_${code}] ${message}`);

    // Track warnings for reporting
    this.warnings.push({ code, message, timestamp: new Date() });
  }
}
```

### Phase 3: Strict Migration Enforcement (Week 2)

#### Task 3.1: No-Fallback Workflow Runner

```typescript
// Enhanced Workflow Runner - NO legacy path support
constructor(
  config: WorkflowConfig,
  workingDir: string = process.cwd(),
  outputDir?: string,
  customParams: Record<string, string> = {}
) {
  // STRICT: outputDir parameter is deprecated
  if (outputDir) {
    throw new WorkflowRunnerError(
      'Manual outputDir specification is deprecated. Use Universal Path Manager.',
      'DEPRECATED_OUTPUT_DIR'
    );
  }

  // STRICT: Validate workflow config before proceeding
  const validation = new WorkflowConfigValidator().validate(config);
  if (validation.hasCriticalIssues()) {
    throw new WorkflowRunnerError(
      `Workflow configuration validation failed: ${validation.getSummary()}`,
      'INVALID_WORKFLOW_CONFIG'
    );
  }

  this.config = config;
  this.workingDir = workingDir;
  this.customParams = customParams;
  this.pathManager = new UniversalPathManager(workingDir);
}
```

#### Task 3.2: Batch Configuration Validation

````typescript
async function processBatchConfig(batchFile: string, parallel: boolean = false): Promise<void> {
  // STRICT: Validate batch config before processing any projects
  const validator = new BatchConfigValidator();
  const validation = validator.validate(batchFile);

  if (validation.hasCriticalIssues()) {
    console.error('❌ Batch configuration validation failed:');
    validation.issues.forEach(issue => {
      console.error(`   ${issue.code}: ${issue.message}`);
      console.error(`   Location: ${issue.location}`);
    });

    throw new BatchConfigError(
      'Batch configuration must be migrated before execution',
      validation.issues
    );
  }

  // Show warnings but continue
  if (validation.hasWarnings()) {
    console.warn('⚠️  Batch configuration warnings:');
    validation.warnings.forEach(warning => {
      console.warn(`   ${warning.code}: ${warning.message}`);
    });
    console.warn('   Consider running migration tool to address these issues.');
  }

  // Rest of batch processing...
}

---

---

## Robust Validation System Design

### Validation Error Types

```typescript
enum ValidationSeverity {
  CRITICAL = 'critical',  // Blocks execution
  WARNING = 'warning',    // Logs warning but continues
  INFO = 'info'          // Informational only
}

interface ValidationIssue {
  code: string;
  severity: ValidationSeverity;
  message: string;
  location: string;
  suggestion?: string;
  documentationUrl?: string;
}

class ValidationResult {
  constructor(
    public issues: ValidationIssue[],
    public warnings: ValidationIssue[],
    public info: ValidationIssue[]
  ) {}

  hasCriticalIssues(): boolean {
    return this.issues.length > 0;
  }

  hasWarnings(): boolean {
    return this.warnings.length > 0;
  }

  getSummary(): string {
    return `${this.issues.length} critical issues, ${this.warnings.length} warnings`;
  }
}
````

### Pre-Migration Validation Commands

```bash
# Validate all configurations before any migration
npx tsx src/utils/validate-configurations.ts

# Validate specific workflow
npx tsx src/utils/validate-configurations.ts --workflow workflows/trivy-security-scan.yml

# Validate batch configuration
npx tsx src/utils/validate-configurations.ts --batch config/batch-all-niprgpt.json

# Generate migration plan (dry-run)
npx tsx src/utils/migrate-configurations.ts --dry-run --all

# Apply migrations (after review)
npx tsx src/utils/migrate-configurations.ts --apply --workflow workflows/trivy-security-scan.yml
```

### Explicit Error Categories

```typescript
class PathValidationErrors {
  static readonly HARDCODED_USER_PATH = {
    code: "HARDCODED_USER_PATH",
    message: "Contains user-specific absolute paths (e.g., /Users/username/)",
    severity: ValidationSeverity.CRITICAL,
    suggestion: "Use relative paths or environment variables",
  };

  static readonly LEGACY_ENV_VAR = {
    code: "LEGACY_ENV_VAR",
    message:
      "Uses deprecated environment variables ($OUTPUT_DIR, $CLAUDE_OUTPUT_DIR)",
    severity: ValidationSeverity.WARNING,
    suggestion:
      "Remove manual environment variable usage - Universal Path Manager handles this",
  };

  static readonly SYMLINK_DEPENDENCY = {
    code: "SYMLINK_DEPENDENCY",
    message: "Relies on fragile symlink creation patterns",
    severity: ValidationSeverity.CRITICAL,
    suggestion:
      "Remove symlink creation - Universal Path Manager provides direct access",
  };

  static readonly INCONSISTENT_NAMING = {
    code: "INCONSISTENT_NAMING",
    message: "Uses non-standard file naming patterns",
    severity: ValidationSeverity.WARNING,
    suggestion: "Follow Universal Path Manager naming conventions",
  };

  static readonly MISSING_OUTPUT_SPEC = {
    code: "MISSING_OUTPUT_SPEC",
    message: "Workflow step lacks proper output specification",
    severity: ValidationSeverity.CRITICAL,
    suggestion: "Add outputs section with proper file specifications",
  };
}
```

---

## Testing Strategy

### Validation Testing

```typescript
describe("Path Configuration Validation", () => {
  test("detects hardcoded user paths in workflows", () => {
    const validator = new PathConfigurationValidator();
    const result = validator.validateWorkflowFile(
      "test-fixtures/workflow-with-hardcoded-paths.yml",
    );

    expect(result.hasCriticalIssues()).toBe(true);
    expect(result.issues[0].code).toBe("HARDCODED_USER_PATH");
    expect(result.issues[0].location).toContain("line 21");
  });

  test("detects legacy environment variable usage", () => {
    const validator = new PathConfigurationValidator();
    const result = validator.validateWorkflowFile(
      "test-fixtures/workflow-with-legacy-env.yml",
    );

    expect(result.hasWarnings()).toBe(true);
    expect(result.warnings[0].code).toBe("LEGACY_ENV_VAR");
  });

  test("rejects configuration with critical issues", () => {
    const pathManager = new UniversalPathManager("/project");

    expect(() => {
      pathManager.validateWorkflowConfig(invalidConfig);
    }).toThrow("Critical path configuration issues detected");
  });
});
```

### Strict Path Manager Testing

```typescript
describe("UniversalPathManager (Strict Mode)", () => {
  test("throws error for empty workflow name", () => {
    const pathManager = new UniversalPathManager("/project");

    expect(() => {
      pathManager.getWorkflowOutputDir("");
    }).toThrow("Workflow name cannot be empty");
  });

  test("throws error for invalid characters in workflow name", () => {
    const pathManager = new UniversalPathManager("/project");

    expect(() => {
      pathManager.getWorkflowOutputDir("my/invalid\\workflow*name");
    }).toThrow("contains invalid characters");
  });

  test("warns about legacy environment variables", () => {
    process.env.CLAUDE_OUTPUT_DIR = "/legacy/path";
    const consoleSpy = jest.spyOn(console, "warn");

    new UniversalPathManager("/project");

    expect(consoleSpy).toHaveBeenCalledWith(
      expect.stringContaining("CLAUDE_OUTPUT_DIR is deprecated"),
    );

    delete process.env.CLAUDE_OUTPUT_DIR;
  });

  test("generates consistent paths without fallbacks", () => {
    const pathManager = new UniversalPathManager("/project");
    const outputDir = pathManager.getWorkflowOutputDir("security-scan");

    expect(outputDir).toMatch(
      /^\/project\/reports\/security-scan\/\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}$/,
    );
    // No fallback patterns should be present
    expect(outputDir).not.toContain("security-analysis");
    expect(outputDir).not.toContain(process.env.HOME || "");
  });
});
```

### Migration Tool Testing

```typescript
describe("Configuration Migration", () => {
  test("refuses to migrate files with critical issues", () => {
    const migrator = new PathConfigurationMigrator();

    expect(() => {
      migrator.migrateWorkflow(
        "test-fixtures/workflow-with-hardcoded-paths.yml",
        { dryRun: false },
      );
    }).toThrow("Critical issues must be resolved manually");
  });

  test("generates clear transformation plan", () => {
    const migrator = new PathConfigurationMigrator();
    const result = migrator.migrateWorkflow(
      "test-fixtures/workflow-with-warnings.yml",
      { dryRun: true },
    );

    expect(result.transformations).toHaveLength(3);
    expect(result.transformations[0].description).toBe(
      "Remove legacy environment variable usage",
    );
    expect(result.transformations[0].before).toContain("$OUTPUT_DIR");
    expect(result.transformations[0].after).toContain("$WORKFLOW_OUTPUT_DIR");
  });

  test("validates configuration after migration", () => {
    const migrator = new PathConfigurationMigrator();
    const result = migrator.migrateWorkflow(
      "test-fixtures/workflow-clean.yml",
      { dryRun: false },
    );

    // Post-migration validation should pass
    const validator = new PathConfigurationValidator();
    const postValidation = validator.validateWorkflowFile(result.migratedPath);

    expect(postValidation.hasCriticalIssues()).toBe(false);
  });
});
```

### Integration Testing (No Fallbacks)

```typescript
describe("Workflow Integration (Strict Mode)", () => {
  test("fails fast when workflow contains unmigrated configurations", async () => {
    const legacyConfig = loadWorkflowConfig(
      "test-fixtures/legacy-workflow.yml",
    );

    await expect(async () => {
      const runner = new EnhancedWorkflowRunner(legacyConfig, "/test-project");
      await runner.run();
    }).rejects.toThrow("Workflow configuration validation failed");
  });

  test("succeeds with properly migrated configurations", async () => {
    const migratedConfig = loadWorkflowConfig(
      "test-fixtures/migrated-workflow.yml",
    );
    const runner = new EnhancedWorkflowRunner(migratedConfig, "/test-project");

    await runner.run();

    // Verify predictable output structure
    const expectedPath =
      "/test-project/reports/trivy-security-scan/latest/analysis.md";
    expect(fs.existsSync(expectedPath)).toBe(true);
  });

  test("batch processing rejects configurations with absolute paths", async () => {
    const batchConfigWithAbsolutePaths =
      "test-fixtures/batch-config-with-absolute-paths.json";

    await expect(async () => {
      await processBatchConfig(batchConfigWithAbsolutePaths);
    }).rejects.toThrow("Batch configuration must be migrated before execution");
  });
});
```

### End-to-End Validation Testing

1. **Pre-Migration Health Check**: Validate all 12 existing workflows and identify specific issues
2. **Migration Simulation**: Run dry-run migration on all configurations and verify transformation plans
3. **Post-Migration Validation**: Ensure all migrated configurations pass strict validation
4. **Cross-Platform Validation**: Test validation and migration tools on macOS, Linux, Windows

---

## Success Metrics

### Reliability Metrics

- **Workflow Success Rate**: 99% (target) vs 50% (current)
- **Path Resolution Failures**: 0 per 100 workflow runs
- **Output Accessibility**: 100% of outputs findable in predicted locations

### Developer Experience Metrics

- **New Workflow Setup Time**: < 5 minutes (vs 30+ minutes current)
- **Debug Time Reduction**: 60% reduction in path-related debugging
- **Configuration Overhead**: Zero path configuration required

### System Performance Metrics

- **Output Directory Growth**: Controlled via automated retention policies
- **Symlink Reliability**: 100% success rate for latest links
- **Cross-Platform Compatibility**: 100% success on macOS, Linux, Windows

---

## Future Extensibility

### Planned Enhancements

1. **Smart Output Organization**: Automatic categorization by workflow type
2. **Cloud Storage Integration**: Direct upload to S3/GCS for CI/CD environments
3. **Report Aggregation**: Cross-workflow dashboard and trend analysis
4. **Security Scanning**: Automatic detection of sensitive data in outputs
5. **Retention Policies**: Configurable cleanup with compliance considerations

### Extension Points

```typescript
interface PathManagerPlugin {
  name: string;
  beforePathResolution?(context: PathContext): PathContext;
  afterPathCreation?(path: string, context: PathContext): void;
  customNamingConvention?(workflow: string, outputType: string): string;
}

// Example: Cloud Storage Plugin
class S3OutputPlugin implements PathManagerPlugin {
  name = "S3OutputPlugin";

  afterPathCreation(localPath: string, context: PathContext): void {
    if (process.env.CI) {
      this.uploadToS3(localPath, context.workflowName);
    }
  }
}
```

### Workflow Template System

```typescript
interface WorkflowTemplate {
  name: string;
  outputTypes: OutputType[];
  namingConvention: NamingConvention;
  retentionPolicy: RetentionPolicy;
}

// Pre-built templates for common workflow patterns
const WORKFLOW_TEMPLATES = {
  SECURITY_SCAN: new WorkflowTemplate({
    name: "security-scan",
    outputTypes: ["scan-results", "analysis", "remediation", "dashboard"],
    namingConvention: SECURITY_NAMING_CONVENTION,
    retentionPolicy: { days: 90, maxRuns: 50 },
  }),

  INTELLIGENCE_ANALYSIS: new WorkflowTemplate({
    name: "intelligence-analysis",
    outputTypes: ["raw-data", "insights", "recommendations", "report"],
    namingConvention: INTELLIGENCE_NAMING_CONVENTION,
    retentionPolicy: { days: 180, maxRuns: 100 },
  }),
};
```

---

## Implementation Timeline

### Week 1: Foundation

- **Days 1-2**: Core Universal Path Manager implementation
- **Days 3-4**: Enhanced Workflow Runner integration
- **Day 5**: Unit testing and basic integration testing

### Week 2: Migration and Optimization

- **Days 1-2**: Workflow YAML standardization
- **Days 3-4**: Batch configuration migration
- **Day 5**: End-to-end testing and documentation

### Week 3: Validation and Cleanup

- **Days 1-2**: Full workflow testing across all 12 workflows
- **Days 3-4**: Performance optimization and cleanup
- **Day 5**: Legacy code removal and final documentation

---

This implementation plan provides a robust foundation for current workflows while establishing extensible patterns for future development. The Universal Path Manager will eliminate the current reliability issues and provide a consistent, predictable foundation for all workflow development moving forward.
