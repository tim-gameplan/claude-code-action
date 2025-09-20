#!/usr/bin/env tsx

import { existsSync } from "fs";
import * as path from "path";
import {
  PathConfigurationValidator,
  ValidationResult,
} from "./path-validation.js";

/**
 * Pre-Migration Validation Tool
 *
 * Scans all workflow and batch configurations to identify issues
 * that must be resolved before migration to Universal Path Manager.
 */

interface ValidationOptions {
  workflow?: string;
  batch?: string;
  all?: boolean;
  verbose?: boolean;
  json?: boolean;
}

interface ValidationSummary {
  totalFiles: number;
  filesWithCriticalIssues: number;
  filesWithWarnings: number;
  totalCriticalIssues: number;
  totalWarnings: number;
  fileResults: FileValidationResult[];
}

interface FileValidationResult {
  filePath: string;
  type: "workflow" | "batch";
  result: ValidationResult;
}

class ConfigurationValidator {
  private validator = new PathConfigurationValidator();

  async validateAll(options: ValidationOptions): Promise<ValidationSummary> {
    const results: FileValidationResult[] = [];

    if (options.workflow) {
      // Validate specific workflow
      const result = await this.validateWorkflow(options.workflow);
      results.push(result);
    } else if (options.batch) {
      // Validate specific batch configuration
      const result = await this.validateBatch(options.batch);
      results.push(result);
    } else if (options.all) {
      // Validate all configurations
      const workflowResults = await this.validateAllWorkflows();
      const batchResults = await this.validateAllBatchConfigs();
      results.push(...workflowResults, ...batchResults);
    } else {
      throw new Error("Must specify --workflow, --batch, or --all");
    }

    return this.createSummary(results);
  }

  private async validateWorkflow(
    workflowPath: string,
  ): Promise<FileValidationResult> {
    const result = await this.validator.validateWorkflowFile(workflowPath);
    return {
      filePath: workflowPath,
      type: "workflow",
      result,
    };
  }

  private async validateBatch(
    batchPath: string,
  ): Promise<FileValidationResult> {
    const result = await this.validator.validateBatchConfiguration(batchPath);
    return {
      filePath: batchPath,
      type: "batch",
      result,
    };
  }

  private async validateAllWorkflows(): Promise<FileValidationResult[]> {
    const workflowsDir = path.resolve("workflows");
    const results: FileValidationResult[] = [];

    if (!existsSync(workflowsDir)) {
      console.warn(`⚠️  Workflows directory not found: ${workflowsDir}`);
      return results;
    }

    try {
      const fs = await import("fs/promises");
      const files = await fs.readdir(workflowsDir);
      const ymlFiles = files.filter(
        (file) => file.endsWith(".yml") || file.endsWith(".yaml"),
      );

      for (const file of ymlFiles) {
        const filePath = path.join(workflowsDir, file);
        const result = await this.validateWorkflow(filePath);
        results.push(result);
      }
    } catch (error) {
      console.error(`❌ Error reading workflows directory: ${error}`);
    }

    return results;
  }

  private async validateAllBatchConfigs(): Promise<FileValidationResult[]> {
    const configDir = path.resolve("config");
    const results: FileValidationResult[] = [];

    if (!existsSync(configDir)) {
      console.warn(`⚠️  Config directory not found: ${configDir}`);
      return results;
    }

    try {
      const fs = await import("fs/promises");
      const files = await fs.readdir(configDir);
      const batchFiles = files.filter(
        (file) => file.includes("batch") && file.endsWith(".json"),
      );

      for (const file of batchFiles) {
        const filePath = path.join(configDir, file);
        const result = await this.validateBatch(filePath);
        results.push(result);
      }
    } catch (error) {
      console.error(`❌ Error reading config directory: ${error}`);
    }

    return results;
  }

  private createSummary(results: FileValidationResult[]): ValidationSummary {
    const summary: ValidationSummary = {
      totalFiles: results.length,
      filesWithCriticalIssues: 0,
      filesWithWarnings: 0,
      totalCriticalIssues: 0,
      totalWarnings: 0,
      fileResults: results,
    };

    for (const result of results) {
      if (result.result.hasCriticalIssues()) {
        summary.filesWithCriticalIssues++;
        summary.totalCriticalIssues += result.result.issues.length;
      }
      if (result.result.hasWarnings()) {
        summary.filesWithWarnings++;
        summary.totalWarnings += result.result.warnings.length;
      }
    }

    return summary;
  }
}

/**
 * Format validation results for console output
 */
class ValidationReporter {
  static formatSummary(
    summary: ValidationSummary,
    options: ValidationOptions,
  ): void {
    if (options.json) {
      console.log(JSON.stringify(summary, null, 2));
      return;
    }

    console.log("\n📋 PATH CONFIGURATION VALIDATION RESULTS");
    console.log("==========================================\n");

    // Overall summary
    console.log(`📊 Summary:`);
    console.log(`   Files scanned: ${summary.totalFiles}`);
    console.log(
      `   Files with critical issues: ${summary.filesWithCriticalIssues}`,
    );
    console.log(`   Files with warnings: ${summary.filesWithWarnings}`);
    console.log(`   Total critical issues: ${summary.totalCriticalIssues}`);
    console.log(`   Total warnings: ${summary.totalWarnings}\n`);

    // Critical issues
    if (summary.totalCriticalIssues > 0) {
      console.log("❌ CRITICAL ISSUES FOUND (Must fix before migration):\n");

      summary.fileResults.forEach((fileResult) => {
        if (fileResult.result.hasCriticalIssues()) {
          console.log(`  ${fileResult.filePath}:`);
          fileResult.result.issues.forEach((issue) => {
            console.log(
              `    - ${issue.location || "Unknown location"}: ${issue.message}`,
            );
            if (issue.suggestion && options.verbose) {
              console.log(`      💡 Suggestion: ${issue.suggestion}`);
            }
          });
          console.log("");
        }
      });
    }

    // Warnings
    if (summary.totalWarnings > 0) {
      console.log("⚠️  WARNINGS (Recommended to address):\n");

      summary.fileResults.forEach((fileResult) => {
        if (fileResult.result.hasWarnings()) {
          console.log(`  ${fileResult.filePath}:`);
          fileResult.result.warnings.forEach((warning) => {
            console.log(
              `    - ${warning.location || "Unknown location"}: ${warning.message}`,
            );
            if (warning.suggestion && options.verbose) {
              console.log(`      💡 Suggestion: ${warning.suggestion}`);
            }
          });
          console.log("");
        }
      });
    }

    // Migration recommendation
    if (summary.totalCriticalIssues > 0) {
      console.log("🚨 MIGRATION BLOCKED");
      console.log(
        "Critical issues must be resolved before migration can proceed.\n",
      );
      console.log("Next steps:");
      console.log(
        "1. Fix critical issues manually or use automated migration tool",
      );
      console.log("2. Run validation again to confirm fixes");
      console.log("3. Proceed with migration when validation passes\n");
      console.log("Commands:");
      console.log(
        "  npx tsx src/utils/migrate-configurations.ts --dry-run --all",
      );
      console.log("  npx tsx src/utils/validate-configurations.ts --all");
    } else if (summary.totalWarnings > 0) {
      console.log("✅ MIGRATION READY (with warnings)");
      console.log(
        "No critical issues found. Warnings should be addressed but do not block migration.\n",
      );
      console.log("Run migration:");
      console.log(
        "  npx tsx src/utils/migrate-configurations.ts --dry-run --all",
      );
    } else {
      console.log("🎉 ALL CONFIGURATIONS VALID");
      console.log(
        "No issues found. Configurations are ready for Universal Path Manager.\n",
      );
    }
  }

  static formatFileResult(
    fileResult: FileValidationResult,
    verbose: boolean = false,
  ): void {
    const { filePath, result } = fileResult;

    console.log(`\n📄 ${filePath}`);
    console.log(`   Type: ${fileResult.type}`);
    console.log(
      `   Issues: ${result.issues.length} critical, ${result.warnings.length} warnings`,
    );

    if (result.hasCriticalIssues()) {
      console.log("\n   ❌ Critical Issues:");
      result.issues.forEach((issue) => {
        console.log(`      ${issue.code}: ${issue.message}`);
        if (issue.location) {
          console.log(`      Location: ${issue.location}`);
        }
        if (issue.suggestion && verbose) {
          console.log(`      Suggestion: ${issue.suggestion}`);
        }
      });
    }

    if (result.hasWarnings()) {
      console.log("\n   ⚠️  Warnings:");
      result.warnings.forEach((warning) => {
        console.log(`      ${warning.code}: ${warning.message}`);
        if (warning.location) {
          console.log(`      Location: ${warning.location}`);
        }
        if (warning.suggestion && verbose) {
          console.log(`      Suggestion: ${warning.suggestion}`);
        }
      });
    }

    if (!result.hasCriticalIssues() && !result.hasWarnings()) {
      console.log("   ✅ No issues found");
    }
  }
}

/**
 * Parse command line arguments
 */
function parseArgs(): ValidationOptions {
  const args = process.argv.slice(2);
  const options: ValidationOptions = {};

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];

    switch (arg) {
      case "--workflow":
      case "-w":
        options.workflow = args[++i];
        break;
      case "--batch":
      case "-b":
        options.batch = args[++i];
        break;
      case "--all":
      case "-a":
        options.all = true;
        break;
      case "--verbose":
      case "-v":
        options.verbose = true;
        break;
      case "--json":
      case "-j":
        options.json = true;
        break;
      case "--help":
      case "-h":
        showHelp();
        process.exit(0);
        break;
      default:
        if (!arg?.startsWith("-")) {
          // Assume it's a workflow file if no flag specified
          options.workflow = arg;
        }
        break;
    }
  }

  return options;
}

/**
 * Show help message
 */
function showHelp(): void {
  console.log(`
🔍 Configuration Validation Tool
================================

Validates workflow and batch configurations for Universal Path Manager compatibility.

Usage:
  npx tsx src/utils/validate-configurations.ts [options]

Options:
  -w, --workflow <file>   Validate specific workflow file
  -b, --batch <file>      Validate specific batch configuration file
  -a, --all              Validate all workflows and batch configurations
  -v, --verbose          Show detailed suggestions for each issue
  -j, --json             Output results in JSON format
  -h, --help             Show this help

Examples:
  # Validate all configurations
  npx tsx src/utils/validate-configurations.ts --all

  # Validate specific workflow
  npx tsx src/utils/validate-configurations.ts --workflow workflows/trivy-security-scan.yml

  # Validate specific batch config with verbose output
  npx tsx src/utils/validate-configurations.ts --batch config/batch-all-niprgpt.json --verbose

  # Output results as JSON
  npx tsx src/utils/validate-configurations.ts --all --json

Validation Categories:
  CRITICAL: Blocks migration - must be fixed manually
  WARNING:  Should be addressed but doesn't block migration
  INFO:     Informational suggestions for improvement
`);
}

/**
 * Main execution
 */
async function main(): Promise<void> {
  try {
    const options = parseArgs();

    if (!options.workflow && !options.batch && !options.all) {
      console.error("❌ Must specify --workflow, --batch, or --all");
      console.error("Use --help for usage information");
      process.exit(1);
    }

    const validator = new ConfigurationValidator();
    const summary = await validator.validateAll(options);

    ValidationReporter.formatSummary(summary, options);

    // Exit with error code if critical issues found
    if (summary.totalCriticalIssues > 0) {
      process.exit(1);
    }
  } catch (error) {
    console.error(`❌ Validation failed: ${error}`);
    process.exit(1);
  }
}

// Run if this file is executed directly
if (require.main === module) {
  main();
}

export { ConfigurationValidator, ValidationReporter };

export type { ValidationOptions, ValidationSummary, FileValidationResult };
