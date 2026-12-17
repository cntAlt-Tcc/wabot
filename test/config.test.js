import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';

function resolveConfig(env) {
  const script = `
    const { config } = await import('./src/config.js');
    process.stdout.write(JSON.stringify({ apiUrl: config.storage.apiUrl, token: config.storage.token }));
  `;
  return new Promise((resolve, reject) => {
    execFile(
      process.execPath,
      ['--input-type=module', '-e', script],
      { cwd: process.cwd(), env: { ...process.env, ...env } },
      (error, stdout) => (error ? reject(error) : resolve(JSON.parse(stdout)))
    );
  });
}

test('usa a v$ync Data API e o token do .env', async () => {
  const resolved = await resolveConfig({
    CONFIG_STORAGE_TOKEN: 'vs_live_teste',
    CONFIG_STORAGE_API_URL: 'https://vsync-datacenter.onrender.com'
  });
  assert.equal(resolved.apiUrl, 'https://vsync-datacenter.onrender.com');
  assert.equal(resolved.token, 'vs_live_teste');
});

test('ignora a URL antiga da apifile e cai no padrão novo', async () => {
  const resolved = await resolveConfig({ CONFIG_STORAGE_API_URL: 'https://apifile.netlify.app' });
  assert.equal(resolved.apiUrl, 'https://vsync-datacenter.onrender.com');
});

test('aceita base já com /api e sem barra final', async () => {
  const resolved = await resolveConfig({ CONFIG_STORAGE_API_URL: 'https://exemplo.com/api/' });
  assert.equal(resolved.apiUrl, 'https://exemplo.com/api');
});
