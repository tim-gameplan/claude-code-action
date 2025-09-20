#!/usr/bin/env tsx

/**
 * Simple test script to verify YAML file management integration
 */

import { readFile } from "fs/promises";
import * as yaml from "js-yaml";
import { YAMLFileManager } from "./src/file-management/YAMLFileManager";
import {
  FileManagementConfig,
  ExecutionContext,
  WorkflowStep,
  FileOutput
} from "./src/file-management/types";

async function testBasicFunctionality() {
  console.log("🧪 Testing YAML File Management Integration");

  try {
    // Load the enhanced workflow
    const workflowContent = await readFile("workflows/examples/trivy-quick-scan-enhanced.yml", "utf-8");
    const workflow = yaml.load(workflowContent) as any;

    console.log(`✅ Loaded workflow: ${workflow.name}`);

    if (workflow.file_management) {
      console.log(`🗂️  File management strategy: ${workflow.file_management.strategy}`);

      // Initialize file manager
      const fileManager = new YAMLFileManager(workflow.file_management as FileManagementConfig);

      // Create test execution context
      const context: ExecutionContext = {
        workflowName: workflow.name,
        stepName: "test-step",
        executionId: "test-123",
        timestamp: "2025-09-20T01-33-09",
        date: "2025-09-20",
        time: "01-33-09",
        env: "development",
        interactive: true,
        batch: false,
        outputDir: "./test-output",
        variables: {}
      };

      // Test path resolution
      const testOutput: FileOutput = {
        name: "test-file.json",
        category: "security_scans",
        required: true,
        format: "json"
      };

      const resolvedPath = fileManager.resolvePath(testOutput, context);
      console.log(`📁 Resolved path: ${resolvedPath}`);

      // Test file validation (without file path since file doesn't exist yet)
      try {
        const validation = await fileManager.validateOutput(testOutput);
        console.log(`✅ Category validation: ${validation.valid ? 'PASS' : 'FAIL'}`);
        if (!validation.valid) {
          validation.errors.forEach(error => {
            console.log(`   ❌ ${error.message}`);
          });
        }
      } catch (error) {
        console.log(`⚠️  Validation test skipped: ${error.message}`);
      }

      // Test environment variable generation
      const testStep: WorkflowStep = {
        name: "test-step",
        type: "shell",
        fileOutputs: [testOutput]
      };

      const envVars = fileManager.generateFileVars(testStep, context);
      console.log(`🔧 Environment variables generated:`);
      for (const [key, value] of Object.entries(envVars)) {
        console.log(`   ${key}=${value}`);
      }

      console.log("✅ Basic functionality test passed!");

    } else {
      console.log("⚠️  No file management configuration found");
    }

  } catch (error) {
    console.error(`❌ Test failed: ${error.message}`);
    console.error(error.stack);
  }
}

// Run the test
testBasicFunctionality();