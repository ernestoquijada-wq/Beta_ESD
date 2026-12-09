import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  CMS_BLOCK_CATALOG,
  canEditCmsStudio,
  canPreviewCmsStudio,
  computeAnnualEffectiveMonthlyPrice,
  createDefaultCmsBlocks,
  createFallbackPublishedCmsSnapshot,
  duplicateCmsBlock,
  publishCmsVersionAtomic,
  reorderCmsBlocks,
  rollbackCmsVersionAtomic,
  validatePricingPlanRecord,
} from '../src/domain/services/CmsPricingOrchestrationService';

import {
  ensureOla5Sprint4State,
  getCmsStudioWorkspaceRecord,
  getPublicPricingCatalogRecord,
  getPublicPublishedCmsRecord,
  publishCmsVersionRecord,
  rollbackCmsVersionRecord,
  saveCmsDraftVersionRecord,
  saveCmsMediaAssetRecord,
  saveSaasPricingAddonRecord,
  saveSaasPricingPlanRecord,
} from '../cloud-simulator-api/ola5Sprint4Engine.mjs';
import { createInitialDatabase } from '../cloud-simulator-api/seedData.mjs';

const ROOT = process.cwd();

describe('Unit 21 — Ola 5 Sprint 4: Enterprise CMS Visual Studio, Pricing Engine, Publicación/Rollback y Sync Vitrina', () => {
  describe('1. RBAC CMS Studio (Owner/Marketing editan, Sales solo preview, Cliente bloqueado) y Árbol de Bloques', () => {
    it('aplica RBAC estricto de edición vs vista previa y bloquea roles de cliente', () => {
      assert.equal(canEditCmsStudio('SAAS_OWNER'), true);
      assert.equal(canEditCmsStudio('SAAS_MARKETING_GROWTH'), true);
      assert.equal(canEditCmsStudio('SAAS_SALES_B2B'), false);
      assert.equal(canPreviewCmsStudio('SAAS_SALES_B2B'), false);
      assert.equal(canPreviewCmsStudio('SAAS_MARKETING_GROWTH'), true);
      assert.equal(canPreviewCmsStudio('CLIENT_ADMIN'), false);

      const db = createInitialDatabase();
      ensureOla5Sprint4State(db);

      const mktWs = getCmsStudioWorkspaceRecord(db, { email: 'diego.castillo@esdcloud.io', rol: 'SAAS_MARKETING_GROWTH' });
      assert.equal(mktWs.success, true);
      assert.equal(mktWs.can_edit, true);

      // Ola C5: SAAS_SALES_B2B aislado de CMS Studio (exclusivo Marketing y SAAS_OWNER)
      const salesWs = getCmsStudioWorkspaceRecord(db, { email: 'sofia.ramirez@esdcloud.io', rol: 'SAAS_SALES_B2B' });
      assert.equal(salesWs.success, false);
      assert.ok(salesWs.error?.includes('CMS_RBAC_DENIED'));

      const salesBlockedSave = saveCmsDraftVersionRecord(
        db,
        { email: 'sofia.ramirez@esdcloud.io', rol: 'SAAS_SALES_B2B' },
        { title: 'Intento no autorizado' }
      );
      assert.equal(salesBlockedSave.success, false);

      const clientDenied = getCmsStudioWorkspaceRecord(db, { email: 'carlos.mendoza@electrotech-ems.com', rol: 'CLIENT_ADMIN' });
      assert.equal(clientDenied.success, false);
      assert.ok(clientDenied.error?.includes('CMS_RBAC_DENIED'));
    });

    it('soporta los 9 tipos de bloques modulares, reordenamiento, duplicación y media library segura', () => {
      assert.equal(CMS_BLOCK_CATALOG.length, 9);
      const blocks = createDefaultCmsBlocks();
      assert.ok(blocks.length >= 7);

      const reordered = reorderCmsBlocks(blocks, 0, 2);
      assert.equal(reordered[2].block_id, blocks[0].block_id);

      const duplicated = duplicateCmsBlock(blocks, blocks[0].block_id);
      assert.equal(duplicated.length, blocks.length + 1);
      assert.ok(duplicated[1].title.includes('(Copia)'));

      const db = createInitialDatabase();
      ensureOla5Sprint4State(db);
      const badMedia = saveCmsMediaAssetRecord(
        db,
        { email: 'diego.castillo@esdcloud.io', rol: 'SAAS_MARKETING_GROWTH' },
        { name: 'Insegura', url: 'javascript:alert(1)' }
      );
      assert.equal(badMedia.success, false);

      const okMedia = saveCmsMediaAssetRecord(
        db,
        { email: 'diego.castillo@esdcloud.io', rol: 'SAAS_MARKETING_GROWTH' },
        { name: 'Banner ESD 2026', url: 'https://cdn.example.com/esd-hero.png', category: 'HERO' }
      );
      assert.equal(okMedia.success, true);
    });
  });

  describe('2. Motor Dinámico de Precios USD/MXN, Cuotas Técnicas y Add-ons', () => {
    it('valida y actualiza planes/cuotas/add-ons y refleja cambios de inmediato en /v1/public/pricing-catalog', () => {
      assert.equal(computeAnnualEffectiveMonthlyPrice(400, 20), 320);
      assert.equal(validatePricingPlanRecord({ plan_codigo: 'PRO', nombre_comercial: 'Pro', price_usd_monthly: 399, price_mxn_monthly: 7890, annual_discount_pct: 20, trial_days: 14, max_sites: 5, max_assets: 1000, max_users: 100 }).valid, true);
      assert.equal(validatePricingPlanRecord({ plan_codigo: 'BAD', nombre_comercial: 'Bad', price_usd_monthly: -10, annual_discount_pct: 80 }).valid, false);

      const db = createInitialDatabase();
      ensureOla5Sprint4State(db);

      const savedPlan = saveSaasPricingPlanRecord(
        db,
        { email: 'diego.castillo@esdcloud.io', rol: 'SAAS_MARKETING_GROWTH' },
        {
          plan_codigo: 'PRO_MULTI_SITE',
          nombre_comercial: 'Pro Multi-Site Plus',
          price_usd_monthly: 449,
          price_mxn_monthly: 8900,
          annual_discount_pct: 25,
          trial_days: 21,
          max_sites: 8,
          max_assets: 3000,
          max_users: 250,
          max_rtls_gateways: 30,
          ai_monthly_quota: 4000000,
        }
      );
      assert.equal(savedPlan.success, true);

      const savedAddon = saveSaasPricingAddonRecord(
        db,
        { email: 'ernesto.quijada@electrotech-ems.com', rol: 'SAAS_OWNER' },
        {
          addon_code: 'ADDON_LPA_WAVE6',
          nombre: 'Módulo LPA Auditorías por Capas',
          descripcion: 'Escalamiento multi-estándar LPA.',
          price_usd_monthly: 179,
          price_mxn_monthly: 3490,
        }
      );
      assert.equal(savedAddon.success, true);

      const publicPricing = getPublicPricingCatalogRecord(db);
      assert.equal(publicPricing.success, true);
      const pro = publicPricing.plans.find((p) => p.plan_codigo === 'PRO_MULTI_SITE');
      assert.equal(pro.prices_monthly.USD, 449);
      assert.equal(pro.prices_monthly.MXN, 8900);
      assert.equal(pro.trial_days, 21);
      assert.equal(pro.max_sites, 8);
      assert.equal(pro.max_assets, 3000);
      assert.equal(pro.max_rtls_gateways, 30);
      assert.equal(publicPricing.addons.some((a) => a.addon_code === 'ADDON_LPA_WAVE6'), true);
    });
  });

  describe('3. Flujo Seguro Borrador -> Vista Previa -> Publicación Atómica + Rollback en 1 Clic', () => {
    it('mantiene intacta la versión en vivo al guardar DRAFT, archiva al publicar y restaura atómicamente en Rollback', () => {
      const db = createInitialDatabase();
      ensureOla5Sprint4State(db);
      const owner = { email: 'ernesto.quijada@electrotech-ems.com', rol: 'SAAS_OWNER' };

      const v1Before = getPublicPublishedCmsRecord(db).version;
      assert.equal(v1Before.version_id, 'CMS-V1-PUB');

      // Guardar borrador NO altera la versión publicada
      const modifiedBlocks = v1Before.blocks.map((b, i) =>
        i === 0 ? { ...b, title: 'Nuevo Hero Campaña Q4 2026' } : b
      );
      const draftRes = saveCmsDraftVersionRecord(db, owner, {
        title: 'Campaña Q4 2026',
        blocks: modifiedBlocks,
      });
      assert.equal(draftRes.success, true);
      assert.equal(draftRes.version.status, 'DRAFT');

      // Vitrina pública sigue sirviendo v1, mientras ?preview=<draftId> sirve v2
      assert.equal(getPublicPublishedCmsRecord(db).version.version_id, 'CMS-V1-PUB');
      assert.equal(
        getPublicPublishedCmsRecord(db, draftRes.version.version_id).version.blocks[0].title,
        'Nuevo Hero Campaña Q4 2026'
      );

      // Publicación atómica promueve v2 y archiva v1
      const pubRes = publishCmsVersionRecord(db, owner, draftRes.version.version_id);
      assert.equal(pubRes.success, true);
      assert.equal(getPublicPublishedCmsRecord(db).version.version_id, draftRes.version.version_id);
      const v1Record = db.controlPlane.cmsLandingVersions.find((v) => v.version_id === 'CMS-V1-PUB');
      assert.equal(v1Record.status, 'ARCHIVED');

      // Rollback en 1 clic restaura v1 como PUBLISHED y archiva v2
      const rbRes = rollbackCmsVersionRecord(db, owner, 'CMS-V1-PUB');
      assert.equal(rbRes.success, true);
      assert.equal(getPublicPublishedCmsRecord(db).version.version_id, 'CMS-V1-PUB');

      // Verificación en servicio isomórfico puro
      const snap = createFallbackPublishedCmsSnapshot();
      const draft2 = { ...snap, version_id: 'CMS-V2', version_number: 2, status: 'DRAFT' as const };
      const pubPure = publishCmsVersionAtomic([snap, draft2], 'CMS-V2', 'owner@esd.io');
      assert.equal(pubPure.success, true);
      assert.equal(pubPure.versions.find((v) => v.version_id === snap.version_id)?.status, 'ARCHIVED');
      const rbPure = rollbackCmsVersionAtomic(pubPure.versions, snap.version_id, 'owner@esd.io');
      assert.equal(rbPure.success, true);
      assert.equal(rbPure.restored?.status, 'PUBLISHED');
    });
  });

  describe('4. Paridad WYSIWYG Compartida (<CmsLandingRenderer />) en landing-site/, Studio y /pricing', () => {
    it('usa el mismo componente compartido CmsLandingRenderer y los endpoints públicos en landing-site y frontend-react', () => {
      const landingApp = fs.readFileSync(path.join(ROOT, 'landing-site/src/App.tsx'), 'utf8');
      const studioView = fs.readFileSync(path.join(ROOT, 'frontend-react/src/features/cms/CmsVisualStudioView.tsx'), 'utf8');
      const previewView = fs.readFileSync(path.join(ROOT, 'frontend-react/src/features/cms/CmsPreviewPage.tsx'), 'utf8');
      const pricingPortal = fs.readFileSync(path.join(ROOT, 'frontend-react/src/features/commercial/CommercialOnboardingPortal.tsx'), 'utf8');

      assert.ok(landingApp.includes('CmsLandingRenderer'));
      assert.ok(landingApp.includes('/v1/public/cms/published'));
      assert.ok(studioView.includes('CmsLandingRenderer'));
      assert.ok(previewView.includes('CmsLandingRenderer'));
      assert.ok(previewView.includes('/v1/public/cms/published'));
      assert.ok(pricingPortal.includes('/v1/public/pricing-catalog'));
    });
  });
});
