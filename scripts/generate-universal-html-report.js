#!/usr/bin/env node

/**
 * Universal HTML Report Generator
 * Supports multiple workflow types: security, release-readiness, intelligence, etc.
 * Usage: node generate-universal-html-report.js <scan-directory> [output-file] [workflow-type]
 */

const fs = require('fs');
const path = require('path');

// Workflow configurations
const WORKFLOW_CONFIGS = {
    'security': {
        title: '🛡️ Security Assessment Report',
        subtitle: 'Trivy Security Scan Results',
        primaryColor: '#667eea',
        secondaryColor: '#764ba2',
        dataFiles: ['filesystem-scan.json', 'secrets-scan.json', 'config-scan.json'],
        analysisFiles: ['*analysis*.md', '*remediation*.md', '*dashboard*.md']
    },
    'release-readiness': {
        title: '🚀 Release Readiness Report',
        subtitle: 'Deployment Risk Assessment',
        primaryColor: '#4299e1',
        secondaryColor: '#63b3ed',
        dataFiles: ['git-analysis.json', 'environment-detection.json'],
        analysisFiles: ['*readiness*.md', '*decision*.md', '*deployment*.md']
    },
    'intelligence': {
        title: '🧠 Intelligence Analysis Report',
        subtitle: 'AI-Powered Code Analysis',
        primaryColor: '#38a169',
        secondaryColor: '#68d391',
        dataFiles: ['*.json'],
        analysisFiles: ['*.md']
    }
};

function formatMarkdownToHTML(markdown) {
    if (!markdown) return '';

    return markdown
        // Headers
        .replace(/^### (.*$)/gm, '<h3>$1</h3>')
        .replace(/^## (.*$)/gm, '<h2>$1</h2>')
        .replace(/^# (.*$)/gm, '<h1>$1</h1>')

        // Bold and italic
        .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
        .replace(/\*(.*?)\*/g, '<em>$1</em>')

        // Code blocks
        .replace(/```([\\s\\S]*?)```/g, '<pre style="background: #f4f4f4; padding: 15px; border-radius: 8px; overflow-x: auto;"><code>$1</code></pre>')
        .replace(/`(.*?)`/g, '<code style="background: #f4f4f4; padding: 2px 6px; border-radius: 4px;">$1</code>')

        // Lists
        .replace(/^- (.*$)/gm, '<li>$1</li>')
        .replace(/(<li>.*<\/li>)/g, '<ul>$1</ul>')

        // Status indicators
        .replace(/✅/g, '<span style="color: #38a169;">✅</span>')
        .replace(/⚠️/g, '<span style="color: #d69e2e;">⚠️</span>')
        .replace(/❌/g, '<span style="color: #e53e3e;">❌</span>')
        .replace(/🔥/g, '<span style="color: #dd6b20;">🔥</span>')

        // Line breaks
        .replace(/\n\n/g, '</p><p>')
        .replace(/^/, '<p>')
        .replace(/$/, '</p>')

        // Clean up empty paragraphs
        .replace(/<p><\/p>/g, '')
        .replace(/<p>\s*<h/g, '<h')
        .replace(/<\/h([1-6])>\s*<\/p>/g, '</h$1>')
        .replace(/<p>\s*<ul>/g, '<ul>')
        .replace(/<\/ul>\s*<\/p>/g, '</ul>')
        .replace(/<p>\s*<pre>/g, '<pre>')
        .replace(/<\/pre>\s*<\/p>/g, '</pre>');
}

function detectWorkflowType(scanDir) {
    // Check for security-specific files
    if (fs.existsSync(path.join(scanDir, 'filesystem-scan.json')) ||
        fs.existsSync(path.join(scanDir, 'secrets-scan.json'))) {
        return 'security';
    }

    // Check for release-readiness files
    if (fs.existsSync(path.join(scanDir, 'git-analysis.json')) ||
        fs.readdirSync(scanDir).some(f => f.includes('readiness') || f.includes('deployment'))) {
        return 'release-readiness';
    }

    // Default to intelligence
    return 'intelligence';
}

function readAnalysisFiles(scanDir, patterns) {
    let combinedContent = '';

    for (const pattern of patterns) {
        const files = fs.readdirSync(scanDir).filter(f => {
            const regex = new RegExp(pattern.replace('*', '.*'));
            return f.match(regex) && f.endsWith('.md');
        });

        for (const file of files) {
            try {
                const content = fs.readFileSync(path.join(scanDir, file), 'utf8');
                combinedContent += `\\n\\n${content}`;
            } catch (error) {
                console.warn(`Warning: Could not read ${file}:`, error.message);
            }
        }
    }

    return combinedContent;
}

function generateSecurityMetrics(scanDir) {
    const metrics = {
        vulnerabilities: 0,
        secrets: 0,
        configs: 0,
        score: 10
    };

    // Count vulnerabilities
    try {
        if (fs.existsSync(path.join(scanDir, 'filesystem-scan.json'))) {
            const vulnData = JSON.parse(fs.readFileSync(path.join(scanDir, 'filesystem-scan.json'), 'utf8'));
            metrics.vulnerabilities = (vulnData.Results || []).reduce((acc, result) =>
                acc + (result.Vulnerabilities ? result.Vulnerabilities.length : 0), 0);
        }

        if (fs.existsSync(path.join(scanDir, 'secrets-scan.json'))) {
            const secretData = JSON.parse(fs.readFileSync(path.join(scanDir, 'secrets-scan.json'), 'utf8'));
            metrics.secrets = (secretData.Results || []).reduce((acc, result) =>
                acc + (result.Secrets ? result.Secrets.length : 0), 0);
        }

        if (fs.existsSync(path.join(scanDir, 'config-scan.json'))) {
            const configData = JSON.parse(fs.readFileSync(path.join(scanDir, 'config-scan.json'), 'utf8'));
            metrics.configs = (configData.Results || []).reduce((acc, result) =>
                acc + (result.Misconfigurations ? result.Misconfigurations.length : 0), 0);
        }

        // Calculate security score
        metrics.score -= metrics.vulnerabilities * 0.5;
        metrics.score -= metrics.secrets * 1.0;
        metrics.score -= metrics.configs * 0.2;
        metrics.score = Math.max(0, Math.min(10, metrics.score));
    } catch (error) {
        console.warn('Warning: Could not calculate security metrics:', error.message);
    }

    return metrics;
}

function generateReleaseReadinessMetrics(scanDir) {
    const metrics = {
        readinessScore: 7.5,
        riskLevel: 'MODERATE',
        deploymentRecommendation: 'PROCEED WITH CAUTION',
        estimatedDuration: '15 minutes'
    };

    try {
        // Try to extract metrics from analysis files
        const analysisContent = readAnalysisFiles(scanDir, ['*readiness*.md', '*decision*.md']);

        // Simple pattern matching for common metrics
        const scoreMatch = analysisContent.match(/score[:\s]+([0-9.]+)/i);
        if (scoreMatch) {
            metrics.readinessScore = parseFloat(scoreMatch[1]);
        }

        const riskMatch = analysisContent.match(/risk[:\s]+(\\w+)/i);
        if (riskMatch) {
            metrics.riskLevel = riskMatch[1].toUpperCase();
        }
    } catch (error) {
        console.warn('Warning: Could not extract release readiness metrics:', error.message);
    }

    return metrics;
}

function generateUniversalHTMLReport(scanDir, outputFile = 'report.html', workflowType = null) {
    // Auto-detect workflow type if not provided
    if (!workflowType) {
        workflowType = detectWorkflowType(scanDir);
    }

    const config = WORKFLOW_CONFIGS[workflowType] || WORKFLOW_CONFIGS['intelligence'];
    const timestamp = new Date().toISOString();

    // Read analysis content
    const analysisContent = readAnalysisFiles(scanDir, config.analysisFiles);

    // Generate metrics based on workflow type
    let metrics = {};
    let metricsHTML = '';

    if (workflowType === 'security') {
        metrics = generateSecurityMetrics(scanDir);
        metricsHTML = `
            <div class="metric-card">
                <div class="metric-value ${metrics.score >= 8 ? 'score-excellent' : metrics.score >= 6 ? 'score-good' : 'score-warning'}">${metrics.score.toFixed(1)}/10</div>
                <div class="metric-label">Security Score</div>
            </div>
            <div class="metric-card">
                <div class="metric-value ${metrics.vulnerabilities === 0 ? 'score-excellent' : 'score-warning'}">${metrics.vulnerabilities}</div>
                <div class="metric-label">Vulnerabilities</div>
            </div>
            <div class="metric-card">
                <div class="metric-value ${metrics.secrets === 0 ? 'score-excellent' : 'score-danger'}">${metrics.secrets}</div>
                <div class="metric-label">Secrets Found</div>
            </div>
            <div class="metric-card">
                <div class="metric-value ${metrics.configs === 0 ? 'score-excellent' : 'score-good'}">${metrics.configs}</div>
                <div class="metric-label">Config Issues</div>
            </div>`;
    } else if (workflowType === 'release-readiness') {
        metrics = generateReleaseReadinessMetrics(scanDir);
        metricsHTML = `
            <div class="metric-card">
                <div class="metric-value ${metrics.readinessScore >= 8 ? 'score-excellent' : metrics.readinessScore >= 6 ? 'score-good' : 'score-warning'}">${metrics.readinessScore}/10</div>
                <div class="metric-label">Readiness Score</div>
            </div>
            <div class="metric-card">
                <div class="metric-value ${metrics.riskLevel === 'LOW' ? 'score-excellent' : metrics.riskLevel === 'MODERATE' ? 'score-good' : 'score-warning'}">${metrics.riskLevel}</div>
                <div class="metric-label">Risk Level</div>
            </div>
            <div class="metric-card">
                <div class="metric-value score-good">${metrics.deploymentRecommendation}</div>
                <div class="metric-label">Recommendation</div>
            </div>
            <div class="metric-card">
                <div class="metric-value score-excellent">${metrics.estimatedDuration}</div>
                <div class="metric-label">Est. Duration</div>
            </div>`;
    }

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${config.title}</title>
    <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.6; color: #333; background: #f5f7fa; }
        .container { max-width: 1200px; margin: 0 auto; padding: 20px; }
        .header { background: linear-gradient(135deg, ${config.primaryColor} 0%, ${config.secondaryColor} 100%); color: white; padding: 40px; border-radius: 12px; margin-bottom: 30px; text-align: center; }
        .header h1 { font-size: 2.5rem; margin-bottom: 10px; }
        .header p { font-size: 1.2rem; opacity: 0.9; }
        .metrics { display: grid; grid-template-columns: repeat(auto-fit, minmax(250px, 1fr)); gap: 20px; margin-bottom: 30px; }
        .metric-card { background: white; padding: 30px; border-radius: 12px; box-shadow: 0 4px 12px rgba(0,0,0,0.1); text-align: center; border-left: 4px solid ${config.primaryColor}; }
        .metric-value { font-size: 3rem; font-weight: bold; margin: 15px 0; }
        .metric-label { color: #666; font-size: 1.1rem; }
        .score-excellent { color: #38a169; }
        .score-good { color: #3182ce; }
        .score-warning { color: #d69e2e; }
        .score-danger { color: #e53e3e; }
        .section { background: white; margin: 20px 0; padding: 30px; border-radius: 12px; box-shadow: 0 4px 12px rgba(0,0,0,0.1); }
        .section h2 { color: #2d3748; margin-bottom: 20px; padding-bottom: 10px; border-bottom: 2px solid #e2e8f0; }
        .content { line-height: 1.8; }
        .content h1 { color: #2d3748; margin: 30px 0 20px 0; font-size: 2rem; }
        .content h2 { color: #4a5568; margin: 25px 0 15px 0; font-size: 1.5rem; }
        .content h3 { color: #718096; margin: 20px 0 10px 0; font-size: 1.25rem; }
        .content ul { margin: 15px 0; padding-left: 30px; }
        .content li { margin: 8px 0; }
        .timestamp { text-align: center; color: #666; margin-top: 30px; padding: 20px; background: white; border-radius: 8px; }
        @media (max-width: 768px) { .header h1 { font-size: 2rem; } .metrics { grid-template-columns: 1fr; } }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>${config.title}</h1>
            <p>${config.subtitle}</p>
            <p><small>Generated: ${new Date(timestamp).toLocaleString()}</small></p>
        </div>

        <div class="metrics">
            ${metricsHTML}
        </div>

        <div class="section">
            <h2>📊 Analysis Report</h2>
            <div class="content">
                ${formatMarkdownToHTML(analysisContent)}
            </div>
        </div>

        <div class="timestamp">
            Report generated from: <strong>${scanDir}</strong><br>
            <small>Workflow Type: ${workflowType.charAt(0).toUpperCase() + workflowType.slice(1)}</small>
        </div>
    </div>
</body>
</html>`;

    const outputPath = path.resolve(outputFile);
    fs.writeFileSync(outputPath, html, 'utf8');
    console.log(`✅ Universal HTML report generated: ${outputPath}`);
    console.log(`📊 Workflow Type: ${workflowType}`);
    return outputPath;
}

// CLI usage
if (require.main === module) {
    const args = process.argv.slice(2);
    if (args.length === 0) {
        console.error('Usage: node generate-universal-html-report.js <scan-directory> [output-file] [workflow-type]');
        console.error('Workflow types: security, release-readiness, intelligence');
        process.exit(1);
    }

    const scanDir = args[0];
    const outputFile = args[1] || 'report.html';
    const workflowType = args[2] || null; // Auto-detect if not provided

    if (!fs.existsSync(scanDir)) {
        console.error(`Error: Scan directory does not exist: ${scanDir}`);
        process.exit(1);
    }

    generateUniversalHTMLReport(scanDir, outputFile, workflowType);
}

module.exports = { generateUniversalHTMLReport, detectWorkflowType, WORKFLOW_CONFIGS };