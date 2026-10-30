import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import {
  offlineStorage,
} from '../../shared/domain/offlineStorage.ts';

test('The "Offline-First" PWA Reality (Zero Signal in Basements - Milestone 19)', async (t) => {
  await t.test('1. Local storage engine queues offline surveys with photos and specifications created in underground basements', async () => {
    const surveyInput = {
      surveyData: {
        projectId: 'proj-cybercity-b3',
        name: 'ISMB 400 Heavy Steel Columns (Basement Level 3)',
        type: 'steel',
        quantityT: 35,
        quantityRangeT: [32, 38],
        condition: 'good',
        grade: 'A',
        confidence: 0.95,
        surveyNotes: 'Salvaged from foundation cut-off trench. Zero cellular signal (Jio/Airtel dead zone).',
        specifications: {
          Diameter: 'ISMB 400',
          Condition: 'Straight Lengths',
          Length: '12m',
        },
        specificationBadges: ['Straight Lengths', 'ISMB 400'],
        reusable: true,
        pricePerT: 43500,
        listingStatus: 'published',
      },
      photos: [
        {
          id: 'photo-1',
          name: 'column-base.jpg',
          type: 'image/jpeg',
          sizeBytes: 2048,
          dataUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD...',
          capturedAt: new Date().toISOString(),
        },
        {
          id: 'photo-2',
          name: 'straight-web.jpg',
          type: 'image/jpeg',
          sizeBytes: 3120,
          dataUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD2...',
          capturedAt: new Date().toISOString(),
        },
      ],
    };

    // Queue survey in local offline store
    const queuedDraft = await offlineStorage.queueOfflineSurvey(surveyInput);
    assert.ok(queuedDraft.id);
    assert.equal(queuedDraft.status, 'pending_sync');
    assert.equal(queuedDraft.surveyData.name, 'ISMB 400 Heavy Steel Columns (Basement Level 3)');
    assert.equal(queuedDraft.photos.length, 2);

    // Retrieve pending surveys
    const pending = await offlineStorage.getPendingSurveys();
    assert.ok(pending.some((s) => s.id === queuedDraft.id));

    // Verify telemetry
    const telemetry = await offlineStorage.getTelemetry();
    assert.ok(telemetry.pendingSurveysCount >= 1);
    assert.ok(telemetry.totalPendingPhotos >= 2);
  });

  await t.test('2. Caches and instantly hydrates full dataset locally to prevent infinite loading spinners', async () => {
    const mockDataset = {
      projects: [{ id: 'p1', name: 'CyberCity Metro Trench', location: 'Gurugram' }],
      materials: [{ id: 'm1', name: 'Crushed GSB Aggregate', type: 'concrete', quantityT: 100 }],
      demands: [],
      bookings: [],
      offers: [],
    };

    // Save dataset to cache
    await offlineStorage.saveCachedDataset(mockDataset, 'user-contractor-123');

    // Retrieve dataset without network
    const cached = await offlineStorage.loadCachedDataset('user-contractor-123');
    assert.ok(cached);
    assert.equal(cached.projects[0].id, 'p1');
    assert.equal(cached.materials[0].id, 'm1');
    assert.equal(cached.materials[0].quantityT, 100);
  });

  await t.test('3. Queues offline mutation actions, tracks retry state, and cleans up after synchronization', async () => {
    // Queue offline action
    const actionItem = await offlineStorage.queueAction('addDemandAction', [
      { materialType: 'concrete', requiredT: 50, location: 'Okhla' },
    ]);
    assert.ok(actionItem.id);
    assert.equal(actionItem.action, 'addDemandAction');
    assert.equal(actionItem.status, 'pending');

    const pendingActions = await offlineStorage.getPendingActions();
    assert.ok(pendingActions.some((a) => a.id === actionItem.id));

    // Remove action after simulated sync
    await offlineStorage.removeAction(actionItem.id);
    const updatedActions = await offlineStorage.getPendingActions();
    assert.ok(!updatedActions.some((a) => a.id === actionItem.id));
  });

  await t.test('4. Simulates network transition: marks survey synced when phone connects to 4G', async () => {
    const draft = await offlineStorage.queueOfflineSurvey({
      surveyData: {
        projectId: 'p-underground',
        name: 'Salvaged Rebar 16mm',
        type: 'steel',
        quantityT: 10,
        quantityRangeT: [9, 11],
        condition: 'good',
        grade: 'A',
        confidence: 0.9,
      },
      photos: [],
    });

    // Verify initial pending status
    const beforeSync = await offlineStorage.getPendingSurveys();
    assert.ok(beforeSync.some((s) => s.id === draft.id));

    // Mark synced
    await offlineStorage.markSurveySynced(draft.id);

    // Pending list should no longer include this survey
    const afterSync = await offlineStorage.getPendingSurveys();
    assert.ok(!afterSync.some((s) => s.id === draft.id));
  });

  await t.test('5. Validates PWA Web App Manifest & Service Worker assets exist and contain proper offline configuration', () => {
    const manifestPath = join(import.meta.dirname, '../../frontend/public/manifest.webmanifest');
    assert.ok(existsSync(manifestPath), 'manifest.webmanifest must exist');
    const manifestContent = JSON.parse(readFileSync(manifestPath, 'utf8'));
    assert.equal(manifestContent.display, 'standalone');
    assert.equal(manifestContent.theme_color, '#164b2d');
    assert.equal(manifestContent.start_url, '/app');

    const swPath = join(import.meta.dirname, '../../frontend/public/sw.js');
    assert.ok(existsSync(swPath), 'sw.js must exist');
    const swContent = readFileSync(swPath, 'utf8');
    assert.ok(swContent.includes('caches.open'));
    assert.ok(swContent.includes('addEventListener(\'fetch\''));
    assert.ok(swContent.includes('addEventListener(\'sync\''));
  });
});
