/**
 * TypeScript interfaces for YAML-driven file management system
 * These interfaces define the structure for declarative file management in workflows
 */

// Core file management configuration
export interface FileManagementConfig {
  strategy: FileManagementStrategy;
  basePath: string;
  categories?: Record<string, CategoryConfig>;
  pathTemplates?: PathTemplateConfig;
  cleanup?: CleanupConfig;
  symlinks?: SymlinkConfig;
  metadata?: MetadataConfig;
}

// File management strategies
export type FileManagementStrategy =
  | "unified"
  | "structured"
  | "legacy"
  | "hybrid";

// Category configuration for file types
export interface CategoryConfig {
  path: string;
  retention: string; // Duration string like "7d", "30d", "1y"
  formats: string[];
  compression?: boolean;
  backup?: boolean;
  cleanup?: boolean;
}

// Path template configuration
export interface PathTemplateConfig {
  structured?: string;
  flat?: string;
  timestamped?: string;
  custom?: string;
}

// Cleanup and lifecycle policies
export interface CleanupConfig {
  autoCleanup: boolean;
  policies: CleanupPolicy[];
}

export interface CleanupPolicy {
  category: string;
  retention: string;
  action: "delete" | "compress" | "archive" | "move";
  conditions?: CleanupConditions;
}

export interface CleanupConditions {
  minAge?: string;
  maxSize?: string;
  filePattern?: string;
}

// Symlink configuration
export interface SymlinkConfig {
  createLatest: boolean;
  createNamed: string[];
  cleanupBroken: boolean;
}

// Metadata configuration
export interface MetadataConfig {
  generateManifest: boolean;
  includeChecksums: boolean;
  trackDependencies: boolean;
  customFields?: Record<string, any>;
}

// File output specification for steps
export interface FileOutput {
  name: string;
  category: string;
  description?: string;
  format?: string;
  required: boolean;
  validation?: ValidationConfig;
  conditions?: CreationConditions;
  postProcess?: PostProcessAction[];
}

// File input specification for steps
export interface FileInput {
  step: string;
  file: string;
  variable: string;
  required: boolean;
  validation?: ValidationConfig;
}

// File validation configuration
export interface ValidationConfig {
  minSize?: number;
  maxSize?: string;
  formatCheck?: boolean;
  schemaValidation?: string;
  customValidation?: string;
}

// Conditional file creation
export interface CreationConditions {
  createIf?: string;
  skipIf?: string;
}

// Post-processing actions
export interface PostProcessAction {
  action: "compress" | "backup" | "upload" | "notify" | "transform";
  config?: Record<string, any>;
}

// Enhanced workflow step with file management
export interface WorkflowStep {
  name: string;
  type: "shell" | "claude" | "python" | "node" | "custom";
  description?: string;
  fileOutputs?: FileOutput[];
  fileInputs?: FileInput[];
  commands?: string[];
  prompt?: string;
  tools?: any;
  // Legacy support
  outputs?: any[];
}

// Complete workflow definition
export interface EnhancedWorkflow {
  name: string;
  description: string;
  version: string;
  fileManagement?: FileManagementConfig;
  config?: WorkflowConfig;
  steps: WorkflowStep[];
  triggers?: any;
  notifications?: any;
}

export interface WorkflowConfig {
  timeout?: number;
  retryAttempts?: number;
}

// Execution context for path resolution
export interface ExecutionContext {
  workflowName: string;
  stepName?: string;
  executionId: string;
  timestamp: string;
  date: string;
  time: string;
  env: "development" | "staging" | "production" | "ci";
  interactive: boolean;
  batch: boolean;
  outputDir: string;
  variables: Record<string, string>;
}

// File metadata for tracking
export interface FileMetadata {
  name: string;
  path: string;
  category: string;
  size: number;
  checksum?: string;
  created: string;
  modified: string;
  format: string;
  validation: ValidationResult;
  dependencies: string[];
  customFields?: Record<string, any>;
}

// Validation results
export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
  warnings: ValidationWarning[];
}

export interface ValidationError {
  code: string;
  message: string;
  field?: string;
}

export interface ValidationWarning {
  code: string;
  message: string;
  field?: string;
}

// Workflow execution manifest
export interface WorkflowManifest {
  workflowName: string;
  version: string;
  executionId: string;
  startTime: string;
  endTime?: string;
  status: "running" | "completed" | "failed";
  steps: StepExecution[];
  files: FileMetadata[];
  summary: ExecutionSummary;
}

export interface StepExecution {
  name: string;
  startTime: string;
  endTime?: string;
  status: "pending" | "running" | "completed" | "failed";
  exitCode?: number;
  outputs: FileMetadata[];
  inputs: FileReference[];
  errors?: string[];
}

export interface FileReference {
  name: string;
  path: string;
  step: string;
  variable: string;
}

export interface ExecutionSummary {
  totalSteps: number;
  completedSteps: number;
  failedSteps: number;
  totalFiles: number;
  totalSize: number;
  categories: Record<string, number>;
  duration: number;
}

// File manager interface
export interface IFileManager {
  // Path resolution
  resolvePath(output: FileOutput, context: ExecutionContext): string;
  resolveInputPath(input: FileInput, context: ExecutionContext): string;

  // Environment variable generation
  generateFileVars(
    step: WorkflowStep,
    context: ExecutionContext,
  ): Record<string, string>;

  // File operations
  ensurePath(filePath: string): Promise<void>;
  writeFile(filePath: string, content: string | Buffer): Promise<void>;
  readFile(filePath: string): Promise<Buffer>;

  // Validation
  validateOutput(
    output: FileOutput,
    filePath: string,
  ): Promise<ValidationResult>;
  validateInput(input: FileInput, filePath: string): Promise<ValidationResult>;

  // Metadata management
  recordFileMetadata(metadata: FileMetadata): Promise<void>;
  getFileMetadata(filePath: string): Promise<FileMetadata | null>;
  generateManifest(context: ExecutionContext): Promise<WorkflowManifest>;

  // Lifecycle management
  cleanupFiles(context: ExecutionContext): Promise<void>;
  createSymlinks(context: ExecutionContext): Promise<void>;

  // Discovery and search
  findFiles(query: FileQuery): Promise<FileMetadata[]>;
  getLatestFiles(
    workflowName: string,
    category?: string,
  ): Promise<FileMetadata[]>;
}

export interface FileQuery {
  workflowName?: string;
  category?: string;
  format?: string;
  dateRange?: { start: string; end: string };
  sizeRange?: { min: number; max: number };
  tags?: string[];
  pattern?: string;
}

// Configuration interfaces for managers
export interface PathResolverConfig {
  templates: PathTemplateConfig;
  strategy: FileManagementStrategy;
  basePath: string;
  categories: Record<string, CategoryConfig>;
}

export interface CategoryManagerConfig {
  categories: Record<string, CategoryConfig>;
  defaultCategory: string;
}

export interface ValidationEngineConfig {
  enableFormatChecks: boolean;
  enableSizeChecks: boolean;
  enableSchemaValidation: boolean;
  customValidators: Record<string, (file: string) => Promise<ValidationResult>>;
}

export interface LifecycleManagerConfig {
  cleanup: CleanupConfig;
  symlinks: SymlinkConfig;
  metadata: MetadataConfig;
}

// Error types for file management
export class FileManagementError extends Error {
  constructor(
    message: string,
    public code: string,
    public context?: any,
  ) {
    super(message);
    this.name = "FileManagementError";
  }
}

export class ValidationError extends FileManagementError {
  constructor(
    message: string,
    public validationCode: string,
    context?: any,
  ) {
    super(message, "VALIDATION_ERROR", context);
    this.name = "ValidationError";
  }
}

export class PathResolutionError extends FileManagementError {
  constructor(
    message: string,
    public template: string,
    context?: any,
  ) {
    super(message, "PATH_RESOLUTION_ERROR", context);
    this.name = "PathResolutionError";
  }
}

// Template variable types
export interface TemplateVariables {
  basePath: string;
  category: string;
  workflowName: string;
  stepName: string;
  timestamp: string;
  executionId: string;
  date: string;
  time: string;
  [key: string]: string;
}

// File operation result types
export interface FileOperationResult {
  success: boolean;
  filePath: string;
  metadata?: FileMetadata;
  errors?: string[];
  warnings?: string[];
}

export interface BulkFileOperationResult {
  results: FileOperationResult[];
  summary: {
    total: number;
    succeeded: number;
    failed: number;
    warnings: number;
  };
}

// Legacy compatibility types
export interface LegacyOutput {
  name: string;
  format: string;
  file: string;
}

export interface LegacyCompatibilityLayer {
  convertLegacyOutputs(outputs: LegacyOutput[]): FileOutput[];
  generateLegacyVars(
    outputs: LegacyOutput[],
    context: ExecutionContext,
  ): Record<string, string>;
  validateLegacyCompatibility(workflow: any): ValidationResult;
}
