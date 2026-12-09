import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialDatabase } from '../cloud-simulator-api/seedData.mjs';
import { runAgenticCopilot, runDynamicCapaRcaSuggestions } from '../cloud-simulator-api/copilotEngine.mjs';

test('Unit 9 — Local Cloud AI Copilot & Parity Verification', async (t) => {
  await t.test('returns distinct, grounded responses for different queries (never repeats SMT-04 default)', async () => {
    const db = createInitialDatabase();
    const tenant = db.tenants['TNT-ELECTRO-01'];
    const session = { email: 'ernesto.quijada@electrotech-ems.com', rol: 'SAAS_OWNER', id_planta: 'GLOBAL' };

    const rAsset = await runAgenticCopilot(db, tenant, session, {
      pregunta: '¿Cuál es el estado de ESD-0003?',
      modulo_contexto: 'dashboard',
    });
    assert.equal(rAsset.success, true);
    assert.match(rAsset.summary_markdown, /ESD-0003/);
    assert.match(rAsset.summary_markdown, /SIMCO-03/i);
    assert.equal(rAsset.severity_badge, 'CRITICO');

    const rMeas = await runAgenticCopilot(db, tenant, session, {
      pregunta: 'Mi tapete marcó 4.2e9 Ohms, ¿cumple S20.20?',
      modulo_contexto: 'kiosco',
    });
    assert.equal(rMeas.success, true);
    assert.match(rMeas.summary_markdown, /FALLA POR ALTA RESISTENCIA/i);
    assert.doesNotMatch(rMeas.summary_markdown, /prioriza verificación en SMT-04/i);

    const rVolt = await runAgenticCopilot(db, tenant, session, {
      pregunta: 'El ionizador marca +12 V, ¿está bien?',
      modulo_contexto: 'kiosco',
    });
    assert.equal(rVolt.success, true);
    assert.match(rVolt.summary_markdown, /CUMPLE NORMA/i);

    const rGap = await runAgenticCopilot(db, tenant, session, {
      pregunta: '¿Cómo cocinar pasta carbonara italiana?',
      modulo_contexto: 'dashboard',
    });
    assert.equal(rGap.success, true);
    assert.equal(rGap.is_knowledge_gap, true);
    assert.notEqual(rAsset.summary_markdown, rMeas.summary_markdown);
    assert.notEqual(rMeas.summary_markdown, rGap.summary_markdown);
    assert.equal(tenant.iaLogs.length, 4);
  });

  await t.test('suggests dynamic CAPA RCA ranked by symptom and closed ticket history', () => {
    const db = createInitialDatabase();
    const tenant = db.tenants['TNT-ELECTRO-01'];

    const ionSugs = runDynamicCapaRcaSuggestions(tenant, {
      id_activo: 'ESD-0003',
      sintoma_notas: 'Ionizador registra desbalance de voltaje +58V fuera de límite ±35V',
    });
    assert.ok(ionSugs.length >= 1);
    assert.match(ionSugs[0].causa_raiz, /tungsteno|offset/i);

    const cableSugs = runDynamicCapaRcaSuggestions(tenant, {
      id_activo: 'ESD-0004',
      sintoma_notas: 'Lectura intermitente en cable banana de mesa ICT-02',
    });
    assert.ok(cableSugs.length >= 1);
    assert.equal(cableSugs[0].id_ticket, 'TKT-098');
  });
});
