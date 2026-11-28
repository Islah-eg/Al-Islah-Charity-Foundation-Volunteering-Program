import { spawn } from 'node:child_process';
import { CONFIG, ROOT_DIR } from './config.js';
import { createApp } from './app.js';
import { syncEngine } from './services/syncEngine.js';

const app = createApp();

app.listen(CONFIG.PORT, () => {
  const conn = syncEngine.getConnectionInfo();
  console.log(`\n[API Server] Running at http://localhost:${CONFIG.PORT} (${conn.mode})`);
});

const viteCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const vite = spawn(viteCmd, ['vite'], {
  cwd: ROOT_DIR,
  stdio: 'inherit',
  shell: process.platform === 'win32'
});

vite.on('exit', (code) => {
  process.exit(code || 0);
});
