/**
 * CategoryManager: Handles file categorization, routing, and category-based policies
 * Manages category definitions and their associated behaviors
 */

import {
  CategoryManagerConfig,
  CategoryConfig,
  FileOutput,
  ValidationResult,
  ValidationError,
  FileManagementError,
} from "../types";

export class CategoryManager {
  private config: CategoryManagerConfig;
  private categories: Map<string, CategoryConfig>;

  constructor(config: CategoryManagerConfig) {
    this.config = config;
    this.categories = new Map();

    // Load category configurations
    this.loadCategories();
  }

  /**
   * Get category configuration by name
   */
  getCategory(name: string): CategoryConfig {
    const category = this.categories.get(name);
    if (!category) {
      // Try to return default category if configured
      if (
        this.config.defaultCategory &&
        this.categories.has(this.config.defaultCategory)
      ) {
        return this.categories.get(this.config.defaultCategory)!;
      }
      throw new FileManagementError(
        `Unknown category: ${name}`,
        "UNKNOWN_CATEGORY",
        {
          category: name,
          availableCategories: Array.from(this.categories.keys()),
        },
      );
    }
    return category;
  }

  /**
   * Check if a category exists
   */
  hasCategory(name: string): boolean {
    return this.categories.has(name);
  }

  /**
   * Get all available categories
   */
  getAllCategories(): Record<string, CategoryConfig> {
    return Object.fromEntries(this.categories);
  }

  /**
   * Validate that a file format is allowed for a category
   */
  validateFormat(category: string, format: string): boolean {
    const categoryConfig = this.getCategory(category);

    // If no formats specified, allow all
    if (!categoryConfig.formats || categoryConfig.formats.length === 0) {
      return true;
    }

    // Normalize format (remove leading dot if present)
    const normalizedFormat = format.replace(/^\./, "").toLowerCase();

    return categoryConfig.formats.some(
      (allowedFormat) => allowedFormat.toLowerCase() === normalizedFormat,
    );
  }

  /**
   * Get retention policy for a category
   */
  getRetentionPolicy(category: string): string {
    const categoryConfig = this.getCategory(category);
    return categoryConfig.retention;
  }

  /**
   * Check if compression is enabled for a category
   */
  isCompressionEnabled(category: string): boolean {
    const categoryConfig = this.getCategory(category);
    return categoryConfig.compression ?? false;
  }

  /**
   * Check if backup is enabled for a category
   */
  isBackupEnabled(category: string): boolean {
    const categoryConfig = this.getCategory(category);
    return categoryConfig.backup ?? false;
  }

  /**
   * Check if cleanup is enabled for a category
   */
  isCleanupEnabled(category: string): boolean {
    const categoryConfig = this.getCategory(category);
    return categoryConfig.cleanup ?? true;
  }

  /**
   * Get the relative path for a category
   */
  getCategoryPath(category: string): string {
    const categoryConfig = this.getCategory(category);
    return categoryConfig.path;
  }

  /**
   * Validate a file output against its category constraints
   */
  validateFileOutput(output: FileOutput): ValidationResult {
    const errors: ValidationError[] = [];
    const warnings: any[] = [];

    try {
      // Check if category exists
      const categoryConfig = this.getCategory(output.category);

      // Validate format if specified
      if (
        output.format &&
        !this.validateFormat(output.category, output.format)
      ) {
        errors.push(
          new ValidationError(
            `Format '${output.format}' not allowed for category '${output.category}'. Allowed formats: ${categoryConfig.formats?.join(", ") || "any"}`,
            "INVALID_FORMAT",
          ),
        );
      }

      // Check for potential format mismatch
      if (output.format && output.name) {
        const fileExtension = output.name.split(".").pop()?.toLowerCase();
        const normalizedFormat = output.format.replace(/^\./, "").toLowerCase();

        if (fileExtension && fileExtension !== normalizedFormat) {
          warnings.push({
            code: "FORMAT_EXTENSION_MISMATCH",
            message: `File extension '${fileExtension}' doesn't match declared format '${normalizedFormat}'`,
            field: "format",
          });
        }
      }

      // Validate category-specific constraints
      if (
        categoryConfig.formats &&
        categoryConfig.formats.length > 0 &&
        !output.format
      ) {
        warnings.push({
          code: "MISSING_FORMAT",
          message: `Category '${output.category}' has format restrictions but no format specified`,
          field: "format",
        });
      }
    } catch (error) {
      if (error instanceof FileManagementError) {
        errors.push(new ValidationError(error.message, error.code));
      } else {
        errors.push(
          new ValidationError(
            `Category validation failed: ${error.message}`,
            "CATEGORY_VALIDATION_ERROR",
          ),
        );
      }
    }

    return {
      valid: errors.length === 0,
      errors,
      warnings,
    };
  }

  /**
   * Suggest category for a file based on its characteristics
   */
  suggestCategory(fileName: string, format?: string): string[] {
    const suggestions: { category: string; score: number }[] = [];

    for (const [categoryName, categoryConfig] of this.categories) {
      let score = 0;

      // Score based on format match
      if (format && categoryConfig.formats) {
        const normalizedFormat = format.replace(/^\./, "").toLowerCase();
        if (
          categoryConfig.formats.some(
            (f) => f.toLowerCase() === normalizedFormat,
          )
        ) {
          score += 10;
        }
      }

      // Score based on file extension
      const fileExtension = fileName.split(".").pop()?.toLowerCase();
      if (fileExtension && categoryConfig.formats) {
        if (
          categoryConfig.formats.some((f) => f.toLowerCase() === fileExtension)
        ) {
          score += 8;
        }
      }

      // Score based on naming patterns
      const lowerFileName = fileName.toLowerCase();

      // Analysis files
      if (
        categoryName.includes("analysis") &&
        (lowerFileName.includes("analysis") || lowerFileName.includes("report"))
      ) {
        score += 5;
      }

      // Log files
      if (
        categoryName.includes("log") &&
        (lowerFileName.includes("log") || lowerFileName.includes("execution"))
      ) {
        score += 5;
      }

      // Raw data files
      if (
        categoryName.includes("data") &&
        (lowerFileName.includes("raw") || lowerFileName.includes("scan"))
      ) {
        score += 5;
      }

      // Report files
      if (
        categoryName.includes("report") &&
        (lowerFileName.includes("report") || lowerFileName.includes("summary"))
      ) {
        score += 5;
      }

      if (score > 0) {
        suggestions.push({ category: categoryName, score });
      }
    }

    // Sort by score and return category names
    return suggestions.sort((a, b) => b.score - a.score).map((s) => s.category);
  }

  /**
   * Add or update a category configuration
   */
  addCategory(name: string, config: CategoryConfig): void {
    this.validateCategoryConfig(config);
    this.categories.set(name, { ...config });
  }

  /**
   * Remove a category
   */
  removeCategory(name: string): boolean {
    return this.categories.delete(name);
  }

  /**
   * Validate category configuration
   */
  private validateCategoryConfig(config: CategoryConfig): void {
    const errors: string[] = [];

    // Validate path
    if (!config.path || typeof config.path !== "string") {
      errors.push("Category path is required and must be a string");
    }

    // Validate retention
    if (!config.retention || !this.isValidDuration(config.retention)) {
      errors.push(
        'Category retention must be a valid duration (e.g., "7d", "30d", "1y")',
      );
    }

    // Validate formats if provided
    if (config.formats && !Array.isArray(config.formats)) {
      errors.push("Category formats must be an array");
    }

    if (errors.length > 0) {
      throw new FileManagementError(
        `Invalid category configuration: ${errors.join(", ")}`,
        "INVALID_CATEGORY_CONFIG",
        { config, errors },
      );
    }
  }

  /**
   * Validate duration string format
   */
  private isValidDuration(duration: string): boolean {
    return /^\d+[dwmy]$/.test(duration);
  }

  /**
   * Load default categories and user-defined categories
   */
  private loadCategories(): void {
    // Only load default categories if no user categories are provided
    if (Object.keys(this.config.categories).length === 0) {
      this.loadDefaultCategories();
    }

    // Load user-defined categories
    for (const [name, config] of Object.entries(this.config.categories)) {
      this.addCategory(name, config);
    }
  }

  /**
   * Load default category configurations
   */
  private loadDefaultCategories(): void {
    const defaultCategories: Record<string, CategoryConfig> = {
      raw_data: {
        path: "data/",
        retention: "7d",
        formats: ["json", "xml", "csv", "txt"],
        compression: true,
        backup: false,
        cleanup: true,
      },

      analysis: {
        path: "analysis/",
        retention: "30d",
        formats: ["markdown", "html", "pdf"],
        compression: false,
        backup: true,
        cleanup: true,
      },

      logs: {
        path: "logs/",
        retention: "1d",
        formats: ["txt", "log"],
        compression: true,
        backup: false,
        cleanup: true,
      },

      reports: {
        path: "reports/",
        retention: "90d",
        formats: ["html", "pdf", "markdown"],
        compression: false,
        backup: true,
        cleanup: false,
      },

      temp: {
        path: "temp/",
        retention: "1d",
        formats: [],
        compression: false,
        backup: false,
        cleanup: true,
      },
    };

    for (const [name, config] of Object.entries(defaultCategories)) {
      this.categories.set(name, config);
    }
  }

  /**
   * Get category statistics
   */
  getCategoryStats(): Record<string, any> {
    const stats: Record<string, any> = {};

    for (const [name, config] of this.categories) {
      stats[name] = {
        path: config.path,
        retention: config.retention,
        formatCount: config.formats?.length || 0,
        formats: config.formats || [],
        compression: config.compression || false,
        backup: config.backup || false,
        cleanup: config.cleanup !== false,
      };
    }

    return stats;
  }

  /**
   * Export category configuration
   */
  exportConfig(): Record<string, CategoryConfig> {
    return Object.fromEntries(this.categories);
  }

  /**
   * Import category configuration
   */
  importConfig(categories: Record<string, CategoryConfig>): void {
    // Validate all categories first
    for (const [name, config] of Object.entries(categories)) {
      this.validateCategoryConfig(config);
    }

    // Clear existing categories and load new ones
    this.categories.clear();
    this.loadDefaultCategories();

    // Add imported categories
    for (const [name, config] of Object.entries(categories)) {
      this.addCategory(name, config);
    }
  }
}
