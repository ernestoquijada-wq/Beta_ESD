import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');

describe('Unit 39 — Navegación Jerárquica Uniforme en 2 Niveles (TwoLevelModuleNav)', () => {
  it('1. Existe el componente compartido TwoLevelModuleNav con Nivel 1, Nivel 2 y Nivel 3 opcional', () => {
    const src = fs.readFileSync(
      path.join(ROOT, 'frontend-react/src/shared/ui/TwoLevelModuleNav.tsx'),
      'utf8'
    );
    assert.ok(src.includes('export function TwoLevelModuleNav'));
    assert.ok(src.includes('role="tablist"'));
    assert.ok(src.includes('activeTab.subtabs.map'));
    assert.ok(src.includes('activeSections.map'));
  });

  it('2. Configuración Organizacional en App.tsx usa Estructura Operativa y subpestañas Nivel 3 sin bloques apilados', () => {
    const appSrc = fs.readFileSync(path.join(ROOT, 'frontend-react/src/App.tsx'), 'utf8');
    assert.ok(appSrc.includes('TwoLevelModuleNav'));
    assert.ok(appSrc.includes('Estructura Operativa'));
    assert.ok(appSrc.includes('Personalización y Control'));
    assert.ok(appSrc.includes('Conexiones y Seguridad TI'));
    assert.ok(appSrc.includes('adminSectionsBySubTab'));
    assert.ok(appSrc.includes('1.1 Niveles de Estructura'));
    assert.ok(appSrc.includes('1.2 Árbol y Mapa de Ubicaciones'));
    assert.ok(appSrc.includes('1.3 Reglas de Foliado Automático'));
  });

  it('3. Protocolos y Criterios en QualityEngineView.tsx usa TwoLevelModuleNav manteniendo orden secuencial 1→4', () => {
    const qSrc = fs.readFileSync(
      path.join(ROOT, 'frontend-react/src/features/calidad/QualityEngineView.tsx'),
      'utf8'
    );
    assert.ok(qSrc.includes('TwoLevelModuleNav'));
    assert.ok(qSrc.includes('Diseño Normativo (1→2)'));
    assert.ok(qSrc.includes('Programación y Control (3→4)'));
  });
});
