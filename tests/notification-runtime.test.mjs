import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createECDH, randomBytes} from 'node:crypto';
import {mkdtemp, readdir, readFile, rm, writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {D1_PLUGIN, serializeConfig} from 'miniflare';

const root = fileURLToPath(new URL('../', import.meta.url));
const require = createRequire(import.meta.url);
const miniflare = createRequire(require.resolve('miniflare'));
const workerd = miniflare('workerd').default;
const fixture = name => join(root, 'tests/fixtures', name);

test('Worker notification and caption transports work while refusing provider redirects', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'bubble-lane-runtime-'));
  t.after(() => rm(dir, {recursive: true, force: true}));

  const app = await build({entryPoints: [fixture('notification-worker.mjs')], bundle: true,
    format: 'esm', platform: 'browser', target: 'es2022', write: false});
  const driver = await readFile(fixture('notification-driver.mjs'), 'utf8');
  const migrations = [];
  for (const name of (await readdir(join(root, 'drizzle'))).filter(name => name.endsWith('.sql')).sort()) {
    const file = await readFile(join(root, 'drizzle', name), 'utf8');
    migrations.push(...file.split('--> statement-breakpoint').map(sql => sql.trim()).filter(Boolean));
  }
  const vapid = await crypto.subtle.generateKey({name: 'ECDSA', namedCurve: 'P-256'}, true, ['sign', 'verify']);
  const receiver = createECDH('prime256v1');
  receiver.generateKeys();
  const subscription = {endpoint: 'https://fcm.googleapis.com/fcm/send/TEST-NOT-A-SUBSCRIBER', expirationTime: null,
    keys: {p256dh: receiver.getPublicKey().toString('base64url'), auth: randomBytes(16).toString('base64url')}};

  // Use Miniflare's D1 implementation and workerd's test event. All requests
  // cross internal Worker service bindings, so this test needs no HTTP listener.
  const options = {d1Databases: ['DB']};
  const database = D1_PLUGIN.getBindings(options);
  const services = await D1_PLUGIN.getServices({options, sharedOptions: {}, tmpPath: dir});
  const sharedDir = join(dirname(require.resolve('miniflare')), 'workers/shared');
  const sharedModule = async (name, file) => ({name, esModule: await readFile(join(sharedDir, file), 'utf8')});
  const compatibilityDate = '2026-05-15';
  const config = {
    extensions: [{modules: [
      await sharedModule('miniflare:shared', 'index.worker.js'),
      await sharedModule('miniflare:zod', 'zod.worker.js')
    ]}],
    services: [
      ...services,
      {name: 'loopback', worker: {compatibilityDate, modules: [{name: 'unused.js',
        esModule: 'export default { fetch() { throw Error("Unexpected D1 loopback request"); } }'}]}},
      {name: 'app', worker: {compatibilityDate, globalOutbound: {name: 'driver'},
        modules: [{name: 'app.js', esModule: app.outputFiles[0].text}],
        bindings: [...database,
          {name: 'SESSION_SIGNING_KEY', text: 'runtime-fixture-signing-key-not-production-123456789'},
          {name: 'OPENAI_API_KEY', text: 'runtime-fixture-openai-key-not-production'},
          {name: 'VAPID_PUBLIC_KEY', text: Buffer.from(await crypto.subtle.exportKey('raw', vapid.publicKey)).toString('base64url')},
          {name: 'VAPID_PRIVATE_KEY', text: (await crypto.subtle.exportKey('jwk', vapid.privateKey)).d}
        ]}},
      {name: 'driver', worker: {compatibilityDate, compatibilityFlags: ['nodejs_compat'],
        modules: [{name: 'test.mjs', esModule: driver}],
        bindings: [...database, {name: 'APP', service: {name: 'app'}},
          {name: 'MIGRATIONS', json: JSON.stringify(migrations)}, {name: 'SUBSCRIPTION', json: JSON.stringify(subscription)},
          {name: 'FRONT', data: await readFile(join(root, 'site/assets/front-after.jpg'))},
          {name: 'REAR', data: await readFile(join(root, 'site/assets/rear-after.jpg'))}
        ]}}
    ]
  };
  const path = join(dir, 'test.bin');
  await writeFile(path, serializeConfig(config));
  const result = spawnSync(workerd, ['test', '--binary', '--experimental', path, 'driver'], {
    encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 30000
  });
  if (result.error) throw result.error;
  const log = result.stdout + result.stderr;
  assert.equal(result.status, 0, log);
  assert.match(log, /\[ PASS \] driver\b/, 'workerd must execute the driver test');
});
