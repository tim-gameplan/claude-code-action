#!/bin/bash

# Enhanced Workflow Runner Test Framework
# Usage: ./test-workflow.sh <workflow-file> <test-name> [target-directory]

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Configuration
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
TEST_RESULTS_DIR="$PROJECT_ROOT/test-results"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)

# Function to print colored output
print_status() {
    local color=$1
    local message=$2
    echo -e "${color}${message}${NC}"
}

print_header() {
    echo
    print_status "$BLUE" "=================================================="
    print_status "$BLUE" "$1"
    print_status "$BLUE" "=================================================="
    echo
}

print_success() {
    print_status "$GREEN" "✅ $1"
}

print_warning() {
    print_status "$YELLOW" "⚠️  $1"
}

print_error() {
    print_status "$RED" "❌ $1"
}

# Function to show usage
show_usage() {
    echo "Usage: $0 <workflow-file> <test-name> [target-directory]"
    echo
    echo "Examples:"
    echo "  $0 workflows/trivy-quick-scan.yml trivy-test-clean"
    echo "  $0 workflows/release-readiness-intelligence.yml release-test /path/to/test/repo"
    echo
    echo "Available workflows:"
    find "$PROJECT_ROOT/workflows" -name "*.yml" | sed 's|.*/||' | sort
    exit 1
}

# Validate inputs
if [ $# -lt 2 ]; then
    show_usage
fi

WORKFLOW_FILE="$1"
TEST_NAME="$2"
TARGET_DIR="${3:-$PWD}"

# Validate workflow file exists
if [ ! -f "$WORKFLOW_FILE" ]; then
    if [ -f "$PROJECT_ROOT/$WORKFLOW_FILE" ]; then
        WORKFLOW_FILE="$PROJECT_ROOT/$WORKFLOW_FILE"
    else
        print_error "Workflow file not found: $WORKFLOW_FILE"
        exit 1
    fi
fi

# Validate target directory exists
if [ ! -d "$TARGET_DIR" ]; then
    print_error "Target directory not found: $TARGET_DIR"
    exit 1
fi

# Create test session directory
TEST_SESSION_DIR="$TEST_RESULTS_DIR/${TEST_NAME}_${TIMESTAMP}"
mkdir -p "$TEST_SESSION_DIR"

print_header "WORKFLOW TEST EXECUTION"
echo "Test Name: $TEST_NAME"
echo "Workflow: $WORKFLOW_FILE"
echo "Target Directory: $TARGET_DIR"
echo "Test Session: $TEST_SESSION_DIR"
echo "Timestamp: $TIMESTAMP"

# Change to target directory for execution
cd "$TARGET_DIR"

print_header "PRE-EXECUTION SETUP"

# Create pre-execution snapshot
print_status "$BLUE" "📸 Creating pre-execution snapshot..."
find . -type f > "$TEST_SESSION_DIR/files-before.txt" 2>/dev/null || true
du -sh . > "$TEST_SESSION_DIR/size-before.txt" 2>/dev/null || true

# Capture environment info
echo "=== ENVIRONMENT INFO ===" > "$TEST_SESSION_DIR/environment.txt"
echo "Date: $(date)" >> "$TEST_SESSION_DIR/environment.txt"
echo "PWD: $PWD" >> "$TEST_SESSION_DIR/environment.txt"
echo "Node Version: $(node --version 2>/dev/null || echo 'Not available')" >> "$TEST_SESSION_DIR/environment.txt"
echo "NPX Version: $(npx --version 2>/dev/null || echo 'Not available')" >> "$TEST_SESSION_DIR/environment.txt"
echo "Git Status:" >> "$TEST_SESSION_DIR/environment.txt"
git status --porcelain >> "$TEST_SESSION_DIR/environment.txt" 2>/dev/null || echo "Not a git repository" >> "$TEST_SESSION_DIR/environment.txt"

print_success "Pre-execution setup completed"

print_header "WORKFLOW EXECUTION"

# Set up output directory for this test
TEST_OUTPUT_DIR="$TEST_SESSION_DIR/workflow-output"
mkdir -p "$TEST_OUTPUT_DIR"

# Build workflow execution command
WORKFLOW_CMD="npx tsx \"$PROJECT_ROOT/src/enhanced-workflow-runner.ts\""
WORKFLOW_CMD="$WORKFLOW_CMD --workflow \"$WORKFLOW_FILE\""
WORKFLOW_CMD="$WORKFLOW_CMD --output \"$TEST_OUTPUT_DIR\""
WORKFLOW_CMD="$WORKFLOW_CMD --verbose"
WORKFLOW_CMD="$WORKFLOW_CMD --log-file \"$TEST_SESSION_DIR/workflow-execution.log\""
WORKFLOW_CMD="$WORKFLOW_CMD --show-commands true"

print_status "$BLUE" "🚀 Executing workflow with command:"
echo "   $WORKFLOW_CMD"
echo

# Execute workflow with time measurement
START_TIME=$(date +%s)
print_status "$BLUE" "⏱️  Start Time: $(date)"

# Execute and capture output
if eval "$WORKFLOW_CMD" > "$TEST_SESSION_DIR/workflow-stdout.log" 2> "$TEST_SESSION_DIR/workflow-stderr.log"; then
    WORKFLOW_SUCCESS=true
    print_success "Workflow execution completed successfully"
else
    WORKFLOW_SUCCESS=false
    print_error "Workflow execution failed"
fi

END_TIME=$(date +%s)
EXECUTION_TIME=$((END_TIME - START_TIME))
print_status "$BLUE" "⏱️  End Time: $(date)"
print_status "$BLUE" "⏱️  Total Execution Time: ${EXECUTION_TIME} seconds"

# Save execution timing
echo "Start Time: $(date -d @$START_TIME)" > "$TEST_SESSION_DIR/timing.txt"
echo "End Time: $(date -d @$END_TIME)" >> "$TEST_SESSION_DIR/timing.txt"
echo "Execution Time: ${EXECUTION_TIME} seconds" >> "$TEST_SESSION_DIR/timing.txt"

print_header "POST-EXECUTION ANALYSIS"

# Create post-execution snapshot
print_status "$BLUE" "📸 Creating post-execution snapshot..."
find . -type f > "$TEST_SESSION_DIR/files-after.txt" 2>/dev/null || true
du -sh . > "$TEST_SESSION_DIR/size-after.txt" 2>/dev/null || true

# Generate file diff report
if [ -f "$TEST_SESSION_DIR/files-before.txt" ] && [ -f "$TEST_SESSION_DIR/files-after.txt" ]; then
    comm -13 "$TEST_SESSION_DIR/files-before.txt" "$TEST_SESSION_DIR/files-after.txt" > "$TEST_SESSION_DIR/files-created.txt"
    CREATED_COUNT=$(wc -l < "$TEST_SESSION_DIR/files-created.txt")
    print_status "$BLUE" "📁 Files created during execution: $CREATED_COUNT"

    if [ $CREATED_COUNT -gt 0 ]; then
        echo "Created files:" >> "$TEST_SESSION_DIR/file-analysis.txt"
        cat "$TEST_SESSION_DIR/files-created.txt" >> "$TEST_SESSION_DIR/file-analysis.txt"
    fi
fi

# Analyze workflow output directory
if [ -d "$TEST_OUTPUT_DIR" ]; then
    print_status "$BLUE" "📊 Analyzing workflow output..."

    # List all files in output directory
    find "$TEST_OUTPUT_DIR" -type f > "$TEST_SESSION_DIR/output-files.txt"
    OUTPUT_FILE_COUNT=$(wc -l < "$TEST_SESSION_DIR/output-files.txt")
    print_status "$BLUE" "📁 Output files created: $OUTPUT_FILE_COUNT"

    # Generate file size report
    echo "=== OUTPUT FILE ANALYSIS ===" > "$TEST_SESSION_DIR/output-analysis.txt"
    echo "Output Directory: $TEST_OUTPUT_DIR" >> "$TEST_SESSION_DIR/output-analysis.txt"
    echo "File Count: $OUTPUT_FILE_COUNT" >> "$TEST_SESSION_DIR/output-analysis.txt"
    echo "" >> "$TEST_SESSION_DIR/output-analysis.txt"

    if [ $OUTPUT_FILE_COUNT -gt 0 ]; then
        echo "Files Created:" >> "$TEST_SESSION_DIR/output-analysis.txt"
        while IFS= read -r file; do
            if [ -f "$file" ]; then
                size=$(du -h "$file" | cut -f1)
                relative_path=$(echo "$file" | sed "s|$TEST_OUTPUT_DIR/||")
                echo "  $relative_path ($size)" >> "$TEST_SESSION_DIR/output-analysis.txt"
            fi
        done < "$TEST_SESSION_DIR/output-files.txt"
    fi
else
    print_warning "Workflow output directory not found: $TEST_OUTPUT_DIR"
fi

# Check for common error patterns
print_status "$BLUE" "🔍 Checking for common issues..."
if [ -f "$TEST_SESSION_DIR/workflow-stderr.log" ]; then
    if grep -q "Error\|ERROR\|Failed\|FAILED" "$TEST_SESSION_DIR/workflow-stderr.log"; then
        print_warning "Errors detected in stderr log"
        echo "Error patterns found:" >> "$TEST_SESSION_DIR/error-analysis.txt"
        grep -n "Error\|ERROR\|Failed\|FAILED" "$TEST_SESSION_DIR/workflow-stderr.log" >> "$TEST_SESSION_DIR/error-analysis.txt" || true
    fi
fi

print_header "TEST SUMMARY"

# Generate test summary
{
    echo "=== WORKFLOW TEST SUMMARY ==="
    echo "Test Name: $TEST_NAME"
    echo "Workflow: $WORKFLOW_FILE"
    echo "Target Directory: $TARGET_DIR"
    echo "Execution Time: ${EXECUTION_TIME} seconds"
    echo "Success: $WORKFLOW_SUCCESS"
    echo "Files Created: ${CREATED_COUNT:-0}"
    echo "Output Files: ${OUTPUT_FILE_COUNT:-0}"
    echo "Test Session: $TEST_SESSION_DIR"
    echo "Timestamp: $TIMESTAMP"
} > "$TEST_SESSION_DIR/summary.txt"

# Display summary
cat "$TEST_SESSION_DIR/summary.txt"

if [ "$WORKFLOW_SUCCESS" = true ]; then
    print_success "Test completed successfully!"

    # Create symlink to latest test
    rm -f "$TEST_RESULTS_DIR/latest-$TEST_NAME"
    ln -sf "$TEST_SESSION_DIR" "$TEST_RESULTS_DIR/latest-$TEST_NAME"

    exit 0
else
    print_error "Test failed!"
    echo
    print_status "$YELLOW" "Error details:"
    if [ -f "$TEST_SESSION_DIR/workflow-stderr.log" ]; then
        tail -10 "$TEST_SESSION_DIR/workflow-stderr.log"
    fi

    exit 1
fi