# Workflow Test Execution Guide

## Overview

This guide provides step-by-step instructions for executing our comprehensive workflow test suite. The test framework validates that our Enhanced Workflow Runner workflows execute correctly and produce expected outputs.

## Quick Start

### Run All Tests

```bash
# Execute the complete test suite
./scripts/run-workflow-test-suite.sh
```

### Run Specific Test

```bash
# Run a single test case
./scripts/run-workflow-test-suite.sh --test trivy-clean
```

### Manual Test Execution

```bash
# Test a specific workflow manually
./scripts/test-workflow.sh workflows/trivy-quick-scan.yml my-test-name /path/to/target
```

## Test Suite Architecture

### Test Framework Components

#### 1. **Test Execution Script** (`scripts/test-workflow.sh`)

- Executes individual workflow tests
- Captures detailed execution logs
- Tracks file creation and modifications
- Measures performance metrics

#### 2. **Output Validation Script** (`scripts/validate-workflow-output.js`)

- Validates workflow outputs against specifications
- Checks file formats, sizes, and content
- Generates detailed validation reports

#### 3. **Test Suite Runner** (`scripts/run-workflow-test-suite.sh`)

- Orchestrates complete test execution
- Creates test repositories with different scenarios
- Generates comprehensive test reports
- Provides pass/fail determination

### Test Cases Included

#### Trivy Security Scan Tests

| Test Case     | Description                                   | Expected Outcome            |
| ------------- | --------------------------------------------- | --------------------------- |
| `trivy-clean` | Clean repository with minimal vulnerabilities | Low-risk security report    |
| `trivy-vuln`  | Repository with known vulnerabilities         | High-risk security findings |

#### Release Readiness Tests

| Test Case         | Description                          | Expected Outcome                           |
| ----------------- | ------------------------------------ | ------------------------------------------ |
| `release-clean`   | Stable repository with clean history | High readiness score                       |
| `release-feature` | Feature branch with large changes    | Lower readiness score, caution recommended |

#### Code Quality Tests

| Test Case            | Description                       | Expected Outcome            |
| -------------------- | --------------------------------- | --------------------------- |
| `quality-clean`      | Basic repository structure        | Moderate quality assessment |
| `quality-structured` | Well-organized project with tests | High quality score          |

## Test Execution Process

### Phase 1: Environment Setup

1. **Test Repository Creation**

   - Clean repository (minimal issues)
   - Vulnerable repository (security problems)
   - Feature branch (large changes)
   - Well-structured repository (high quality)

2. **Directory Structure Initialization**
   ```
   test-results/
   ├── suite-YYYYMMDD_HHMMSS/
   │   ├── trivy-clean/
   │   ├── trivy-vuln/
   │   ├── release-clean/
   │   └── ...
   └── test-suite/
       └── test-repos/
           ├── clean-repo/
           ├── vulnerable-repo/
           ├── feature-repo/
           └── quality-repo/
   ```

### Phase 2: Test Execution

1. **Pre-execution Snapshot**

   - File system state capture
   - Environment variable recording
   - Git repository status

2. **Workflow Execution**

   - Command execution with verbose logging
   - Real-time output capture
   - Error detection and handling

3. **Post-execution Analysis**
   - File creation verification
   - Output directory analysis
   - Performance metric collection

### Phase 3: Validation

1. **Output File Validation**

   - File existence verification
   - Format validation (JSON, Markdown, HTML)
   - Size range checking
   - Content structure analysis

2. **Quality Assessment**
   - AI-generated content relevance
   - Report completeness
   - Actionability of recommendations

## Expected Outputs by Workflow

### Trivy Quick Security Scan

#### Files Created:

- `trivy-critical.json` (100B - 500KB)
- `trivy-secrets.json` (50B - 100KB)
- `trivy-summary.txt` (100B - 50KB)
- `trivy-stats.txt` (50B - 5KB)
- `trivy-critical-analysis.md` (1KB - 100KB)

#### Validation Criteria:

- ✅ All JSON files contain valid JSON
- ✅ Analysis includes risk assessment
- ✅ Recommendations are actionable
- ✅ File sizes within expected ranges

### Release Readiness Intelligence

#### Files Created:

- `git-analysis.json` (1KB - 200KB)
- `ci_analysis/ci-metrics.json` (200B - 20KB)
- `deployment-readiness-assessment.md` (5KB - 200KB)
- `deployment-decision-summary.md` (2KB - 50KB)
- `release-readiness-dashboard.html` (10KB - 500KB)

#### Validation Criteria:

- ✅ Git analysis captures commit history
- ✅ Risk scoring algorithm applied correctly
- ✅ Deployment recommendation is clear
- ✅ HTML dashboard renders properly

### Code Quality Analysis

#### Files Created:

- `reports/architecture-analysis.md` (2KB - 200KB)
- `reports/test-coverage-analysis.md` (1KB - 100KB)
- `reports/performance-analysis.md` (1KB - 100KB)
- `reports/code-quality-report.md` (3KB - 150KB)

#### Validation Criteria:

- ✅ Architecture patterns identified
- ✅ Test coverage assessed accurately
- ✅ Performance recommendations provided
- ✅ Executive summary synthesizes findings

## Running Individual Test Components

### Test Single Workflow

```bash
# Basic execution
./scripts/test-workflow.sh workflows/trivy-quick-scan.yml test-run-1

# With custom target directory
./scripts/test-workflow.sh \
  workflows/release-readiness-intelligence.yml \
  release-test \
  /path/to/test/repository
```

### Validate Workflow Output

```bash
# Validate Trivy scan output
node scripts/validate-workflow-output.js \
  /path/to/output/directory \
  trivy-quick-scan

# Validate with report output
node scripts/validate-workflow-output.js \
  /path/to/output/directory \
  release-readiness-intelligence \
  validation-report.txt
```

### Create Test Repository

```bash
# Create clean test repository
mkdir test-clean-repo
cd test-clean-repo
git init
echo "console.log('Hello World');" > app.js
echo '{"name": "test-app", "version": "1.0.0"}' > package.json
git add . && git commit -m "Initial commit"

# Create vulnerable test repository
mkdir test-vuln-repo
cd test-vuln-repo
git init
echo '{"dependencies": {"lodash": "3.0.0"}}' > package.json
echo "password=secret123" > .env
git add . && git commit -m "Add vulnerable dependencies"
```

## Interpreting Test Results

### Test Status Codes

- **PASS**: ✅ Test executed successfully, all validations passed
- **EXECUTION_FAILED**: ❌ Workflow execution encountered errors
- **VALIDATION_FAILED**: ⚠️ Workflow executed but output validation failed
- **NO_OUTPUT**: 🔍 Workflow executed but no output directory found

### Success Criteria

- **File Creation**: All expected files are created in correct locations
- **Format Validation**: JSON files parse correctly, Markdown is well-formed
- **Size Validation**: File sizes within expected ranges (not empty, not excessive)
- **Content Quality**: AI-generated content is relevant and actionable

### Common Issues and Solutions

#### Issue: "Workflow file not found"

**Solution**: Ensure workflow path is correct relative to project root

```bash
# Use full path or relative from project root
./scripts/test-workflow.sh workflows/trivy-quick-scan.yml test-name
```

#### Issue: "Target directory not found"

**Solution**: Create test repository or use existing directory

```bash
# Create test repository first
mkdir test-repo && cd test-repo && git init
./scripts/test-workflow.sh workflow.yml test-name $PWD
```

#### Issue: "Output validation failed"

**Solution**: Check workflow logs for execution errors

```bash
# Review execution logs
cat test-results/latest-test-name/workflow-execution.log
cat test-results/latest-test-name/workflow-stderr.log
```

#### Issue: "File size out of range"

**Solution**: Adjust validation specifications or investigate workflow behavior

```bash
# Check actual file sizes
ls -la test-results/test-name_*/workflow-output/
```

## Performance Benchmarks

### Expected Execution Times

| Workflow          | Clean Repo | Complex Repo | Notes                            |
| ----------------- | ---------- | ------------ | -------------------------------- |
| Trivy Quick Scan  | 30-60s     | 60-120s      | Depends on vulnerability count   |
| Release Readiness | 15-30s     | 30-60s       | Git analysis scales with history |
| Code Quality      | 60-180s    | 180-300s     | AI analysis time varies          |

### Resource Usage

- **Memory**: Typically 100-500MB peak usage
- **Disk Space**: 10-100MB per test execution
- **Network**: Required for Trivy CVE database updates

## Troubleshooting Guide

### Debug Workflow Execution

```bash
# Run with maximum verbosity
npx tsx src/enhanced-workflow-runner.ts \
  --workflow workflows/trivy-quick-scan.yml \
  --output /tmp/debug-output \
  --verbose \
  --log-level debug \
  --show-commands true \
  --shell-logs all
```

### Check Environment Setup

```bash
# Verify dependencies
node --version
npx --version
git --version

# Check project structure
ls -la workflows/
ls -la scripts/
```

### Validate Test Framework

```bash
# Test the test framework itself
./scripts/test-workflow.sh --help
node scripts/validate-workflow-output.js
```

## Continuous Integration

### GitHub Actions Integration

```yaml
name: Workflow Tests
on: [push, pull_request]
jobs:
  test-workflows:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v2
      - name: Setup Node.js
        uses: actions/setup-node@v2
        with:
          node-version: "18"
      - name: Install dependencies
        run: npm install
      - name: Run workflow test suite
        run: ./scripts/run-workflow-test-suite.sh
        env:
          ANTHROPIC_API_KEY: ${{ secrets.ANTHROPIC_API_KEY }}
```

### Local CI Simulation

```bash
# Simulate CI environment
export CI=true
export ANTHROPIC_API_KEY="your-key-here"
./scripts/run-workflow-test-suite.sh
```

This comprehensive test execution guide ensures reliable validation of our Enhanced Workflow Runner across all critical workflows and scenarios.
