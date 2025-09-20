#!/usr/bin/env node

/**
 * Workflow Output Validation Utility
 * Validates that workflow outputs match expected patterns
 */

const fs = require("fs");
const path = require("path");

// Workflow output specifications
const WORKFLOW_SPECS = {
  "trivy-quick-scan": {
    name: "Trivy Quick Security Scan",
    primaryFiles: [
      {
        path: "trivy-critical.json",
        format: "json",
        minSize: 100,
        maxSize: 500000,
        required: true,
        description: "Critical and high severity vulnerabilities",
      },
      {
        path: "trivy-secrets.json",
        format: "json",
        minSize: 50,
        maxSize: 100000,
        required: true,
        description: "Secret scan results",
      },
      {
        path: "trivy-summary.txt",
        format: "text",
        minSize: 100,
        maxSize: 50000,
        required: true,
        description: "Human-readable vulnerability summary",
      },
      {
        path: "trivy-stats.txt",
        format: "text",
        minSize: 50,
        maxSize: 5000,
        required: true,
        description: "Scan statistics",
      },
    ],
    reportFiles: [
      {
        path: "trivy-critical-analysis.md",
        format: "markdown",
        minSize: 1000,
        maxSize: 100000,
        required: true,
        description: "AI analysis of security findings",
        reportPattern: "reports/trivy-quick-security-scan/*/",
      },
    ],
    logFiles: [
      {
        path: "run-log.log",
        format: "text",
        minSize: 10,
        maxSize: 10000,
        required: false,
        description: "Workflow execution log",
      },
    ],
  },
  "release-readiness-intelligence": {
    name: "Release Readiness Intelligence",
    primaryFiles: [
      {
        path: "git-analysis.json",
        format: "json",
        minSize: 1000,
        maxSize: 200000,
        required: true,
        description: "Git history and commit analysis",
      },
      {
        path: "ci_analysis/ci-metrics.json",
        format: "json",
        minSize: 200,
        maxSize: 20000,
        required: true,
        description: "CI/CD pipeline metrics",
      },
    ],
    reportFiles: [
      {
        path: "deployment-readiness-assessment.md",
        format: "markdown",
        minSize: 5000,
        maxSize: 200000,
        required: true,
        description: "Comprehensive risk assessment",
        reportPattern: "reports/release-readiness-intelligence/*/",
      },
      {
        path: "deployment-decision-summary.md",
        format: "markdown",
        minSize: 2000,
        maxSize: 50000,
        required: true,
        description: "Final deployment decision",
        reportPattern: "reports/release-readiness-intelligence/*/",
      },
      {
        path: "release-readiness-dashboard.html",
        format: "html",
        minSize: 10000,
        maxSize: 500000,
        required: false,
        description: "Interactive HTML dashboard",
        reportPattern: "reports/release-readiness-intelligence/*/",
      },
    ],
  },
  "code-quality": {
    name: "Code Quality Analysis",
    reportFiles: [
      {
        path: "architecture-analysis.md",
        format: "markdown",
        minSize: 2000,
        maxSize: 200000,
        required: true,
        description: "Architecture and design pattern analysis",
        reportPattern: "reports/code-quality/*/",
      },
      {
        path: "test-coverage-analysis.md",
        format: "markdown",
        minSize: 1000,
        maxSize: 100000,
        required: true,
        description: "Test coverage assessment",
        reportPattern: "reports/code-quality/*/",
      },
      {
        path: "performance-analysis.md",
        format: "markdown",
        minSize: 1000,
        maxSize: 100000,
        required: true,
        description: "Performance optimization review",
        reportPattern: "reports/code-quality/*/",
      },
      {
        path: "code-quality-report.md",
        format: "markdown",
        minSize: 3000,
        maxSize: 150000,
        required: true,
        description: "Executive quality summary",
        reportPattern: "reports/code-quality/*/",
      },
    ],
  },
};

// File format validators
const FORMAT_VALIDATORS = {
  json: (content) => {
    try {
      const parsed = JSON.parse(content);
      return { valid: true, data: parsed };
    } catch (error) {
      return { valid: false, error: error.message };
    }
  },

  markdown: (content) => {
    // Basic markdown validation - check for headers anywhere in the content
    const hasHeaders = /^#{1,6}\s/m.test(content);
    const hasContent = content.trim().length > 0;
    const hasMarkdownElements =
      hasHeaders || /\*\*[^*]+\*\*/.test(content) || /\*[^*]+\*/.test(content);
    return {
      valid: hasMarkdownElements && hasContent,
      data: { hasHeaders, hasContent },
    };
  },

  text: (content) => {
    return {
      valid: content.trim().length > 0,
      data: { length: content.length },
    };
  },

  html: (content) => {
    const hasHtmlStructure =
      /<html|<HTML/.test(content) ||
      /<head|<HEAD/.test(content) ||
      /<body|<BODY/.test(content);
    return { valid: hasHtmlStructure, data: { hasHtmlStructure } };
  },
};

/**
 * Find files matching a pattern in report directories
 * @param {string} basePath - Base path to search from
 * @param {string} pattern - Pattern like reports/workflow/star/
 * @param {string} filename - Filename to find
 * @returns {string|null} Full path to found file or null
 */
function findReportFile(basePath, pattern, filename) {
  const reportPattern = pattern.replace("*", "").replace(/\/$/, ""); // Remove wildcard and trailing slash

  // Reports are relative to current working directory, not the output directory
  const reportBasePath = path.join(process.cwd(), reportPattern);

  try {
    if (!fs.existsSync(reportBasePath)) {
      return null;
    }

    // Look for timestamped directories
    const subdirs = fs
      .readdirSync(reportBasePath, { withFileTypes: true })
      .filter((dirent) => dirent.isDirectory())
      .map((dirent) => dirent.name);

    // Check each subdirectory for the file
    for (const subdir of subdirs) {
      const filePath = path.join(reportBasePath, subdir, filename);
      if (fs.existsSync(filePath)) {
        return filePath;
      }
    }
  } catch (error) {
    // Ignore errors in finding report files
  }

  return null;
}

/**
 * Validate workflow output directory
 * @param {string} outputDir - Path to workflow output directory
 * @param {string} workflowType - Type of workflow (key in WORKFLOW_SPECS)
 * @returns {Object} Validation results
 */
function validateWorkflowOutput(outputDir, workflowType) {
  const spec = WORKFLOW_SPECS[workflowType];
  if (!spec) {
    return {
      success: false,
      error: `Unknown workflow type: ${workflowType}`,
      availableTypes: Object.keys(WORKFLOW_SPECS),
    };
  }

  // Collect all file specifications
  const allFiles = [
    ...(spec.primaryFiles || []),
    ...(spec.reportFiles || []),
    ...(spec.logFiles || []),
  ];

  const results = {
    workflowType,
    workflowName: spec.name,
    outputDir,
    timestamp: new Date().toISOString(),
    success: true,
    summary: {
      totalExpected: allFiles.length,
      foundRequired: 0,
      foundOptional: 0,
      missing: 0,
      errors: 0,
    },
    files: [],
    issues: [],
  };

  // Validate each expected file
  allFiles.forEach((fileSpec) => {
    let filePath;
    let actualPath = null;

    // Determine file location based on type
    if (fileSpec.reportPattern) {
      // Report file - search in report directories
      actualPath = findReportFile(
        outputDir,
        fileSpec.reportPattern,
        fileSpec.path,
      );
      filePath = actualPath || `${fileSpec.reportPattern}${fileSpec.path}`;
    } else {
      // Primary or log file - look in output directory
      filePath = path.join(outputDir, fileSpec.path);
      actualPath = fs.existsSync(filePath) ? filePath : null;
    }

    const fileResult = {
      path: fileSpec.path,
      description: fileSpec.description,
      required: fileSpec.required,
      found: false,
      valid: false,
      size: 0,
      actualPath: actualPath,
      location: fileSpec.reportPattern ? "reports" : "primary",
      issues: [],
    };

    // Check if file exists
    if (!actualPath) {
      fileResult.issues.push(`File not found: ${filePath}`);
      if (fileSpec.required) {
        results.summary.missing++;
        results.success = false;
      }
    } else {
      fileResult.found = true;
      const stats = fs.statSync(actualPath);
      fileResult.size = stats.size;

      // Validate file size
      if (fileSpec.minSize && stats.size < fileSpec.minSize) {
        fileResult.issues.push(
          `File too small: ${stats.size} bytes < ${fileSpec.minSize} bytes`,
        );
        results.success = false;
      }
      if (fileSpec.maxSize && stats.size > fileSpec.maxSize) {
        fileResult.issues.push(
          `File too large: ${stats.size} bytes > ${fileSpec.maxSize} bytes`,
        );
        results.success = false;
      }

      // Validate file format
      if (fileSpec.format && FORMAT_VALIDATORS[fileSpec.format]) {
        try {
          const content = fs.readFileSync(actualPath, "utf8");
          const validation = FORMAT_VALIDATORS[fileSpec.format](content);

          if (validation.valid) {
            fileResult.valid = true;
          } else {
            fileResult.issues.push(
              `Invalid ${fileSpec.format} format: ${validation.error || "Format validation failed"}`,
            );
            results.success = false;
          }
        } catch (error) {
          fileResult.issues.push(`Error reading file: ${error.message}`);
          results.success = false;
        }
      }

      // Update counters
      if (fileResult.issues.length === 0) {
        if (fileSpec.required) {
          results.summary.foundRequired++;
        } else {
          results.summary.foundOptional++;
        }
      } else {
        results.summary.errors++;
      }
    }

    results.files.push(fileResult);

    // Add issues to global issues list
    fileResult.issues.forEach((issue) => {
      results.issues.push({
        file: fileSpec.path,
        severity: fileSpec.required ? "error" : "warning",
        message: issue,
      });
    });
  });

  return results;
}

/**
 * Generate validation report
 * @param {Object} results - Validation results
 * @returns {string} Formatted report
 */
function generateReport(results) {
  const lines = [];

  lines.push("=".repeat(60));
  lines.push(`WORKFLOW OUTPUT VALIDATION REPORT`);
  lines.push("=".repeat(60));
  lines.push(`Workflow: ${results.workflowName} (${results.workflowType})`);
  lines.push(`Output Directory: ${results.outputDir}`);
  lines.push(`Validation Time: ${results.timestamp}`);
  lines.push(`Overall Status: ${results.success ? "✅ PASS" : "❌ FAIL"}`);
  lines.push("");

  // Summary
  lines.push("SUMMARY:");
  lines.push(`  Total Expected Files: ${results.summary.totalExpected}`);
  lines.push(`  Required Files Found: ${results.summary.foundRequired}`);
  lines.push(`  Optional Files Found: ${results.summary.foundOptional}`);
  lines.push(`  Missing Files: ${results.summary.missing}`);
  lines.push(`  Files with Errors: ${results.summary.errors}`);
  lines.push("");

  // File details
  lines.push("FILE VALIDATION DETAILS:");
  lines.push("-".repeat(40));

  results.files.forEach((file) => {
    const status = file.found && file.valid ? "✅" : file.found ? "⚠️" : "❌";
    const sizeStr = file.found ? ` (${file.size} bytes)` : "";
    const locationStr = file.location === "reports" ? " [reports]" : "";
    lines.push(`${status} ${file.path}${sizeStr}${locationStr}`);
    lines.push(`    ${file.description}`);

    if (file.actualPath && file.found) {
      lines.push(`    📁 ${file.actualPath}`);
    }

    if (file.issues.length > 0) {
      file.issues.forEach((issue) => {
        lines.push(`    ⚠️  ${issue}`);
      });
    }
    lines.push("");
  });

  // Issues summary
  if (results.issues.length > 0) {
    lines.push("ISSUES SUMMARY:");
    lines.push("-".repeat(40));

    const errors = results.issues.filter((i) => i.severity === "error");
    const warnings = results.issues.filter((i) => i.severity === "warning");

    if (errors.length > 0) {
      lines.push("ERRORS:");
      errors.forEach((issue) => {
        lines.push(`  ❌ ${issue.file}: ${issue.message}`);
      });
      lines.push("");
    }

    if (warnings.length > 0) {
      lines.push("WARNINGS:");
      warnings.forEach((issue) => {
        lines.push(`  ⚠️  ${issue.file}: ${issue.message}`);
      });
      lines.push("");
    }
  }

  lines.push("=".repeat(60));

  return lines.join("\n");
}

/**
 * Main execution function
 */
function main() {
  const args = process.argv.slice(2);

  if (args.length < 2) {
    console.log(
      "Usage: node validate-workflow-output.js <output-directory> <workflow-type>",
    );
    console.log("");
    console.log("Available workflow types:");
    Object.keys(WORKFLOW_SPECS).forEach((type) => {
      console.log(`  ${type}: ${WORKFLOW_SPECS[type].name}`);
    });
    process.exit(1);
  }

  const [outputDir, workflowType] = args;
  const outputFile = args[2]; // Optional output file

  // Validate inputs
  if (!fs.existsSync(outputDir)) {
    console.error(`❌ Error: Output directory not found: ${outputDir}`);
    process.exit(1);
  }

  if (!WORKFLOW_SPECS[workflowType]) {
    console.error(`❌ Error: Unknown workflow type: ${workflowType}`);
    console.error("Available types:", Object.keys(WORKFLOW_SPECS).join(", "));
    process.exit(1);
  }

  // Perform validation
  console.log(`🔍 Validating workflow output...`);
  console.log(`   Directory: ${outputDir}`);
  console.log(`   Workflow: ${workflowType}`);
  console.log("");

  const results = validateWorkflowOutput(outputDir, workflowType);
  const report = generateReport(results);

  // Output results
  console.log(report);

  // Save to file if specified
  if (outputFile) {
    fs.writeFileSync(outputFile, report);
    console.log(`\n📄 Report saved to: ${outputFile}`);
  }

  // Exit with appropriate code
  process.exit(results.success ? 0 : 1);
}

// Run if called directly
if (require.main === module) {
  main();
}

module.exports = {
  validateWorkflowOutput,
  generateReport,
  WORKFLOW_SPECS,
};
