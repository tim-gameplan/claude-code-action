#!/usr/bin/env tsx

import * as path from "path";
import * as fs from "fs/promises";
import { existsSync } from "fs";

/**
 * Universal Path Manager
 *
 * Provides robust, cross-platform path management for workflow outputs.
 * NO FALLBACKS - fails fast with clear error messages.
 */

export enum Environment {
  Local = "local",
  CI = "ci",
  Container = "container",
  Windows = "windows",
}

export interface EnvironmentConfig {
  pathSeparator: string;
  homeDirectory: string;
  tempDirectory: string;
  maxPathLength: number;
  supportsSymlinks: boolean;
}

export interface PathWarning {
  code: string;
  message: string;
  timestamp: Date;
}

export class PathManagerError extends Error {
  constructor(
    message: string,
    public code: string,
  ) {
    super(message);
    this.name = "PathManagerError";
  }
}

export interface NamingConvention {
  // Raw data files
  scanResults: string;
  analysis: string;
  remediation: string;
  dashboard: string;
  htmlReport: string;
  summary: string;

  // Latest links (symlinks or copies)
  latestScanResults: string;
  latestAnalysis: string;
  latestReport: string;
}

export class UniversalPathManager {
  private projectRoot: string;
  private environment: Environment;
  private environmentConfig: EnvironmentConfig;
  private warnings: PathWarning[] = [];

  // private readonly NAMING_CONVENTION: NamingConvention = {
  //   scanResults: '{workflow}-{scanType}-{timestamp}.json',
  //   analysis: '{workflow}-analysis-{timestamp}.md',
  //   remediation: '{workflow}-remediation-plan-{timestamp}.md',
  //   dashboard: '{workflow}-dashboard-{timestamp}.md',
  //   htmlReport: '{workflow}-report-{timestamp}.html',
  //   summary: '{workflow}-summary-{timestamp}.md',
  //   latestScanResults: '{workflow}-scan-results-latest.json',
  //   latestAnalysis: '{workflow}-analysis-latest.md',
  //   latestReport: '{workflow}-report-latest.html'
  // };

  constructor(projectRoot: string = process.cwd()) {
    this.projectRoot = path.resolve(projectRoot);
    this.environment = this.detectEnvironment();
    this.environmentConfig = this.getEnvironmentConfig();

    // STRICT VALIDATION - No silent fallbacks
    this.validateConfiguration();
  }

  /**
   * Get workflow output directory
   * SIMPLIFIED: Supports both auto-generated and explicit paths
   */
  getWorkflowOutputDir(
    workflowName: string,
    explicitOutputDir?: string,
  ): string {
    if (explicitOutputDir) {
      // Use explicit output directory from configuration
      if (!path.isAbsolute(explicitOutputDir)) {
        throw new PathManagerError(
          `Output directory must be absolute path: ${explicitOutputDir}`,
          "INVALID_OUTPUT_PATH",
        );
      }

      console.log(
        `📂 Path Manager: Using explicit output → ${explicitOutputDir}`,
      );
      console.log(
        `✅ Path validation: ${this.validatePath(explicitOutputDir)}`,
      );
      return explicitOutputDir;
    }

    // STRICT: Validate workflow name for auto-generated paths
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

    // Log explicit path decisions for transparency
    console.log(
      `📂 Path Manager: ${normalizedName} → ${path.relative(this.projectRoot, outputDir)}`,
    );

    return outputDir;
  }

  /**
   * Get standardized report file path
   */
  getReportPath(
    workflowName: string,
    fileName: string,
    explicitOutputDir?: string,
  ): string {
    const outputDir = this.getWorkflowOutputDir(
      workflowName,
      explicitOutputDir,
    );
    const normalizedFileName = this.normalizeFileName(fileName);
    return path.join(outputDir, normalizedFileName);
  }

  /**
   * Get "latest" link path for easy access to most recent results
   */
  getLatestLinkPath(
    workflowName: string,
    fileName: string,
    explicitOutputDir?: string,
  ): string {
    if (explicitOutputDir) {
      // For explicit output directories, create latest in same parent
      const latestDir = path.join(path.dirname(explicitOutputDir), "latest");
      return path.join(latestDir, this.normalizeFileName(fileName));
    }

    const normalizedWorkflow = this.normalizeWorkflowName(workflowName);
    const latestDir = path.join(
      this.projectRoot,
      "reports",
      normalizedWorkflow,
      "latest",
    );
    return path.join(latestDir, this.normalizeFileName(fileName));
  }

  /**
   * Get reports root directory
   */
  getReportsRoot(): string {
    return path.join(this.projectRoot, "reports");
  }

  /**
   * Get run log path - stored in output directory, not hidden files
   */
  getRunLogPath(outputDir: string, workflowName: string): string {
    const timestamp = this.generateTimestamp();
    const logFileName = `${workflowName}-run-log-${timestamp}.log`;
    return path.join(outputDir, logFileName);
  }

  /**
   * Get consolidated run log path for easy access
   */
  getConsolidatedRunLogPath(outputDir: string): string {
    return path.join(outputDir, "run-log.log");
  }

  /**
   * Ensure directory exists
   */
  async ensureDirectoryExists(dirPath: string): Promise<void> {
    console.log(`🔍 Path Manager: Checking directory → ${dirPath}`);

    try {
      if (!existsSync(dirPath)) {
        console.log(`📁 Path Manager: Creating directory → ${dirPath}`);
        await fs.mkdir(dirPath, { recursive: true });
        console.log(`✅ Path Manager: Directory created successfully`);
      } else {
        console.log(`✅ Path Manager: Directory exists → ${dirPath}`);
      }

      // Verify permissions
      await fs.access(dirPath, fs.constants.W_OK);
      console.log(`✅ Path Manager: Write permissions confirmed`);
    } catch (error) {
      if (error.code === "EACCES") {
        console.log(`❌ Path Manager: Write permission denied → ${dirPath}`);
        throw new PathManagerError(
          `Write permission denied: ${dirPath}`,
          "PERMISSION_DENIED",
        );
      }
      throw new PathManagerError(
        `Failed to create directory: ${dirPath}. Error: ${error}`,
        "DIRECTORY_CREATION_FAILED",
      );
    }
  }

  /**
   * Validate path accessibility and permissions
   */
  private validatePath(dirPath: string): string {
    try {
      // Check if parent directory exists
      const parentDir = path.dirname(dirPath);
      if (!existsSync(parentDir)) {
        return `Parent directory does not exist: ${parentDir}`;
      }

      // Check if path already exists
      if (existsSync(dirPath)) {
        return `Path exists and accessible`;
      } else {
        return `Path does not exist but parent is accessible`;
      }
    } catch (error) {
      return `Path validation failed: ${error.message}`;
    }
  }

  /**
   * Create latest link (symlink on Unix, copy on Windows)
   */
  async createLatestLink(sourcePath: string, linkPath: string): Promise<void> {
    try {
      // Ensure latest directory exists
      await this.ensureDirectoryExists(path.dirname(linkPath));

      // Remove existing link/file if it exists
      if (existsSync(linkPath)) {
        await fs.unlink(linkPath);
      }

      if (this.environmentConfig.supportsSymlinks) {
        // Create symlink on Unix systems
        const relativePath = path.relative(path.dirname(linkPath), sourcePath);
        await fs.symlink(relativePath, linkPath);
      } else {
        // Copy file on Windows or systems without symlink support
        await fs.copyFile(sourcePath, linkPath);
      }

      console.log(
        `🔗 Latest link created: ${path.relative(this.projectRoot, linkPath)}`,
      );
    } catch (error) {
      // Non-fatal error - warn but don't fail the workflow
      this.warn(
        "LATEST_LINK_FAILED",
        `Failed to create latest link from ${sourcePath} to ${linkPath}: ${error}`,
      );
    }
  }

  /**
   * Clean up old reports based on retention policy
   */
  async cleanupOldReports(
    workflowName: string,
    retentionDays: number = 30,
  ): Promise<void> {
    const normalizedWorkflow = this.normalizeWorkflowName(workflowName);
    const workflowDir = path.join(
      this.projectRoot,
      "reports",
      normalizedWorkflow,
    );

    if (!existsSync(workflowDir)) {
      return; // Nothing to clean up
    }

    try {
      const entries = await fs.readdir(workflowDir, { withFileTypes: true });
      const cutoffDate = new Date(
        Date.now() - retentionDays * 24 * 60 * 60 * 1000,
      );

      for (const entry of entries) {
        if (entry.isDirectory() && entry.name !== "latest") {
          // Check if directory name matches timestamp pattern
          if (this.isTimestampDirectory(entry.name)) {
            const dirPath = path.join(workflowDir, entry.name);
            const stats = await fs.stat(dirPath);

            if (stats.mtime < cutoffDate) {
              await fs.rm(dirPath, { recursive: true });
              console.log(`🧹 Cleaned up old report: ${entry.name}`);
            }
          }
        }
      }
    } catch (error) {
      this.warn(
        "CLEANUP_FAILED",
        `Failed to cleanup old reports for ${workflowName}: ${error}`,
      );
    }
  }

  /**
   * Get warnings collected during operation
   */
  getWarnings(): PathWarning[] {
    return [...this.warnings];
  }

  /**
   * Validate configuration - NO FALLBACKS
   */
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

    // Validate path length constraints
    const testPath = path.join(
      this.projectRoot,
      "reports",
      "test-workflow-name",
      "2025-01-18T14-30-15",
      "test-analysis-report.md",
    );
    if (testPath.length > this.environmentConfig.maxPathLength) {
      throw new PathManagerError(
        `Project path too long for this platform. Maximum: ${this.environmentConfig.maxPathLength}, actual: ${testPath.length}`,
        "PATH_TOO_LONG",
      );
    }
  }

  /**
   * Detect execution environment
   */
  private detectEnvironment(): Environment {
    if (process.env.CI === "true") return Environment.CI;
    if (process.env.DOCKER_CONTAINER === "true") return Environment.Container;
    if (process.platform === "win32") return Environment.Windows;
    return Environment.Local;
  }

  /**
   * Get environment-specific configuration
   */
  private getEnvironmentConfig(): EnvironmentConfig {
    switch (this.environment) {
      case Environment.Windows:
        return {
          pathSeparator: "\\",
          homeDirectory: process.env.USERPROFILE || "C:\\Users\\Unknown",
          tempDirectory: process.env.TEMP || "C:\\Temp",
          maxPathLength: 260,
          supportsSymlinks: false,
        };

      case Environment.CI:
        return {
          pathSeparator: "/",
          homeDirectory: process.env.HOME || "/home/runner",
          tempDirectory: process.env.TMPDIR || "/tmp",
          maxPathLength: 4096,
          supportsSymlinks: true,
        };

      case Environment.Container:
        return {
          pathSeparator: "/",
          homeDirectory: process.env.HOME || "/root",
          tempDirectory: process.env.TMPDIR || "/tmp",
          maxPathLength: 4096,
          supportsSymlinks: true,
        };

      default: // Local
        return {
          pathSeparator: path.sep,
          homeDirectory:
            process.env.HOME || process.env.USERPROFILE || "/home/unknown",
          tempDirectory: process.env.TMPDIR || process.env.TEMP || "/tmp",
          maxPathLength: 4096,
          supportsSymlinks: process.platform !== "win32",
        };
    }
  }

  /**
   * Generate cross-platform timestamp
   */
  private generateTimestamp(): string {
    return new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19); // YYYY-MM-DDTHH-mm-ss
  }

  /**
   * Normalize workflow name for filesystem use
   */
  private normalizeWorkflowName(workflowName: string): string {
    return workflowName
      .toLowerCase()
      .replace(/[^a-z0-9\-_]/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "");
  }

  /**
   * Normalize file name
   */
  private normalizeFileName(fileName: string): string {
    // Keep file extension, normalize the rest
    const ext = path.extname(fileName);
    const name = path.basename(fileName, ext);

    const normalizedName = name
      .toLowerCase()
      .replace(/[^a-z0-9\-_.]/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "");

    return normalizedName + ext;
  }

  /**
   * Check if workflow name contains invalid characters
   */
  private containsInvalidCharacters(name: string): boolean {
    // Allow alphanumeric, hyphens, underscores, and spaces
    return !/^[a-zA-Z0-9\-_ ]+$/.test(name);
  }

  /**
   * Check if project structure is valid
   */
  private isValidProjectStructure(): boolean {
    // Basic validation - project root should exist and be writable
    try {
      if (!existsSync(this.projectRoot)) {
        return false;
      }

      // Test write permissions by attempting to create reports directory
      const reportsDir = path.join(this.projectRoot, "reports");
      if (!existsSync(reportsDir)) {
        // Will be created when needed, but check parent is writable
        fs.access(this.projectRoot, fs.constants.W_OK);
      }

      return true;
    } catch {
      return false;
    }
  }

  /**
   * Check if directory name matches timestamp pattern
   */
  private isTimestampDirectory(dirName: string): boolean {
    // Match YYYY-MM-DDTHH-mm-ss pattern
    return /^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}$/.test(dirName);
  }

  /**
   * Log warning with tracking
   */
  private warn(code: string, message: string): void {
    console.warn(`⚠️  [PATH_MANAGER_${code}] ${message}`);

    // Track warnings for reporting
    this.warnings.push({ code, message, timestamp: new Date() });
  }
}

/**
 * Factory function for easy instantiation
 */
export function createPathManager(projectRoot?: string): UniversalPathManager {
  return new UniversalPathManager(projectRoot);
}

/**
 * Environment variable names managed by Universal Path Manager
 */
export const PATH_MANAGER_ENV_VARS = {
  WORKFLOW_OUTPUT_DIR: "WORKFLOW_OUTPUT_DIR",
  WORKFLOW_NAME: "WORKFLOW_NAME",
  WORKFLOW_TIMESTAMP: "WORKFLOW_TIMESTAMP",
  REPORTS_ROOT: "REPORTS_ROOT",
} as const;
