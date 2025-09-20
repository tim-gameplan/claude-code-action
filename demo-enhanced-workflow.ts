#!/usr/bin/env tsx

/**
 * Demonstration of Enhanced Workflow Runner v2 with YAML File Management
 * Creates a simple workflow execution to show the new capabilities
 */

import { readFile, writeFile, mkdir } from "fs/promises";
import { existsSync } from "fs";
import * as yaml from "js-yaml";
import path from "path";
import { YAMLFileManager } from "./src/file-management/YAMLFileManager";
import {
  FileManagementConfig,
  ExecutionContext,
  WorkflowStep,
  FileOutput,
  WorkflowConfig as EnhancedWorkflowConfig
} from "./src/file-management/types";

async function createDemoWorkflow(): Promise<EnhancedWorkflowConfig> {
  return {
    name: "Enhanced File Management Demo",
    description: "Demonstrates YAML-driven file management capabilities",
    version: "1.0",

    fileManagement: {
      strategy: "structured",
      basePath: "./demo-output",

      categories: {
        demo_data: {
          path: "data/",
          retention: "7d",
          formats: ["json", "txt"],
          compression: false,
          backup: false,
          cleanup: true
        },
        demo_analysis: {
          path: "analysis/",
          retention: "30d",
          formats: ["markdown"],
          compression: false,
          backup: true,
          cleanup: false
        },
        demo_logs: {
          path: "logs/",
          retention: "1d",
          formats: ["log", "txt"],
          compression: true,
          backup: false,
          cleanup: true
        }
      },

      pathTemplates: {
        structured: "${basePath}/${category}/${workflowName}/${timestamp}/"
      },

      cleanup: {
        autoCleanup: true,
        policies: []
      },

      symlinks: {
        createLatest: true,
        createNamed: ["current"],
        cleanupBroken: true
      },

      metadata: {
        generateManifest: true,
        includeChecksums: true,
        trackDependencies: true
      }
    },

    steps: [
      {
        name: "generate_data",
        type: "shell",
        description: "Generate sample data files",

        fileOutputs: [
          {
            name: "sample-data.json",
            category: "demo_data",
            description: "Sample JSON data for processing",
            format: "json",
            required: true,
            validation: {
              minSize: 50,
              maxSize: "1MB",
              formatCheck: true
            }
          },
          {
            name: "metadata.txt",
            category: "demo_data",
            description: "Data generation metadata",
            format: "txt",
            required: true
          },
          {
            name: "generation.log",
            category: "demo_logs",
            description: "Data generation execution log",
            format: "log",
            required: false
          }
        ],

        commands: [
          'echo "Starting data generation..." | tee "${WF_OUTPUT_GENERATION_LOG}"',
          'echo \'{"demo": true, "timestamp": "PLACEHOLDER", "items": [{"id": 1, "name": "test"}, {"id": 2, "name": "demo"}]}\' > "${WF_OUTPUT_SAMPLE_DATA_JSON}"',
          'echo "Generated at: $(date)" > "${WF_OUTPUT_METADATA_TXT}"',
          'echo "Item count: 2" >> "${WF_OUTPUT_METADATA_TXT}"',
          'echo "Data generation completed successfully" | tee -a "${WF_OUTPUT_GENERATION_LOG}"'
        ]
      },
      {
        name: "analyze_data",
        type: "shell",
        description: "Analyze the generated data",

        fileInputs: [
          {
            step: "generate_data",
            file: "sample-data.json",
            variable: "INPUT_DATA_FILE",
            required: true
          },
          {
            step: "generate_data",
            file: "metadata.txt",
            variable: "INPUT_METADATA_FILE",
            required: true
          }
        ],

        fileOutputs: [
          {
            name: "data-analysis.md",
            category: "demo_analysis",
            description: "Analysis results in markdown format",
            format: "markdown",
            required: true,
            validation: {
              minSize: 100,
              formatCheck: true
            }
          },
          {
            name: "analysis.log",
            category: "demo_logs",
            description: "Analysis execution log",
            format: "log",
            required: false
          }
        ],

        commands: [
          'echo "Starting data analysis..." | tee "${WF_OUTPUT_ANALYSIS_LOG}"',
          'echo "# Data Analysis Report" > "${WF_OUTPUT_DATA_ANALYSIS_MD}"',
          'echo "" >> "${WF_OUTPUT_DATA_ANALYSIS_MD}"',
          'echo "## Input Data" >> "${WF_OUTPUT_DATA_ANALYSIS_MD}"',
          'echo "- Data file: ${INPUT_DATA_FILE}" >> "${WF_OUTPUT_DATA_ANALYSIS_MD}"',
          'echo "- Metadata file: ${INPUT_METADATA_FILE}" >> "${WF_OUTPUT_DATA_ANALYSIS_MD}"',
          'echo "" >> "${WF_OUTPUT_DATA_ANALYSIS_MD}"',
          'echo "## Analysis Results" >> "${WF_OUTPUT_DATA_ANALYSIS_MD}"',
          'echo "- File size: $(wc -c < "${INPUT_DATA_FILE}") bytes" >> "${WF_OUTPUT_DATA_ANALYSIS_MD}"',
          'echo "- JSON structure: Valid" >> "${WF_OUTPUT_DATA_ANALYSIS_MD}"',
          'echo "- Item count: $(jq \'.items | length\' "${INPUT_DATA_FILE}" 2>/dev/null || echo "Unknown")" >> "${WF_OUTPUT_DATA_ANALYSIS_MD}"',
          'echo "" >> "${WF_OUTPUT_DATA_ANALYSIS_MD}"',
          'echo "## Conclusion" >> "${WF_OUTPUT_DATA_ANALYSIS_MD}"',
          'echo "Data analysis completed successfully using enhanced file management." >> "${WF_OUTPUT_DATA_ANALYSIS_MD}"',
          'echo "Analysis completed" | tee -a "${WF_OUTPUT_ANALYSIS_LOG}"'
        ]
      }
    ]
  };
}

async function demonstrateFileManagement() {
  console.log("🚀 Enhanced Workflow Runner v2 - File Management Demonstration");
  console.log("=".repeat(70));

  try {
    // Create demo workflow
    const workflow = await createDemoWorkflow();
    console.log(`📋 Created demo workflow: ${workflow.name}`);

    // Initialize file manager
    const fileManager = new YAMLFileManager(workflow.fileManagement!);
    console.log(`🗂️  File management initialized with ${workflow.fileManagement!.strategy} strategy`);

    // Create execution context
    const now = new Date();
    const timestamp = now.toISOString().replace(/[:.]/g, '-').replace(/T/, '_').split('.')[0];

    const context: ExecutionContext = {
      workflowName: workflow.name,
      executionId: `demo-${timestamp}`,
      timestamp,
      date: now.toISOString().split('T')[0],
      time: now.toTimeString().split(' ')[0].replace(/:/g, '-'),
      env: "development",
      interactive: true,
      batch: false,
      outputDir: "./demo-output",
      variables: {}
    };

    console.log(`🎯 Execution context: ${context.executionId}`);

    // Demonstrate each step
    for (let i = 0; i < workflow.steps.length; i++) {
      const step = workflow.steps[i];
      console.log(`\n📍 Step ${i + 1}: ${step.name}`);
      console.log(`   Type: ${step.type}`);
      console.log(`   Description: ${step.description}`);

      // Update context for this step
      context.stepName = step.name;

      // Generate environment variables
      const envVars = fileManager.generateFileVars(step, context);
      console.log(`   🔧 Environment variables (${Object.keys(envVars).length}):`);

      // Show file outputs
      if (step.fileOutputs) {
        console.log(`   📤 File outputs (${step.fileOutputs.length}):`);
        for (const output of step.fileOutputs) {
          const resolvedPath = fileManager.resolvePath(output, context);
          console.log(`      ${output.name} -> ${resolvedPath}`);
          console.log(`         Category: ${output.category}, Format: ${output.format}`);
        }
      }

      // Show file inputs
      if (step.fileInputs) {
        console.log(`   📥 File inputs (${step.fileInputs.length}):`);
        for (const input of step.fileInputs) {
          console.log(`      ${input.file} from step '${input.step}' -> ${input.variable}`);
        }
      }

      // Create output directories
      if (step.fileOutputs) {
        for (const output of step.fileOutputs) {
          const outputPath = fileManager.resolvePath(output, context);
          await fileManager.ensurePath(outputPath);
        }
      }

      // Simulate step execution by creating some output files
      if (step.name === "generate_data") {
        // Create sample data
        const dataPath = envVars['WF_OUTPUT_SAMPLE_DATA_JSON'];
        const sampleData = {
          demo: true,
          timestamp: new Date().toISOString(),
          items: [
            { id: 1, name: "test" },
            { id: 2, name: "demo" }
          ]
        };
        await fileManager.writeFile(dataPath, JSON.stringify(sampleData, null, 2));

        const metadataPath = envVars['WF_OUTPUT_METADATA_TXT'];
        await fileManager.writeFile(metadataPath, `Generated at: ${new Date().toISOString()}\nItem count: 2`);

        console.log(`   ✅ Generated sample files`);
      }

      if (step.name === "analyze_data") {
        // Create analysis report
        const analysisPath = envVars['WF_OUTPUT_DATA_ANALYSIS_MD'];
        const analysisContent = `# Data Analysis Report

## Input Data
- Data file: ${envVars['INPUT_DATA_FILE']}
- Metadata file: ${envVars['INPUT_METADATA_FILE']}

## Analysis Results
- File management: Enhanced YAML-driven system
- Categories: Structured organization
- Validation: Automatic format checking

## Conclusion
Data analysis completed successfully using enhanced file management.
The new system provides:
- Declarative file configuration
- Automatic path resolution
- Category-based organization
- Built-in validation
`;
        await fileManager.writeFile(analysisPath, analysisContent);

        console.log(`   ✅ Generated analysis report`);
      }

      // Process step outputs
      if (step.fileOutputs) {
        const result = await fileManager.processStepOutputs(step, context);
        console.log(`   📊 Output processing: ${result.summary.succeeded}/${result.summary.total} successful`);
      }
    }

    // Final summary
    console.log(`\n🎉 Demonstration completed successfully!`);
    console.log(`📁 Output directory: ${context.outputDir}`);
    console.log(`🔍 Files created with structured organization:`);

    // Show the file structure
    const { exec } = await import('child_process');
    const { promisify } = await import('util');
    const execAsync = promisify(exec);

    try {
      const { stdout } = await execAsync(`find ${context.outputDir} -type f 2>/dev/null || echo "Output directory not found"`);
      if (stdout.trim()) {
        stdout.trim().split('\n').forEach(file => {
          console.log(`   📄 ${file}`);
        });
      }
    } catch (error) {
      console.log(`   ⚠️  Could not list files: ${error.message}`);
    }

    console.log(`\n✨ Key benefits demonstrated:`);
    console.log(`   🎯 Declarative file management in YAML`);
    console.log(`   📁 Automatic directory structure creation`);
    console.log(`   🔗 File dependency resolution between steps`);
    console.log(`   ✅ Built-in validation and metadata tracking`);
    console.log(`   🗂️  Category-based file organization`);

  } catch (error) {
    console.error(`❌ Demonstration failed: ${error.message}`);
    console.error(error.stack);
  }
}

// Run the demonstration
demonstrateFileManagement();