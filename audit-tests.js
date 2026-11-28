/**
 * Root test runner delegating to server/test-suite.js
 */
const path = require('path');
process.chdir(path.join(__dirname, 'server'));
require(path.join(__dirname, 'server', 'test-suite.js'));
