# Workflow Test Plan & File Tracking Analysis

## Executive Summary

This document provides a comprehensive test plan for validating our Enhanced Workflow Runner workflows. It includes file dependency mapping, output tracking, and validation methodology to ensure workflows execute correctly and produce expected results.

## Top Priority Workflows for Testing

Based on complexity, business impact, and usage patterns, we've identified these workflows for comprehensive testing:

### 1. **Trivy Quick Security Scan** (`trivy-quick-scan.yml`)

- **Complexity**: Medium
- **Business Impact**: High (Security)
- **Usage**: Frequent
- **Test Priority**: 🔴 Critical

### 2. **Release Readiness Intelligence** (`release-readiness-intelligence.yml`)

- **Complexity**: High
- **Business Impact**: Critical (Deployment Safety)
- **Usage**: Pre-deployment
- **Test Priority**: 🔴 Critical

### 3. **Code Quality Analysis** (`code-quality.yml`)

- **Complexity**: Medium
- **Business Impact**: High (Maintainability)
- **Usage**: Regular
- **Test Priority**: 🟡 High

### 4. **Multi-Scanner Security Audit** (`multi-scanner-security-audit.yml`)

- **Complexity**: High
- **Business Impact**: High (Comprehensive Security)
- **Usage**: Periodic
- **Test Priority**: 🟡 High

### 5. **Technical Debt Intelligence Enhanced** (`technical-debt-intelligence-enhanced.yml`)

- **Complexity**: High
- **Business Impact**: Medium (Long-term Health)
- **Usage**: Monthly
- **Test Priority**: 🟢 Medium

## File Dependency & Output Analysis

### Trivy Quick Security Scan

#### Input Dependencies

- **Target Directory**: Current working directory (source code)
- **External Dependencies**:
  - Trivy binary (auto-installed if missing)
  - Internet connection for CVE database updates

#### Output Files Created

| File                         | Location                | Format   | Purpose                       |
| ---------------------------- | ----------------------- | -------- | ----------------------------- |
| `trivy-critical.json`        | `$WORKFLOW_OUTPUT_DIR/` | JSON     | Critical/High vulnerabilities |
| `trivy-secrets.json`         | `$WORKFLOW_OUTPUT_DIR/` | JSON     | Secret scan results           |
| `trivy-summary.txt`          | `$WORKFLOW_OUTPUT_DIR/` | Text     | Human-readable summary        |
| `trivy-stats.txt`            | `$WORKFLOW_OUTPUT_DIR/` | Text     | Scan statistics               |
| `trivy-critical-analysis.md` | `$WORKFLOW_OUTPUT_DIR/` | Markdown | AI analysis report            |

#### File Processing Chain

1. **Shell Step**: `trivy_quick_scan` → Creates JSON/text files
2. **Claude Step**: `analyze_critical_findings` → Reads JSON files → Creates analysis report

#### Expected File Sizes

- `trivy-critical.json`: 1KB - 500KB (depends on vulnerabilities found)
- `trivy-secrets.json`: 1KB - 100KB (depends on secrets found)
- `trivy-summary.txt`: 1KB - 50KB (human-readable format)
- `trivy-critical-analysis.md`: 5KB - 50KB (AI analysis)

### Release Readiness Intelligence

#### Input Dependencies

- **Git Repository**: `.git/` directory with commit history
- **CI/CD Files**: `.github/workflows/`, `package.json`, etc.
- **Project Structure**: Source code for analysis

#### Output Files Created

| File                                 | Location                            | Format   | Purpose                       |
| ------------------------------------ | ----------------------------------- | -------- | ----------------------------- |
| `git-analysis.json`                  | `$WORKFLOW_OUTPUT_DIR/`             | JSON     | Git history analysis          |
| `ci-metrics.json`                    | `$WORKFLOW_OUTPUT_DIR/ci_analysis/` | JSON     | CI/CD pipeline metrics        |
| `deployment-readiness-assessment.md` | `$WORKFLOW_OUTPUT_DIR/`             | Markdown | Comprehensive risk assessment |
| `deployment-decision-summary.md`     | `$WORKFLOW_OUTPUT_DIR/`             | Markdown | Final deployment decision     |
| `release-readiness-dashboard.html`   | `$WORKFLOW_OUTPUT_DIR/`             | HTML     | Interactive dashboard         |

#### File Processing Chain

1. **Shell Step**: `analyze_git_history` → Creates `git-analysis.json`
2. **Shell Step**: `analyze_ci_cd_metrics` → Creates `ci-metrics.json`
3. **Claude Step**: `calculate_readiness_score` → Reads both JSON files → Creates assessment report
4. **Claude Step**: `generate_deployment_decision` → Reads assessment → Creates decision summary
5. **Shell Step**: `generate_html_dashboard` → Converts reports to HTML dashboard

#### Expected File Sizes

- `git-analysis.json`: 5KB - 100KB (depends on repo history)
- `ci-metrics.json`: 1KB - 10KB (CI/CD configuration)
- `deployment-readiness-assessment.md`: 10KB - 100KB (comprehensive analysis)
- `deployment-decision-summary.md`: 5KB - 25KB (decision summary)
- `release-readiness-dashboard.html`: 50KB - 200KB (styled HTML report)

### Code Quality Analysis

#### Input Dependencies

- **Source Code**: All project files for analysis
- **Test Files**: Test directories and configuration
- **Project Configuration**: `package.json`, build files, etc.

#### Output Files Created

| File                        | Location   | Format   | Purpose                         |
| --------------------------- | ---------- | -------- | ------------------------------- |
| `architecture-analysis.md`  | `reports/` | Markdown | Architecture review             |
| `test-coverage-analysis.md` | `reports/` | Markdown | Test coverage assessment        |
| `performance-analysis.md`   | `reports/` | Markdown | Performance optimization review |
| `code-quality-report.md`    | `reports/` | Markdown | Executive summary report        |

#### File Processing Chain

1. **Claude Step**: `architecture_analysis` → Creates architecture report
2. **Claude Step**: `test_coverage_analysis` → Creates test coverage report
3. **Claude Step**: `performance_review` → Creates performance report
4. **Claude Step**: `quality_summary` → Reads all 3 reports → Creates comprehensive summary

#### Expected File Sizes

- `architecture-analysis.md`: 10KB - 100KB (detailed technical analysis)
- `test-coverage-analysis.md`: 5KB - 50KB (test assessment)
- `performance-analysis.md`: 5KB - 50KB (performance review)
- `code-quality-report.md`: 10KB - 75KB (executive summary)

## Test Methodology

### Phase 1: Pre-Test Setup

1. **Environment Preparation**

   - Create clean test directory structure
   - Set up test repositories with known characteristics
   - Configure logging for detailed tracking

2. **Baseline Establishment**
   - Document expected file patterns
   - Create reference outputs for comparison
   - Set up file size and content validation rules

### Phase 2: Test Execution

1. **Workflow Execution**

   - Run each workflow with verbose logging
   - Capture all file operations and timings
   - Monitor resource usage and errors

2. **Real-time Monitoring**
   - Track file creation in real-time
   - Validate intermediate outputs
   - Monitor workflow progress and step completion

### Phase 3: Validation & Analysis

1. **File Verification**

   - Confirm all expected files were created
   - Validate file sizes within expected ranges
   - Check file formats and content structure

2. **Content Quality Assessment**

   - Verify file content meets specifications
   - Check for proper data flow between steps
   - Validate AI-generated content quality

3. **Performance Analysis**
   - Measure execution times per step
   - Analyze resource utilization
   - Identify bottlenecks and optimization opportunities

## Test Cases

### Test Case 1: Trivy Quick Scan - Clean Repository

**Objective**: Validate workflow on repository with minimal security issues

**Setup**:

```bash
# Create test repository
mkdir test-clean-repo
cd test-clean-repo
git init
echo "console.log('Hello World');" > app.js
git add . && git commit -m "Initial commit"
```

**Expected Results**:

- `trivy-critical.json`: Small file (< 5KB) with minimal findings
- `trivy-secrets.json`: Small file (< 2KB) with no secrets
- `trivy-summary.txt`: Clean summary report
- `trivy-critical-analysis.md`: Analysis indicating low risk

**Validation**:

- [ ] All 5 output files created
- [ ] File sizes within expected ranges
- [ ] JSON files contain valid JSON structure
- [ ] Analysis correctly identifies low risk level

### Test Case 2: Trivy Quick Scan - Vulnerable Repository

**Objective**: Validate workflow on repository with known vulnerabilities

**Setup**:

```bash
# Create test repository with vulnerabilities
mkdir test-vuln-repo
cd test-vuln-repo
git init
# Add package.json with known vulnerable dependencies
echo '{"dependencies": {"lodash": "3.0.0"}}' > package.json
echo "const _ = require('lodash');" > app.js
git add . && git commit -m "Add vulnerable dependencies"
```

**Expected Results**:

- `trivy-critical.json`: Larger file (10KB+) with vulnerability findings
- `trivy-secrets.json`: Small file with no secrets
- `trivy-summary.txt`: Summary showing vulnerabilities
- `trivy-critical-analysis.md`: Analysis identifying critical issues

**Validation**:

- [ ] All output files created successfully
- [ ] Critical vulnerabilities detected in JSON
- [ ] Analysis provides actionable recommendations
- [ ] Risk level correctly assessed as high

### Test Case 3: Release Readiness - Feature Branch

**Objective**: Test deployment readiness analysis on feature branch

**Setup**:

```bash
# Create test repository with feature branch
mkdir test-feature-repo
cd test-feature-repo
git init
# Create main branch with history
echo "Initial code" > main.js
git add . && git commit -m "Initial commit"
# Create feature branch with significant changes
git checkout -b feature/new-api
echo "New API code with many changes" > api.js
# Simulate large change (>200 lines)
for i in {1..250}; do echo "// Line $i of new code" >> api.js; done
git add . && git commit -m "feat: add new API with extensive functionality"
```

**Expected Results**:

- `git-analysis.json`: Comprehensive git history data
- `ci-metrics.json`: CI/CD configuration analysis
- Risk score should be lower due to large changes and new feature

**Validation**:

- [ ] Git analysis captures commit patterns correctly
- [ ] Change risk assessment identifies large modification
- [ ] Deployment recommendation reflects appropriate caution
- [ ] HTML dashboard renders correctly

### Test Case 4: Code Quality - Well-Structured Project

**Objective**: Validate code quality analysis on well-organized codebase

**Setup**:

```bash
# Create well-structured test project
mkdir test-quality-repo
cd test-quality-repo
git init
mkdir -p src/ test/ docs/
echo "// Well documented main module" > src/main.js
echo "// Comprehensive test suite" > test/main.test.js
echo "# Project Documentation" > docs/README.md
echo '{"scripts": {"test": "jest"}}' > package.json
git add . && git commit -m "Create well-structured project"
```

**Expected Results**:

- High architecture quality score
- Good test coverage assessment
- Positive performance outlook
- Overall quality score 7+

**Validation**:

- [ ] Architecture analysis identifies good patterns
- [ ] Test coverage analysis recognizes test structure
- [ ] Quality score reflects project organization
- [ ] Recommendations are appropriate for well-structured code

## File Tracking Implementation

### Automated File Monitoring

```bash
# Create file tracking script
#!/bin/bash
WORKFLOW_DIR="$1"
TEST_OUTPUT_DIR="$2"

# Pre-execution snapshot
find "$WORKFLOW_DIR" -type f > "$TEST_OUTPUT_DIR/files-before.txt"

# Execute workflow with monitoring
npx tsx src/enhanced-workflow-runner.ts \
  --workflow "$WORKFLOW_DIR" \
  --output "$TEST_OUTPUT_DIR" \
  --verbose \
  --log-file "$TEST_OUTPUT_DIR/execution.log"

# Post-execution snapshot
find "$TEST_OUTPUT_DIR" -type f > "$TEST_OUTPUT_DIR/files-after.txt"

# Generate file diff report
comm -13 "$TEST_OUTPUT_DIR/files-before.txt" "$TEST_OUTPUT_DIR/files-after.txt" > "$TEST_OUTPUT_DIR/files-created.txt"
```

### Validation Scripts

```javascript
// File validation utility
const fs = require("fs");
const path = require("path");

function validateWorkflowOutput(outputDir, expectedFiles) {
  const results = {
    success: true,
    missing: [],
    unexpected: [],
    sizeIssues: [],
    formatIssues: [],
  };

  // Check for expected files
  expectedFiles.forEach((file) => {
    const filePath = path.join(outputDir, file.path);
    if (!fs.existsSync(filePath)) {
      results.missing.push(file.path);
      results.success = false;
    } else {
      // Validate file size
      const stats = fs.statSync(filePath);
      if (file.minSize && stats.size < file.minSize) {
        results.sizeIssues.push({
          file: file.path,
          actual: stats.size,
          expected: `>=${file.minSize}`,
        });
        results.success = false;
      }
      if (file.maxSize && stats.size > file.maxSize) {
        results.sizeIssues.push({
          file: file.path,
          actual: stats.size,
          expected: `<=${file.maxSize}`,
        });
        results.success = false;
      }

      // Validate file format
      if (file.format === "json") {
        try {
          JSON.parse(fs.readFileSync(filePath, "utf8"));
        } catch (e) {
          results.formatIssues.push({ file: file.path, error: "Invalid JSON" });
          results.success = false;
        }
      }
    }
  });

  return results;
}
```

## Success Criteria

### File Creation Success

- [ ] **100% File Creation**: All expected files are created
- [ ] **Correct Locations**: Files are saved in specified directories
- [ ] **Valid Formats**: JSON files parse correctly, Markdown is well-formed
- [ ] **Appropriate Sizes**: File sizes within expected ranges

### Content Quality Success

- [ ] **Data Flow**: Information correctly passes between workflow steps
- [ ] **AI Quality**: Claude-generated content is relevant and actionable
- [ ] **Accuracy**: Analysis conclusions match input data characteristics
- [ ] **Completeness**: All required sections present in reports

### Performance Success

- [ ] **Execution Time**: Workflows complete within expected timeframes
- [ ] **Resource Usage**: Memory and CPU usage within reasonable limits
- [ ] **Error Handling**: Graceful handling of missing inputs or failures
- [ ] **Logging Quality**: Comprehensive logs for debugging and analysis

## Next Steps

1. **Implementation**: Create automated test scripts and validation utilities
2. **Execution**: Run comprehensive test suite on all priority workflows
3. **Analysis**: Compare actual results with expected patterns
4. **Optimization**: Identify and resolve any issues or performance bottlenecks
5. **Documentation**: Update workflow documentation based on test findings

This test plan provides the foundation for ensuring our Enhanced Workflow Runner operates reliably and produces consistent, high-quality outputs across all critical workflows.
