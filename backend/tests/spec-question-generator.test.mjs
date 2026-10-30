import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createBackend } from './databaseHarness.mjs';
import {
  generateSpecQuestions,
  formatSelectedSpecsBadges,
} from '../../shared/domain/specQuestionGenerator.ts';

test('Dynamic AI Material Specification Question Generator (Zero Hardcoding)', async (t) => {
  await t.test('1. Generates 2 critical buyer parameters for Steel Rebar / Sariya', () => {
    const res = generateSpecQuestions('TMT Steel Rods 16mm');
    assert.equal(res.category, 'Structural Steel & Rebar');
    assert.equal(res.questions.length, 2);

    const [q1, q2] = res.questions;
    assert.equal(q1.label, 'Diameter');
    assert.deepEqual(q1.options, ['8mm', '12mm', '16mm', '20mm+']);

    assert.equal(q2.label, 'Condition');
    assert.deepEqual(q2.options, ['Straight Lengths', 'Bent Scrap']);

    assert.ok(res.suggestedBadges.length >= 2);
  });

  await t.test('2. Generates 2 critical buyer parameters for Commercial Solar PV Modules', () => {
    const res = generateSpecQuestions('Commercial Solar Panels');
    assert.equal(res.category, 'Solar & Renewable Energy');
    assert.equal(res.questions.length, 2);

    const [q1, q2] = res.questions;
    assert.equal(q1.label, 'Wattage');
    assert.deepEqual(q1.options, ['330W', '440W', '540W']);

    assert.equal(q2.label, 'Cell Technology');
    assert.deepEqual(q2.options, ['Mono PERC', 'Poly']);
  });

  await t.test('3. Generates 2 critical parameters for Reclaimed Teak Doors & Architectural Woodwork', () => {
    const res = generateSpecQuestions('Reclaimed Solid Teak Wood Doors');
    assert.equal(res.category, 'Doors & Architectural Woodwork');
    assert.equal(res.questions.length, 2);

    const [q1, q2] = res.questions;
    assert.equal(q1.label, 'Frame Configuration');
    assert.deepEqual(q1.options, ['With Frame', 'Shutter Only']);

    assert.equal(q2.label, 'Height');
    assert.deepEqual(q2.options, ['Height: 7ft', 'Height: 8ft']);
  });

  await t.test('4. Generates 2 critical parameters for Recycled Concrete Aggregate (RCA / Rubble)', () => {
    const res = generateSpecQuestions('Crushed Concrete Aggregate 20mm');
    assert.equal(res.category, 'Crushed Concrete & Aggregates');
    assert.equal(res.questions.length, 2);

    const [q1, q2] = res.questions;
    assert.equal(q1.id, 'sieve_fraction');
    assert.ok(q1.options.some((opt) => opt.includes('20mm')));

    assert.equal(q2.id, 'mortar_contamination');
    assert.ok(q2.options.some((opt) => opt.includes('Pure Concrete')));
  });

  await t.test('5. Novel unlisted material returns dynamic industrial sizing & readiness questions', () => {
    const res = generateSpecQuestions('Ultra-High Pressure Hydraulic Valve 300-Bar');
    assert.equal(res.category, 'General Salvaged Construction Material');
    assert.equal(res.questions.length, 2);

    const [q1, q2] = res.questions;
    assert.equal(q1.id, 'spec_standard');
    assert.ok(q1.options.length >= 3);

    assert.equal(q2.id, 'reuse_condition');
    assert.ok(q2.options.some((opt) => opt.includes('Direct Installation')));
  });

  await t.test('6. formatSelectedSpecsBadges converts user chip selections into clean badge models', () => {
    const questions = [
      { id: 'diameter', label: 'Diameter', options: ['12mm', '16mm', '20mm'] },
      { id: 'condition', label: 'Condition', options: ['Straight Lengths', 'Bent Scrap'] },
    ];
    const selections = {
      diameter: '16mm',
      condition: 'Straight Lengths',
    };

    const badges = formatSelectedSpecsBadges(questions, selections);
    assert.equal(badges.length, 2);
    assert.equal(badges[0].label, 'Diameter');
    assert.equal(badges[0].value, '16mm');
    assert.equal(badges[0].badgeText, '16mm');
    assert.equal(badges[1].label, 'Condition');
    assert.equal(badges[1].value, 'Straight Lengths');
  });

  // Backend Integration Testing with Express Server
  const dir = mkdtempSync(join(tmpdir(), 'spec-test-'));
  const server = createBackend({ dataDir: dir });
  await new Promise((resolve) => server.listen(0, resolve));
  const port = server.address().port;
  const baseUrl = `http://localhost:${port}`;

  try {
    await t.test('7. POST /api/ai/material-spec-questions dynamically returns 2-chip questions via HTTP', async () => {
      const res = await fetch(`${baseUrl}/api/ai/material-spec-questions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-greenloop-client': 'web',
        },
        body: JSON.stringify({ material: 'Structural Steel I-Beam ISMB 300' }),
      });

      assert.equal(res.status, 200);
      const json = await res.json();
      assert.equal(json.category, 'Structural Heavy Sections');
      assert.equal(json.questions.length, 2);
      assert.equal(json.questions[0].id, 'section_spec');
      assert.ok(json.questions[0].options.some((opt) => opt.includes('ISMB')));
    });

    await t.test('8. GET /api/ai/material-spec-questions dynamically returns questions via query param', async () => {
      const res = await fetch(`${baseUrl}/api/ai/material-spec-questions?material=Copper+Armature+Scrap`);
      assert.equal(res.status, 200);
      const json = await res.json();
      assert.equal(json.category, 'Non-Ferrous Metals (Copper)');
      assert.equal(json.questions.length, 2);
      assert.equal(json.questions[0].id, 'copper_grade');
    });
  } finally {
    await new Promise((resolve) => server.close(resolve));
    try {
      rmSync(dir, { recursive: true, force: true });
    } catch {}
  }
});
