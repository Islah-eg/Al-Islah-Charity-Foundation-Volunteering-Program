import { CONFIG } from './config.js';
import { createApp } from './app.js';
import { syncEngine } from './services/syncEngine.js';

const app = createApp();

app.listen(CONFIG.PORT, () => {
  const conn = syncEngine.getConnectionInfo();
  console.log(`\n==================================================`);
  console.log(`منظومة التطوع والمقابلات - مؤسسة الإصلاح الخيرية`);
  console.log(`الرابط المحلي: http://localhost:${CONFIG.PORT}`);
  console.log(`وضع المزامنة: ${conn.label}`);
  console.log(`==================================================\n`);
});
