const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');

require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
const directory = path.resolve(__dirname, '../../casematch_feature1');
const python = path.join(directory, process.platform === 'win32'
  ? '.venv/Scripts/python.exe' : '.venv/bin/python');

if (!fs.existsSync(python)) {
  console.error('Python environment is missing. Follow the Python setup in README.md.');
  process.exit(1);
}
if (!process.env.ML_SERVICE_SECRET) {
  console.error('ML_SERVICE_SECRET is missing from backend/.env.');
  process.exit(1);
}

const child = spawn(python, [
  '-m', 'uvicorn', 'app:app', '--host', '127.0.0.1', '--port', '8001'
], { cwd: directory, env: process.env, stdio: 'inherit', windowsHide: true });
child.on('error', error => {
  console.error('Could not start Python:', error.message);
  process.exitCode = 1;
});
child.on('exit', code => { process.exitCode = code || 0; });
process.on('SIGINT', () => child.kill('SIGINT'));
process.on('SIGTERM', () => child.kill('SIGTERM'));
