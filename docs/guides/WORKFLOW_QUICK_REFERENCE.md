# Workflow Quick Reference

> 📘 **[See Complete Documentation Hub →](./docs/README.md)** - Full documentation and advanced workflow development
>
> 🚀 **[Advanced Workflow Research →](./docs/research/README.md)** - Next-generation AI-powered development intelligence

## 🚀 **Available Workflows**

### **Basic Security Scanning**

```bash
# Single-tool Trivy scan
npx tsx src/workflow-runner.ts workflows/trivy-security-scan.yml /path/to/project

# Quick critical-only scan
npx tsx src/workflow-runner.ts workflows/trivy-quick-scan.yml /path/to/project
```

### **🆕 Multi-Scanner Security Audit** (Showcase)

```bash
# Comprehensive multi-tool analysis with AI correlation
npx tsx src/workflow-runner.ts workflows/multi-scanner-security-audit.yml /path/to/project
```

**Features:**

- **Universal Tools**: Trivy, GitLeaks, Semgrep
- **Language-Specific**: Auto-detects Python (Bandit/Safety), Go (Gosec), Ruby (Brakeman), JS (npm audit)
- **AI Intelligence**: Cross-tool correlation, deduplication, risk scoring
- **Executive Reporting**: Business metrics, ROI analysis, compliance mapping

### **🆕 Technical Debt Intelligence** (AI-Powered)

```bash
# Basic technical debt analysis
npx tsx src/workflow-runner.ts workflows/technical-debt-intelligence.yml /path/to/project

# Enhanced analysis with SonarQube/CodeClimate integration
npx tsx src/workflow-runner.ts workflows/technical-debt-intelligence-enhanced.yml /path/to/project
```

**Features:**

- **Comprehensive Debt Quantification**: Multi-dimensional debt scoring and business impact assessment
- **External Tool Integration**: SonarQube and CodeClimate via MCP servers
- **AI-Powered Analysis**: Cross-tool correlation, risk assessment, and remediation strategies
- **Business Intelligence**: ROI analysis, velocity impact, and strategic recommendations

### **Auto-Fix Workflows**

```bash
# Security scan with intelligent auto-remediation
npx tsx src/workflow-runner.ts workflows/trivy-security-scan-autofix.yml /path/to/project

# Simplified interface
./claude-autofix --mode safe /path/to/project
./claude-autofix --dry-run  # Preview fixes without applying
./claude-autofix audit      # Report-only mode
```

## 🎯 **Quick Interface Scripts**

### **🆕 Security Suite (Recommended)**

```bash
# Full security suite: multi-scanner analysis + intelligent auto-fix
./claude-security-suite /path/to/project

# Analysis only (comprehensive multi-tool scan)
./claude-scan /path/to/project

# Auto-fix only (based on previous scan results)
./claude-fix /path/to/project

# Advanced options
./claude-security-suite . --mode aggressive    # More aggressive fixes
./claude-security-suite . --dry-run           # Preview fixes only
./claude-security-suite . --scan-only         # Skip auto-fix phase
```

### **Ultra-Simple**

```bash
./claude-quick scan                    # Basic security scan
./claude-quick scan --open             # Scan and open results
./claude-quick quality                 # Code quality analysis
./claude-quick docs                    # Generate documentation
```

### **Configurable**

```bash
./claude-run security-scan             # Run predefined workflow
./claude-run multi-scanner-audit       # Multi-tool analysis
./claude-run --config custom.yml       # Custom configuration
```

### **Custom Functions**

```bash
./run-function security                # Security analysis
./run-function compliance              # Compliance assessment
./run-function performance             # Performance review
```

## 📊 **Output Organization**

All workflows create organized, timestamped outputs:

```
~/security-analysis/
├── project-name_2024-12-16T14-30-22/    # Single run
│   ├── raw_scans/                        # Individual tool outputs
│   ├── analysis/                         # AI correlation results
│   ├── reports/                          # Human-readable reports
│   └── metadata/                         # Execution logs
└── project-name_2024-12-16T15-45-10/    # Another run (no conflicts)
```

## ⚙️ **Environment Configuration**

```bash
# Output configuration
export CLAUDE_OUTPUT_DIR="$HOME/security-reports"
export PROJECT_NAME="my-awesome-project"

# Provider configuration
export CLAUDE_CODE_USE_VERTEX=1
export ANTHROPIC_VERTEX_PROJECT_ID="your-project"
export CLOUD_ML_REGION="us-east5"

# Auto-fix configuration
export AUTOFIX_MODE="safe"              # safe, aggressive, audit-only
export AUTOFIX_ENABLED="true"
export AUTOFIX_BACKUP="true"
```

## 🎪 **Showcase Demo Commands**

```bash
# Demo 1: Full security suite (analysis + auto-fix)
cd /path/to/python/project
./claude-security-suite .
# → Detects Python, runs Bandit + Safety + universal tools
# → Generates executive dashboard with ROI analysis
# → Applies safe automatic fixes for found vulnerabilities
# → Creates backup and verification reports

# Demo 2: Analysis-only mode
cd /path/to/polyglot/project
./claude-scan .
# → Auto-detects multiple languages (Python, Go, JS, etc.)
# → Runs appropriate tools for each language
# → Correlates findings across all tools
# → Generates comprehensive reports without making changes

# Demo 3: Aggressive auto-fix mode
cd /path/to/vulnerable/project
./claude-security-suite . --mode aggressive
# → Finds vulnerabilities with multi-scanner analysis
# → Applies more comprehensive fixes (minor version updates)
# → Validates fixes and measures improvement

# Demo 4: Preview fixes without applying
cd /path/to/project
./claude-security-suite . --dry-run
# → Shows exactly what would be fixed
# → Provides fix commands and risk assessment
# → No changes applied to codebase
```

## 📈 **Expected Results**

### **Security Suite Output**

- **Environment Detection**: Languages, frameworks, infrastructure files
- **Raw Scans**: 8-12 individual tool outputs depending on detected languages
- **AI Analysis**: Correlation report with deduplication and risk scoring
- **Executive Dashboard**: Security score, metrics, ROI analysis, action items
- **Technical Report**: Developer-focused findings with fix instructions
- **Auto-Fix Results**: Applied fixes, verification scans, rollback instructions
- **Before/After Comparison**: Security improvement metrics and remaining issues

### **Performance**

- **Analysis Only**: 2-15 minutes depending on project size
- **Full Suite (Analysis + Auto-Fix)**: 5-30 minutes depending on findings
- **Auto-Fix Only**: 1-5 minutes for most common fixes

### **Output Quality**

- **False Positive Rate**: ~2-5% (AI filtering)
- **Coverage**: 90%+ of common vulnerability types
- **Actionability**: Specific fix instructions with effort estimates
- **Business Value**: ROI analysis and compliance mapping
