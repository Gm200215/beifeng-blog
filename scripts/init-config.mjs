import { randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';

const random = (size) => randomBytes(size).toString('hex');
const config = [
  'HOST=127.0.0.1',
  `ADMIN_PATH=/workspace-${random(16)}`,
  'ADMIN_USER=admin',
  `ADMIN_PASS=${random(18)}`,
  `SESSION_SECRET=${random(32)}`,
  '',
].join('\n');

try {
  writeFileSync('.env.local', config, { flag: 'wx', mode: 0o600 });
  console.log('已创建 .env.local，请在本机查看管理员入口和登录凭据。');
} catch (error) {
  if (error.code !== 'EEXIST') throw error;
  console.log('已保留现有的 .env.local。');
}
