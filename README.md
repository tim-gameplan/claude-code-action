![Claude Code Action responding to a comment](https://github.com/user-attachments/assets/1d60c2e9-82ed-4ee5-b749-f9e021c85f4d)

# Claude Code Action

A **dual-purpose AI automation system** that works both as a GitHub Action for PR/issue automation AND as a standalone YAML workflow runner for any environment. This enables consistent AI-powered analysis from local development to production CI/CD pipelines.

## 🎯 **Two Modes of Operation**

### **GitHub Action Mode** (Traditional)

Automated PR and issue processing within GitHub workflows:

```yaml
- uses: anthropic-ai/claude-code-action@main
  with:
    anthropic_api_key: ${{ secrets.ANTHROPIC_API_KEY }}
    prompt: "Review this PR for security issues"
```

### **Standalone Workflow Mode** (Enhanced v2)

Execute YAML-defined AI workflows with advanced file management:

```bash
# 🆕 Enhanced Workflow Runner v2 (Primary Interface)
npx tsx src/cli-v2.ts run workflows/trivy-security-scan.yml
npx tsx src/cli-v2.ts run workflows/enterprise-cve-resolution.yml --verbose

# Workflow validation and information
npx tsx src/cli-v2.ts validate workflows/workflow-name.yml
npx tsx src/cli-v2.ts info workflows/workflow-name.yml

# Advanced execution modes
npx tsx src/cli-v2.ts run workflows/path-strategy-test.yml --dry-run
npx tsx src/cli-v2.ts run workflows/technical-debt-intelligence-enhanced.yml --validate-only

# Custom output and logging
npx tsx src/cli-v2.ts run workflows/trivy-quick-scan.yml --output-dir ./custom-output --silent
```

**🆕 Enhanced v2 Features** - Advanced workflow execution with:

- **YAML-driven file management** with declarative configuration
- **Structured output organization** with category-based file placement
- **Environment variable injection** for seamless script integration
- **File validation engine** with format checking and constraints
- **Retention policies** and automated cleanup capabilities
- **5+ security tools** (Trivy, GitLeaks, Semgrep, Bandit, Gosec, etc.)
- **AI-powered correlation** and deduplication across tools
- **Intelligent auto-remediation** with backup and verification
- **Executive dashboards** with business metrics and ROI analysis

> 📘 **[See Complete Documentation Hub →](./docs/README.md)**
>
> 🚀 **[Advanced Workflow Development →](./docs/research/README.md)** - Research and roadmap for next-generation AI-powered development intelligence

---

## **GitHub Action Features**

- 🎯 **Intelligent Mode Detection**: Automatically selects the appropriate execution mode based on your workflow context—no configuration needed
- 🤖 **Interactive Code Assistant**: Claude can answer questions about code, architecture, and programming
- 🔍 **Code Review**: Analyzes PR changes and suggests improvements
- ✨ **Code Implementation**: Can implement simple fixes, refactoring, and even new features
- 💬 **PR/Issue Integration**: Works seamlessly with GitHub comments and PR reviews
- 🛠️ **Flexible Tool Access**: Access to GitHub APIs and file operations (additional tools can be enabled via configuration)
- 📋 **Progress Tracking**: Visual progress indicators with checkboxes that dynamically update as Claude completes tasks
- 🏃 **Runs on Your Infrastructure**: The action executes entirely on your own GitHub runner (Anthropic API calls go to your chosen provider)
- ⚙️ **Simplified Configuration**: Unified `prompt` and `claude_args` inputs provide clean, powerful configuration aligned with Claude Code SDK

## 📦 Upgrading from v0.x?

**See our [Migration Guide](./docs/migration-guide.md)** for step-by-step instructions on updating your workflows to v1.0. The new version simplifies configuration while maintaining compatibility with most existing setups.

## Quickstart

The easiest way to set up this action is through [Claude Code](https://claude.ai/code) in the terminal. Just open `claude` and run `/install-github-app`.

This command will guide you through setting up the GitHub app and required secrets.

**Note**:

- You must be a repository admin to install the GitHub app and add secrets
- This quickstart method is only available for direct Anthropic API users. For AWS Bedrock or Google Vertex AI setup, see [docs/cloud-providers.md](./docs/cloud-providers.md).

## 📚 Solutions & Use Cases

Looking for specific automation patterns? Check our **[Solutions Guide](./docs/solutions.md)** for complete working examples including:

- **🔍 Automatic PR Code Review** - Full review automation
- **📂 Path-Specific Reviews** - Trigger on critical file changes
- **👥 External Contributor Reviews** - Special handling for new contributors
- **📝 Custom Review Checklists** - Enforce team standards
- **🔄 Scheduled Maintenance** - Automated repository health checks
- **🏷️ Issue Triage & Labeling** - Automatic categorization
- **📖 Documentation Sync** - Keep docs updated with code changes
- **🔒 Security-Focused Reviews** - OWASP-aligned security analysis
- **📊 DIY Progress Tracking** - Create tracking comments in automation mode

Each solution includes complete working examples, configuration details, and expected outcomes.

## Documentation

- **[Solutions Guide](./docs/solutions.md)** - **🎯 Ready-to-use automation patterns**
- **[Migration Guide](./docs/migration-guide.md)** - **⭐ Upgrading from v0.x to v1.0**
- [Setup Guide](./docs/setup.md) - Manual setup, custom GitHub apps, and security best practices
- [Usage Guide](./docs/usage.md) - Basic usage, workflow configuration, and input parameters
- [Custom Automations](./docs/custom-automations.md) - Examples of automated workflows and custom prompts
- [Configuration](./docs/configuration.md) - MCP servers, permissions, environment variables, and advanced settings
- [Experimental Features](./docs/experimental.md) - Execution modes and network restrictions
- [Cloud Providers](./docs/cloud-providers.md) - AWS Bedrock and Google Vertex AI setup
- [Capabilities & Limitations](./docs/capabilities-and-limitations.md) - What Claude can and cannot do
- [Security](./docs/security.md) - Access control, permissions, and commit signing
- [FAQ](./docs/faq.md) - Common questions and troubleshooting

## 📖 **Documentation**

### **📋 Complete Documentation Hub**

> **[📘 Documentation Hub →](./docs/README.md)** - Complete navigation for all documentation

### **🚀 Advanced Workflow Development**

> **[📊 Research & Strategy →](./docs/research/README.md)** - Comprehensive research on next-generation workflows
>
> **[🏗️ Implementation Plans →](./docs/implementation/README.md)** - Detailed implementation guides
>
> **[📈 Progress Tracking →](./docs/tracking/README.md)** - Project management and tracking tools

### **Architecture & Design**

- [System Design Rules](./docs/architecture/SYSTEM_DESIGN_RULES.md) - Core principles for configurability and reusability
- [Workflow System Architecture](./docs/architecture/WORKFLOW_SYSTEM.md) - Technical overview of the hybrid system
- [Multi-Scanner Implementation Plan](./docs/architecture/MULTI_SCANNER_WORKFLOW_PLAN.md) - Technical design for showcase workflow

### **Usage & Configuration**

- [Configuration Examples](./docs/usage/CONFIGURATION_EXAMPLE.md) - Complete setup and usage patterns
- [Usage Examples](./docs/usage/USAGE_EXAMPLES.md) - Real-world scenarios and best practices
- [Auto-Fix Security Guide](./docs/usage/AUTO_FIX_GUIDE.md) - Intelligent vulnerability remediation

### **Development**

- [CLAUDE.md](./CLAUDE.md) - Development workflow and project conventions

## 📚 FAQ

Having issues or questions? Check out our [Frequently Asked Questions](./docs/faq.md) for solutions to common problems and detailed explanations of Claude's capabilities and limitations.

## License

This project is licensed under the MIT License—see the LICENSE file for details.
