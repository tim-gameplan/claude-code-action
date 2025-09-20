/**
 * Simple test application for enhanced workflow runner v2
 */

console.log('Hello from Enhanced Workflow Runner v2 test!');
console.log('This application demonstrates the new YAML file management capabilities.');

// Simulate some basic functionality
const config = {
  name: 'Enhanced Test App',
  version: '1.0.0',
  features: ['file-management', 'validation', 'categories']
};

console.log('Configuration:', JSON.stringify(config, null, 2));

// Export for testing
module.exports = { config };