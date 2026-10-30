import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createBackend } from './databaseHarness.mjs';

test('Architecture: Conditional ETag fetching (304 Not Modified) and granular SQLite endpoints (/orders, /materials)', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'greenloop-etag-'));
  const server = createBackend({ dataDir: directory });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;

  let cookie = '';
  const request = async (path, method = 'GET', data, headers = {}) => {
    const res = await fetch(`${base}${path}`, {
      method,
      redirect: 'manual',
      headers: {
        'Content-Type': 'application/json',
        'X-GreenLoop-Client': 'web',
        Cookie: cookie,
        ...headers,
      },
      body: data === undefined ? undefined : JSON.stringify(data),
    });
    if (res.headers.get('set-cookie')) {
      cookie = res.headers.get('set-cookie').split(';')[0];
    }
    const etag = res.headers.get('etag');
    const text = await res.text();
    let body = null;
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
    return { status: res.status, headers: res.headers, etag, body };
  };

  try {
    // 1. Register a user
    const regRes = await request('/api/auth/register', 'POST', {
      email: 'etag-arch@example.com',
      password: 'password12345',
    });
    assert.equal(regRes.status, 201);

    // Set active workspace to provider
    await request('/api/profile', 'PATCH', { workspaces: ['provider'], activeWorkspace: 'provider' });

    // 2. Initial GET /api/dataset (unconditional fetch)
    const initialGet = await request('/api/dataset', 'GET');
    assert.equal(initialGet.status, 200);
    assert.ok(initialGet.etag, 'Server must return an ETag header');
    assert.ok(initialGet.body.dataset, 'Server must return the dataset payload');
    const firstEtag = initialGet.etag;

    // 3. Conditional GET /api/dataset with matching If-None-Match -> 304 Not Modified!
    const conditionalGet = await request('/api/dataset', 'GET', undefined, {
      'If-None-Match': firstEtag,
    });
    assert.equal(conditionalGet.status, 304, 'Server must return 304 Not Modified when ETag matches');
    assert.equal(conditionalGet.body, '', '304 Not Modified must transmit 0 body bytes');
    assert.equal(conditionalGet.etag, firstEtag);

    // 4. Granular Endpoint: GET /api/orders
    const ordersGet = await request('/api/orders', 'GET');
    assert.equal(ordersGet.status, 200);
    assert.ok(ordersGet.etag, 'Orders endpoint must return an ETag header');
    assert.ok(Array.isArray(ordersGet.body.orders), 'Orders endpoint must return orders array');
    const ordersEtag = ordersGet.etag;

    // Conditional GET /api/orders -> 304 Not Modified
    const conditionalOrders = await request('/api/orders', 'GET', undefined, {
      'If-None-Match': ordersEtag,
    });
    assert.equal(conditionalOrders.status, 304, 'Orders endpoint must return 304 Not Modified');

    // 5. Granular Endpoint: GET /api/materials
    const materialsGet = await request('/api/materials', 'GET');
    assert.equal(materialsGet.status, 200);
    assert.ok(materialsGet.etag, 'Materials endpoint must return an ETag header');
    assert.ok(Array.isArray(materialsGet.body.materials), 'Materials endpoint must return materials array');
    const materialsEtag = materialsGet.etag;

    // Conditional GET /api/materials -> 304 Not Modified
    const conditionalMaterials = await request('/api/materials', 'GET', undefined, {
      'If-None-Match': materialsEtag,
    });
    assert.equal(conditionalMaterials.status, 304, 'Materials endpoint must return 304 Not Modified');

    // 6. Mutate state: Add project -> ETag changes and conditional GET detects modification
    await request('/api/actions', 'POST', {
      action: 'addProjectAction',
      args: [{ name: 'ETag Test Site', location: 'Noida', status: 'demolition' }],
    });

    // Request dataset with OLD ETag -> Must return 200 OK because database changed!
    const modifiedGet = await request('/api/dataset', 'GET', undefined, {
      'If-None-Match': firstEtag,
    });
    assert.equal(modifiedGet.status, 200, 'Must return 200 OK after state mutation');
    assert.notEqual(modifiedGet.etag, firstEtag, 'ETag must change after state mutation');
    assert.ok(modifiedGet.body.dataset.projects.some((p) => p.name === 'ETag Test Site'));

    // Re-conditional with NEW ETag -> 304 Not Modified again
    const reConditionalGet = await request('/api/dataset', 'GET', undefined, {
      'If-None-Match': modifiedGet.etag,
    });
    assert.equal(reConditionalGet.status, 304);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    try {
      rmSync(directory, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
    } catch {
      // Ignore transient Windows file lock in temp directory
    }
  }
});
