#!/bin/bash

# Comprehensive Workflow Test Suite Runner
# Executes all test cases and generates comprehensive reports

set -e

# Ensure we're using bash version that supports associative arrays
if [ -z "${BASH_VERSION}" ] || [ "${BASH_VERSION%%.*}" -lt 4 ]; then
    echo "Error: This script requires Bash 4.0 or later for associative arrays"
    echo "Current version: ${BASH_VERSION:-unknown}"
    exit 1
fi

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
PURPLE='\033[0;35m'
NC='\033[0m' # No Color

# Configuration
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
TEST_RESULTS_DIR="$PROJECT_ROOT/test-results"
TEST_SUITE_DIR="$PROJECT_ROOT/test-suite"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
SUITE_RUN_DIR="$TEST_RESULTS_DIR/suite-${TIMESTAMP}"

# Test configuration
declare -A TEST_CASES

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

print_info() {
    print_status "$PURPLE" "ℹ️  $1"
}

# Initialize test suite
init_test_suite() {
    print_header "WORKFLOW TEST SUITE INITIALIZATION"

    # Create directories
    mkdir -p "$TEST_RESULTS_DIR"
    mkdir -p "$SUITE_RUN_DIR"
    mkdir -p "$TEST_SUITE_DIR"

    print_info "Test suite directory: $SUITE_RUN_DIR"
    print_info "Project root: $PROJECT_ROOT"

    # Create test repositories
    create_test_repositories
}

# Create test repositories for different scenarios
create_test_repositories() {
    print_status "$BLUE" "🏗️  Creating test repositories..."

    local test_repos_dir="$TEST_SUITE_DIR/test-repos"
    rm -rf "$test_repos_dir"
    mkdir -p "$test_repos_dir"

    # Test Case 1: Clean repository (minimal issues)
    local clean_repo="$test_repos_dir/clean-repo"
    mkdir -p "$clean_repo"
    cd "$clean_repo"
    git init
    echo "console.log('Hello World');" > app.js
    echo '{"name": "test-app", "version": "1.0.0"}' > package.json
    echo "# Test Application" > README.md
    mkdir -p test
    echo "// Basic test" > test/app.test.js
    git add .
    git commit -m "Initial commit: clean application setup"

    # Test Case 2: Vulnerable repository (security issues)
    local vuln_repo="$test_repos_dir/vulnerable-repo"
    mkdir -p "$vuln_repo"
    cd "$vuln_repo"
    git init
    echo 'const express = require("express");' > app.js
    echo 'const _ = require("lodash");' >> app.js
    echo 'console.log("Server starting...");' >> app.js
    echo '{"dependencies": {"lodash": "3.0.0", "express": "3.0.0"}}' > package.json
    echo "password=super_secret_password" > .env
    echo "api_key=12345-abcde-secret-key" >> config.json
    git add .
    git commit -m "Add vulnerable dependencies and secrets"

    # Test Case 3: Feature branch (large changes)
    local feature_repo="$test_repos_dir/feature-repo"
    mkdir -p "$feature_repo"
    cd "$feature_repo"
    git init
    echo "Initial application code" > main.js
    git add .
    git commit -m "Initial commit"

    # Create feature branch with large changes
    git checkout -b feature/new-api
    echo "// New API implementation" > api.js
    for i in {1..300}; do
        echo "// Line $i of extensive new API code" >> api.js
    done
    echo "Major refactoring of core components" > core.js
    for i in {1..150}; do
        echo "// Refactored line $i" >> core.js
    done
    git add .
    git commit -m "feat: implement comprehensive new API with major refactoring"

    # Test Case 4: Well-structured repository (high quality)
    local quality_repo="$test_repos_dir/quality-repo"
    mkdir -p "$quality_repo"
    cd "$quality_repo"
    git init
    mkdir -p src test docs config

    # Source files
    echo "// Well-documented main module" > src/main.js
    echo "// Service layer with proper separation" > src/service.js
    echo "// Data access layer" > src/data.js

    # Test files
    echo "// Comprehensive test suite for main" > test/main.test.js
    echo "// Service layer tests" > test/service.test.js
    echo "// Integration tests" > test/integration.test.js

    # Documentation
    echo "# High-Quality Project" > docs/README.md
    echo "## Architecture Overview" >> docs/README.md
    echo "## API Documentation" > docs/api.md

    # Configuration
    echo '{"scripts": {"test": "jest", "lint": "eslint"}}' > package.json
    echo 'module.exports = { testEnvironment: "node" };' > jest.config.js

    git add .
    git commit -m "Create well-structured project with comprehensive testing"

    cd "$PROJECT_ROOT"
    print_success "Test repositories created successfully"
}

# Define test cases
define_test_cases() {
    # Trivy Quick Scan Tests
    TEST_CASES["trivy-clean"]="workflows/trivy-quick-scan.yml:$TEST_SUITE_DIR/test-repos/clean-repo:trivy-quick-scan"
    TEST_CASES["trivy-vuln"]="workflows/trivy-quick-scan.yml:$TEST_SUITE_DIR/test-repos/vulnerable-repo:trivy-quick-scan"

    # Release Readiness Tests
    TEST_CASES["release-clean"]="workflows/release-readiness-intelligence.yml:$TEST_SUITE_DIR/test-repos/clean-repo:release-readiness-intelligence"
    TEST_CASES["release-feature"]="workflows/release-readiness-intelligence.yml:$TEST_SUITE_DIR/test-repos/feature-repo:release-readiness-intelligence"

    # Code Quality Tests
    TEST_CASES["quality-clean"]="workflows/code-quality.yml:$TEST_SUITE_DIR/test-repos/clean-repo:code-quality"
    TEST_CASES["quality-structured"]="workflows/code-quality.yml:$TEST_SUITE_DIR/test-repos/quality-repo:code-quality"
}

# Execute individual test case
run_test_case() {
    local test_name="$1"
    local test_spec="${TEST_CASES[$test_name]}"

    if [ -z "$test_spec" ]; then
        print_error "Unknown test case: $test_name"
        return 1
    fi

    IFS=':' read -r workflow_file target_dir workflow_type <<< "$test_spec"

    print_status "$BLUE" "🧪 Running test case: $test_name"
    print_info "Workflow: $workflow_file"
    print_info "Target: $target_dir"
    print_info "Type: $workflow_type"

    local test_output_dir="$SUITE_RUN_DIR/$test_name"
    mkdir -p "$test_output_dir"

    # Execute test using our test framework
    if "$SCRIPT_DIR/test-workflow.sh" "$workflow_file" "$test_name" "$target_dir" > "$test_output_dir/execution.log" 2>&1; then
        print_success "Test execution completed: $test_name"

        # Validate output using validation script
        local validation_output="$test_output_dir/validation-report.txt"
        local workflow_output_dir=$(find "$TEST_RESULTS_DIR" -name "${test_name}_*" -type d | sort | tail -1)

        if [ -d "$workflow_output_dir/workflow-output" ]; then
            if node "$SCRIPT_DIR/validate-workflow-output.js" "$workflow_output_dir/workflow-output" "$workflow_type" "$validation_output"; then
                print_success "Output validation passed: $test_name"
                echo "PASS" > "$test_output_dir/status.txt"
            else
                print_warning "Output validation failed: $test_name"
                echo "VALIDATION_FAILED" > "$test_output_dir/status.txt"
            fi
        else
            print_warning "Workflow output directory not found for validation: $test_name"
            echo "NO_OUTPUT" > "$test_output_dir/status.txt"
        fi
    else
        print_error "Test execution failed: $test_name"
        echo "EXECUTION_FAILED" > "$test_output_dir/status.txt"
    fi

    echo "$test_name:$(cat "$test_output_dir/status.txt")" >> "$SUITE_RUN_DIR/results.txt"
}

# Generate comprehensive test report
generate_test_report() {
    print_header "GENERATING TEST SUITE REPORT"

    local report_file="$SUITE_RUN_DIR/test-suite-report.md"

    {
        echo "# Workflow Test Suite Report"
        echo
        echo "**Generated:** $(date)"
        echo "**Test Suite Run:** $TIMESTAMP"
        echo "**Project:** Enhanced Workflow Runner"
        echo

        # Summary statistics
        local total_tests=$(wc -l < "$SUITE_RUN_DIR/results.txt" 2>/dev/null || echo "0")
        local passed_tests=$(grep -c ":PASS" "$SUITE_RUN_DIR/results.txt" 2>/dev/null || echo "0")
        local failed_tests=$(grep -c ":EXECUTION_FAILED" "$SUITE_RUN_DIR/results.txt" 2>/dev/null || echo "0")
        local validation_failed=$(grep -c ":VALIDATION_FAILED" "$SUITE_RUN_DIR/results.txt" 2>/dev/null || echo "0")
        local no_output=$(grep -c ":NO_OUTPUT" "$SUITE_RUN_DIR/results.txt" 2>/dev/null || echo "0")

        echo "## Test Summary"
        echo
        echo "| Metric | Count |"
        echo "|--------|-------|"
        echo "| Total Tests | $total_tests |"
        echo "| Passed | $passed_tests |"
        echo "| Execution Failed | $failed_tests |"
        echo "| Validation Failed | $validation_failed |"
        echo "| No Output | $no_output |"
        echo

        # Success rate
        if [ "$total_tests" -gt 0 ]; then
            local success_rate=$((passed_tests * 100 / total_tests))
            echo "**Success Rate:** $success_rate%"
        else
            echo "**Success Rate:** N/A"
        fi
        echo

        # Individual test results
        echo "## Test Results"
        echo

        if [ -f "$SUITE_RUN_DIR/results.txt" ]; then
            while IFS=':' read -r test_name status; do
                local status_icon="❓"
                case "$status" in
                    "PASS") status_icon="✅" ;;
                    "EXECUTION_FAILED") status_icon="❌" ;;
                    "VALIDATION_FAILED") status_icon="⚠️" ;;
                    "NO_OUTPUT") status_icon="🔍" ;;
                esac

                echo "### $status_icon $test_name"
                echo "**Status:** $status"

                # Include validation report if available
                local test_dir="$SUITE_RUN_DIR/$test_name"
                if [ -f "$test_dir/validation-report.txt" ]; then
                    echo
                    echo "**Validation Details:**"
                    echo '```'
                    head -20 "$test_dir/validation-report.txt"
                    echo '```'
                fi
                echo
            done < "$SUITE_RUN_DIR/results.txt"
        fi

        echo "## Test Execution Logs"
        echo
        echo "Detailed execution logs are available in the following directories:"
        echo

        find "$SUITE_RUN_DIR" -name "execution.log" | while read -r log_file; do
            local test_name=$(basename $(dirname "$log_file"))
            echo "- **$test_name:** \`$log_file\`"
        done

    } > "$report_file"

    print_success "Test report generated: $report_file"

    # Also generate a summary for console output
    echo
    print_header "TEST SUITE SUMMARY"
    echo "Report Location: $report_file"
    echo "Total Tests: $total_tests"
    echo "Passed: $passed_tests"
    echo "Failed: $failed_tests"
    echo "Validation Issues: $validation_failed"

    if [ "$total_tests" -gt 0 ]; then
        local success_rate=$((passed_tests * 100 / total_tests))
        echo "Success Rate: $success_rate%"
    fi
}

# Main execution
main() {
    local run_specific_test=""

    # Parse command line arguments
    while [[ $# -gt 0 ]]; do
        case $1 in
            --test)
                run_specific_test="$2"
                shift 2
                ;;
            --help|-h)
                echo "Usage: $0 [--test TEST_NAME]"
                echo
                echo "Available tests:"
                define_test_cases
                for test_name in "${!TEST_CASES[@]}"; do
                    echo "  $test_name"
                done
                exit 0
                ;;
            *)
                echo "Unknown option: $1"
                exit 1
                ;;
        esac
    done

    print_header "ENHANCED WORKFLOW RUNNER TEST SUITE"

    # Initialize test environment
    init_test_suite

    # Define all test cases
    define_test_cases

    # Initialize results file
    > "$SUITE_RUN_DIR/results.txt"

    # Run tests
    if [ -n "$run_specific_test" ]; then
        print_info "Running specific test: $run_specific_test"
        run_test_case "$run_specific_test"
    else
        print_info "Running all test cases..."
        for test_name in "${!TEST_CASES[@]}"; do
            run_test_case "$test_name"
        done
    fi

    # Generate final report
    generate_test_report

    # Determine exit code based on results
    local failed_count=$(grep -c ":EXECUTION_FAILED\|:VALIDATION_FAILED\|:NO_OUTPUT" "$SUITE_RUN_DIR/results.txt" 2>/dev/null || echo "0")

    if [ "$failed_count" -eq 0 ]; then
        print_success "All tests passed successfully!"
        exit 0
    else
        print_error "$failed_count test(s) failed"
        exit 1
    fi
}

# Run main function
main "$@"