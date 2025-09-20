#!/usr/bin/env tsx

import { readFile, writeFile } from "fs/promises";
import { existsSync } from "fs";
import * as path from "path";
import { PathConfigurationValidator } from "./path-validation.js";

/**
 * Configuration Migration Tool
 *
 * Transforms legacy workflow and batch configurations to be compatible
 * with Universal Path Manager. NO FALLBACKS - explicit migration or failure.
 */

interface MigrationOptions {
  dryRun?: boolean;
  verbose?: boolean;
  workflow?: string;
  batch?: string;
  all?: boolean;
  force?: boolean;
}

interface Transformation {
  description: string;
  before: string;
  after: string;
  lineNumber?: number;
}

interface MigrationResult {
  filePath: string;
  transformations: Transformation[];
  warnings: string[];
  success: boolean;
  migratedContent?: string;
}

class MigrationError extends Error {
  constructor(
    message: string,
    public issues: any[],
  ) {
    super(message);
    this.name = "MigrationError";
  }
}

/**
 * Path Configuration Migrator
 */
export class PathConfigurationMigrator {
  private validator = new PathConfigurationValidator();

  /**
   * Migrate workflow YAML file
   */
  async migrateWorkflow(
    workflowPath: string,
    options: MigrationOptions,
  ): Promise<MigrationResult> {
    // NO FALLBACKS - explicit migration or failure
    const validation = await this.validator.validateWorkflowFile(workflowPath);

    if (validation.hasCriticalIssues()) {
      throw new MigrationError(
        `Cannot migrate ${workflowPath}: Critical issues must be resolved manually`,
        validation.issues,
      );
    }

    const content = await readFile(workflowPath, "utf-8");
    const transformations = this.planWorkflowTransformations(
      content,
      workflowPath,
    );

    if (options.verbose) {
      console.log(
        `🔧 Planning ${transformations.length} transformations for ${workflowPath}:`,
      );
      transformations.forEach((t) => {
        console.log(`  - ${t.description}`);
        console.log(`    Before: ${t.before}`);
        console.log(`    After:  ${t.after}`);
      });
    }

    let migratedContent = content;
    if (!options.dryRun) {
      migratedContent = this.applyTransformations(content, transformations);
      await writeFile(workflowPath, migratedContent, "utf-8");
      console.log(`✅ Migrated: ${workflowPath}`);
    } else {
      migratedContent = this.applyTransformations(content, transformations);
      console.log(`📋 Dry-run completed for: ${workflowPath}`);
    }

    return {
      filePath: workflowPath,
      transformations,
      warnings: validation.warnings.map((w) => w.message),
      success: true,
      migratedContent,
    };
  }

  /**
   * Migrate batch configuration JSON file
   */
  async migrateBatchConfig(
    batchPath: string,
    options: MigrationOptions,
  ): Promise<MigrationResult> {
    const validation =
      await this.validator.validateBatchConfiguration(batchPath);

    if (validation.hasCriticalIssues()) {
      throw new MigrationError(
        `Cannot migrate ${batchPath}: Critical issues must be resolved manually`,
        validation.issues,
      );
    }

    const content = await readFile(batchPath, "utf-8");
    const config = JSON.parse(content);
    const transformations = this.planBatchTransformations(config, batchPath);

    if (options.verbose) {
      console.log(
        `🔧 Planning ${transformations.length} transformations for ${batchPath}:`,
      );
      transformations.forEach((t) => {
        console.log(`  - ${t.description}`);
        console.log(`    Before: ${t.before}`);
        console.log(`    After:  ${t.after}`);
      });
    }

    let migratedContent = content;
    if (!options.dryRun) {
      const migratedConfig = this.applyBatchTransformations(
        config,
        transformations,
      );
      migratedContent = JSON.stringify(migratedConfig, null, 2);
      await writeFile(batchPath, migratedContent, "utf-8");
      console.log(`✅ Migrated: ${batchPath}`);
    } else {
      const migratedConfig = this.applyBatchTransformations(
        config,
        transformations,
      );
      migratedContent = JSON.stringify(migratedConfig, null, 2);
      console.log(`📋 Dry-run completed for: ${batchPath}`);
    }

    return {
      filePath: batchPath,
      transformations,
      warnings: validation.warnings.map((w) => w.message),
      success: true,
      migratedContent,
    };
  }

  /**
   * Plan transformations for workflow file
   */
  private planWorkflowTransformations(
    content: string,
    _filePath: string,
  ): Transformation[] {
    const transformations: Transformation[] = [];
    const lines = content.split("\n");

    lines.forEach((line, index) => {
      const lineNumber = index + 1;

      // Transform legacy environment variable patterns
      if (line.includes("$OUTPUT_DIR") || line.includes("${OUTPUT_DIR}")) {
        transformations.push({
          description: "Replace legacy $OUTPUT_DIR with $WORKFLOW_OUTPUT_DIR",
          before: line.trim(),
          after: line
            .replace(/\$\{?OUTPUT_DIR\}?/g, "$WORKFLOW_OUTPUT_DIR")
            .trim(),
          lineNumber,
        });
      }

      if (
        line.includes("$CLAUDE_OUTPUT_DIR") ||
        line.includes("${CLAUDE_OUTPUT_DIR}")
      ) {
        transformations.push({
          description:
            "Replace legacy $CLAUDE_OUTPUT_DIR with $WORKFLOW_OUTPUT_DIR",
          before: line.trim(),
          after: line
            .replace(/\$\{?CLAUDE_OUTPUT_DIR\}?/g, "$WORKFLOW_OUTPUT_DIR")
            .trim(),
          lineNumber,
        });
      }

      // Remove complex path logic
      if (line.includes('if [ -z "$OUTPUT_DIR" ]')) {
        transformations.push({
          description: "Remove complex path resolution logic",
          before: line.trim(),
          after: "# Path is automatically managed by Universal Path Manager",
          lineNumber,
        });
      }

      // Remove hardcoded fallback directories
      if (
        line.includes("${HOME}/security-analysis") ||
        line.includes("~/security-analysis")
      ) {
        transformations.push({
          description: "Remove hardcoded fallback directory",
          before: line.trim(),
          after: "# Output directory is automatically managed",
          lineNumber,
        });
      }

      // Remove symlink creation patterns
      if (line.includes("ln -sf")) {
        transformations.push({
          description: "Remove manual symlink creation",
          before: line.trim(),
          after:
            "# Latest links are automatically managed by Universal Path Manager",
          lineNumber,
        });
      }

      // Update timestamp generation
      if (line.includes("$(date +%Y%m%d_%H%M%S)")) {
        transformations.push({
          description: "Use Universal Path Manager timestamp format",
          before: line.trim(),
          after: line
            .replace(/\$\(date \+%Y%m%d_%H%M%S\)/g, "$WORKFLOW_TIMESTAMP")
            .trim(),
          lineNumber,
        });
      }

      // Update mkdir patterns
      if (line.includes("mkdir -p $OUTPUT_DIR")) {
        transformations.push({
          description: "Simplify directory creation",
          before: line.trim(),
          after: "mkdir -p $WORKFLOW_OUTPUT_DIR",
          lineNumber,
        });
      }
    });

    return transformations;
  }

  /**
   * Plan transformations for batch configuration
   */
  private planBatchTransformations(
    config: any,
    filePath: string,
  ): Transformation[] {
    const transformations: Transformation[] = [];

    // Remove deprecated output_base field
    if (config.defaults && config.defaults.output_base) {
      transformations.push({
        description: "Remove deprecated output_base field",
        before: `"output_base": "${config.defaults.output_base}"`,
        after:
          "// Output paths are automatically managed by Universal Path Manager",
      });
    }

    // Remove output_dir from projects
    if (config.projects && Array.isArray(config.projects)) {
      config.projects.forEach((project: any, index: number) => {
        if (project.output_dir) {
          transformations.push({
            description: `Remove deprecated output_dir from project ${project.name}`,
            before: `"output_dir": "${project.output_dir}"`,
            after: "// Output directory is automatically managed",
          });
        }
      });
    }

    // Update timestamp format
    if (config.defaults && config.defaults.timestamp_format) {
      transformations.push({
        description: "Update to Universal Path Manager timestamp format",
        before: `"timestamp_format": "${config.defaults.timestamp_format}"`,
        after: "// Timestamp format is standardized by Universal Path Manager",
      });
    }

    return transformations;
  }

  /**
   * Apply transformations to workflow content
   */
  private applyTransformations(
    content: string,
    transformations: Transformation[],
  ): string {
    let result = content;

    transformations.forEach((transformation) => {
      result = result.replace(transformation.before, transformation.after);
    });

    return result;
  }

  /**
   * Apply transformations to batch configuration
   */
  private applyBatchTransformations(
    config: any,
    transformations: Transformation[],
  ): any {
    const result = JSON.parse(JSON.stringify(config)); // Deep clone

    // Remove deprecated fields
    if (result.defaults) {
      delete result.defaults.output_base;
      delete result.defaults.timestamp_format;

      // Add Universal Path Manager compatibility note
      result.defaults._note =
        "Output paths are automatically managed by Universal Path Manager";
    }

    // Remove output_dir from projects
    if (result.projects && Array.isArray(result.projects)) {
      result.projects.forEach((project: any) => {
        if (project.output_dir) {
          delete project.output_dir;
        }
      });
    }

    return result;
  }
}

/**
 * Migration orchestrator
 */
class MigrationOrchestrator {
  private migrator = new PathConfigurationMigrator();

  async migrateAll(options: MigrationOptions): Promise<MigrationResult[]> {
    const results: MigrationResult[] = [];

    if (options.workflow) {
      // Migrate specific workflow
      const result = await this.migrator.migrateWorkflow(
        options.workflow,
        options,
      );
      results.push(result);
    } else if (options.batch) {
      // Migrate specific batch configuration
      const result = await this.migrator.migrateBatchConfig(
        options.batch,
        options,
      );
      results.push(result);
    } else if (options.all) {
      // Migrate all configurations
      const workflowResults = await this.migrateAllWorkflows(options);
      const batchResults = await this.migrateAllBatchConfigs(options);
      results.push(...workflowResults, ...batchResults);
    } else {
      throw new Error("Must specify --workflow, --batch, or --all");
    }

    return results;
  }

  private async migrateAllWorkflows(
    options: MigrationOptions,
  ): Promise<MigrationResult[]> {
    const workflowsDir = path.resolve("workflows");
    const results: MigrationResult[] = [];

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
        try {
          const result = await this.migrator.migrateWorkflow(filePath, options);
          results.push(result);
        } catch (error) {
          console.error(`❌ Failed to migrate ${filePath}: ${error}`);
          results.push({
            filePath,
            transformations: [],
            warnings: [],
            success: false,
          });
        }
      }
    } catch (error) {
      console.error(`❌ Error reading workflows directory: ${error}`);
    }

    return results;
  }

  private async migrateAllBatchConfigs(
    options: MigrationOptions,
  ): Promise<MigrationResult[]> {
    const configDir = path.resolve("config");
    const results: MigrationResult[] = [];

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
        try {
          const result = await this.migrator.migrateBatchConfig(
            filePath,
            options,
          );
          results.push(result);
        } catch (error) {
          console.error(`❌ Failed to migrate ${filePath}: ${error}`);
          results.push({
            filePath,
            transformations: [],
            warnings: [],
            success: false,
          });
        }
      }
    } catch (error) {
      console.error(`❌ Error reading config directory: ${error}`);
    }

    return results;
  }
}

/**
 * Migration results reporter
 */
class MigrationReporter {
  static formatResults(
    results: MigrationResult[],
    options: MigrationOptions,
  ): void {
    console.log("\n🔧 CONFIGURATION MIGRATION RESULTS");
    console.log("=====================================\n");

    const successful = results.filter((r) => r.success);
    const failed = results.filter((r) => !r.success);
    const totalTransformations = successful.reduce(
      (acc, r) => acc + r.transformations.length,
      0,
    );

    console.log(`📊 Summary:`);
    console.log(`   Files processed: ${results.length}`);
    console.log(`   Successfully migrated: ${successful.length}`);
    console.log(`   Failed: ${failed.length}`);
    console.log(`   Total transformations: ${totalTransformations}`);
    console.log(`   Mode: ${options.dryRun ? "DRY RUN" : "APPLIED"}\n`);

    if (successful.length > 0) {
      console.log("✅ SUCCESSFUL MIGRATIONS:\n");
      successful.forEach((result) => {
        console.log(`  ${result.filePath}:`);
        console.log(`    Transformations: ${result.transformations.length}`);
        if (result.warnings.length > 0) {
          console.log(`    Warnings: ${result.warnings.length}`);
        }

        if (options.verbose) {
          result.transformations.forEach((t) => {
            console.log(`      - ${t.description}`);
          });
        }
        console.log("");
      });
    }

    if (failed.length > 0) {
      console.log("❌ FAILED MIGRATIONS:\n");
      failed.forEach((result) => {
        console.log(`  ${result.filePath}: Migration failed`);
      });
      console.log("");
    }

    // Next steps
    if (options.dryRun && successful.length > 0) {
      console.log("📋 NEXT STEPS:");
      console.log("Review the planned transformations above, then run:");
      console.log(
        "  npx tsx src/utils/migrate-configurations.ts --apply --all\n",
      );
    } else if (!options.dryRun && successful.length > 0) {
      console.log("🎉 MIGRATION COMPLETE!");
      console.log("Run validation to confirm migration success:");
      console.log("  npx tsx src/utils/validate-configurations.ts --all\n");
    }
  }
}

/**
 * Parse command line arguments
 */
function parseArgs(): MigrationOptions {
  const args = process.argv.slice(2);
  const options: MigrationOptions = {};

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
      case "--dry-run":
      case "-d":
        options.dryRun = true;
        break;
      case "--apply":
        options.dryRun = false;
        break;
      case "--verbose":
      case "-v":
        options.verbose = true;
        break;
      case "--force":
      case "-f":
        options.force = true;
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
🔧 Configuration Migration Tool
==============================

Migrates workflow and batch configurations to Universal Path Manager compatibility.

Usage:
  npx tsx src/utils/migrate-configurations.ts [options]

Options:
  -w, --workflow <file>   Migrate specific workflow file
  -b, --batch <file>      Migrate specific batch configuration file
  -a, --all              Migrate all workflows and batch configurations
  -d, --dry-run          Show planned changes without applying them (default)
      --apply            Apply changes to files
  -v, --verbose          Show detailed transformation information
  -f, --force            Force migration even with warnings
  -h, --help             Show this help

Examples:
  # Preview all planned migrations
  npx tsx src/utils/migrate-configurations.ts --dry-run --all

  # Apply migration to specific workflow
  npx tsx src/utils/migrate-configurations.ts --apply --workflow workflows/trivy-security-scan.yml

  # Apply all migrations with verbose output
  npx tsx src/utils/migrate-configurations.ts --apply --all --verbose

Migration Process:
  1. Validates configurations for critical issues
  2. Plans transformations to remove legacy patterns
  3. Applies changes (if --apply specified)
  4. Maintains backup information in transformations log

Transformations Applied:
  - Replace $OUTPUT_DIR with $WORKFLOW_OUTPUT_DIR
  - Remove complex path resolution logic
  - Remove hardcoded fallback directories
  - Remove manual symlink creation
  - Update timestamp format
  - Remove deprecated batch configuration fields
`);
}

/**
 * Main execution
 */
async function main(): Promise<void> {
  try {
    const options = parseArgs();

    // Default to dry-run if no explicit apply flag
    if (options.dryRun === undefined) {
      options.dryRun = true;
    }

    if (!options.workflow && !options.batch && !options.all) {
      console.error("❌ Must specify --workflow, --batch, or --all");
      console.error("Use --help for usage information");
      process.exit(1);
    }

    const orchestrator = new MigrationOrchestrator();
    const results = await orchestrator.migrateAll(options);

    MigrationReporter.formatResults(results, options);

    // Exit with error code if any migrations failed
    const failedCount = results.filter((r) => !r.success).length;
    if (failedCount > 0) {
      process.exit(1);
    }
  } catch (error) {
    console.error(`❌ Migration failed: ${error}`);
    process.exit(1);
  }
}

// Run if this file is executed directly
if (require.main === module) {
  main();
}

export { MigrationOrchestrator, MigrationReporter };

export type { MigrationOptions, MigrationResult, Transformation };
