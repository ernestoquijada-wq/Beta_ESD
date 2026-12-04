import { jsPDF } from 'jspdf';
import type { ConsolidatedAuditPackDto } from '../../core/types/domain';

export interface CertifiedStationPdfInput {
  idActivo: string;
  descripcion?: string;
  plantName?: string;
  estadoKpi?: string;
  sha256: string;
  generatedAt: string;
  linkedSops?: Array<{ codigo: string; version: string; titulo: string }>;
  audits?: Array<{
    id_auditoria: string;
    fecha: string;
    dictamen: string;
    lectura_resumen?: string;
    instrument_id?: string | null;
    auditor?: string;
  }>;
  tickets?: Array<{
    id_ticket: string;
    fecha_creacion: string;
    estado: string;
    causa_raiz?: string;
    sop_referencia?: string;
    mfa_verified_at_utc?: string | null;
  }>;
}

export interface CertifiedCapa8dPdfInput {
  idTicket: string;
  idActivo: string;
  descripcionActivo?: string;
  origen?: string;
  estado: string;
  fechaCreacion: string;
  fechaCierre?: string | null;
  sintoma?: string;
  causaRaiz?: string;
  accionesCorrectivas?: string;
  medicionCierre?: string;
  sopReferencia?: string;
  mfaVerifiedAt?: string | null;
  actorEmail?: string;
}

/**
 * Genera y descarga un archivo PDF real certificado ANSI/ESD S20.20 con sello SHA-256 y trazabilidad SOP.
 */
export function downloadCertifiedStationPdf(input: CertifiedStationPdfInput): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  let y = 44;

  doc.setFillColor(15, 76, 129);
  doc.rect(0, 0, 595, 68, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(`CERTIFICADO NORMATIVO ANSI/ESD S20.20 · ${input.idActivo}`, 36, 34);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`Emitido UTC: ${input.generatedAt} · Estatus: ${input.estadoKpi || 'NOMINAL'}`, 36, 52);

  y = 92;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('1. Identidad y Trazabilidad Documental', 36, y);
  y += 18;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(`Estación / Activo: ${input.idActivo} — ${input.descripcion || 'N/A'}`, 36, y);
  y += 14;
  doc.text(`Planta: ${input.plantName || 'Planta Principal'}`, 36, y);
  y += 14;
  const sopText =
    input.linkedSops && input.linkedSops.length > 0
      ? input.linkedSops.map((s) => `${s.codigo} v${s.version} (${s.titulo})`).join(' | ')
      : 'Norma Base ANSI/ESD S20.20 / IEC 61340-5-1';
  const sopLines = doc.splitTextToSize(`SOPs Vigentes: ${sopText}`, 520);
  doc.text(sopLines, 36, y);
  y += sopLines.length * 13 + 8;

  doc.setFillColor(241, 245, 249);
  doc.rect(36, y, 523, 24, 'F');
  doc.setFont('courier', 'bold');
  doc.setFontSize(8);
  doc.text(`SELLO WORM SHA-256: ${input.sha256}`, 44, y + 15);
  y += 40;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(`2. Historial de Auditorías Científicas (${(input.audits || []).length})`, 36, y);
  y += 16;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  for (const au of (input.audits || []).slice(0, 12)) {
    const line = `${String(au.fecha).slice(0, 10)} | ${au.id_auditoria} | ${au.lectura_resumen || 'N/A'} | ${au.dictamen} | Inst: ${au.instrument_id || 'N/A'} | ${au.auditor || ''}`;
    doc.text(doc.splitTextToSize(line, 520), 36, y);
    y += 14;
    if (y > 760) {
      doc.addPage();
      y = 48;
    }
  }

  y += 10;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(`3. Cierres CAPA Certificados (${(input.tickets || []).length})`, 36, y);
  y += 16;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  for (const tk of (input.tickets || []).slice(0, 10)) {
    const line = `${String(tk.fecha_creacion).slice(0, 10)} | ${tk.id_ticket} [${tk.estado}] | SOP: ${tk.sop_referencia || 'S20.20'}${tk.mfa_verified_at_utc ? ' · MFA VERIFICADO' : ''} | RCA: ${(tk.causa_raiz || 'Pendiente').slice(0, 80)}`;
    const wrapped = doc.splitTextToSize(line, 520);
    doc.text(wrapped, 36, y);
    y += wrapped.length * 12 + 4;
    if (y > 760) {
      doc.addPage();
      y = 48;
    }
  }

  doc.save(`Certificado_S2020_${input.idActivo}.pdf`);
}

/**
 * Genera un reporte PDF 8D / Cierre CAPA certificado listo para auditoría.
 */
export function downloadCertifiedCapa8dPdf(input: CertifiedCapa8dPdfInput): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  doc.setFillColor(15, 76, 129);
  doc.rect(0, 0, 595, 64, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(`REPORTE CAPA 8D CERTIFICADO · ${input.idTicket}`, 36, 34);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`Estación: ${input.idActivo} · Estado: ${input.estado} · Creado: ${input.fechaCreacion}`, 36, 50);

  let y = 90;
  doc.setTextColor(15, 23, 42);
  const blocks: Array<[string, string]> = [
    ['Estación / Activo', `${input.idActivo} — ${input.descripcionActivo || 'Estación EPA'}`],
    ['Origen del Hallazgo', input.origen || 'AUDITORIA'],
    ['Síntoma / Evidencia Inicial', input.sintoma || 'N/A'],
    ['Diagnóstico de Causa Raíz (RCA)', input.causaRaiz || 'Pendiente'],
    ['Acciones Correctivas Verificadas', input.accionesCorrectivas || 'Pendiente'],
    ['Medición Científica de Cierre', input.medicionCierre || 'Pendiente'],
    ['Referencia SOP / Norma', input.sopReferencia || 'ANSI/ESD S20.20'],
    ['Firma Step-Up MFA', input.mfaVerifiedAt ? `Verificado UTC ${input.mfaVerifiedAt} (${input.actorEmail || ''})` : 'Cierre estándar'],
  ];

  for (const [label, value] of blocks) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text(label, 36, y);
    y += 14;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    const wrapped = doc.splitTextToSize(value, 520);
    doc.text(wrapped, 36, y);
    y += wrapped.length * 13 + 12;
  }

  doc.save(`CAPA_8D_${input.idTicket}_${input.idActivo}.pdf`);
}

/**
 * Genera y descarga el Expediente Consolidado Multipágina para Auditoría Externa ANSI/ESD S20.20.
 */
export function downloadConsolidatedAuditDossierPdf(pack: ConsolidatedAuditPackDto): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const s = pack.summary;
  let y = 44;

  const ensureSpace = (needed = 40) => {
    if (y + needed > 770) {
      doc.addPage();
      y = 44;
    }
  };

  doc.setFillColor(15, 76, 129);
  doc.rect(0, 0, 595, 74, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.text(`EXPEDIENTE CONSOLIDADO DE AUDITORÍA ANSI/ESD S20.20`, 36, 32);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`${s.razon_social} (${s.tenant_id}) · ${s.scope_label}`, 36, 49);
  doc.text(`Emitido UTC: ${s.generated_at_utc} · Auditor: ${s.generated_by}`, 36, 63);

  y = 96;
  doc.setFillColor(241, 245, 249);
  doc.rect(36, y, 523, 24, 'F');
  doc.setTextColor(15, 23, 42);
  doc.setFont('courier', 'bold');
  doc.setFontSize(7.8);
  doc.text(`MANIFIESTO WORM SHA-256: ${pack.manifest_sha256}`, 44, y + 15);
  y += 38;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('1. Resumen Ejecutivo de Cumplimiento', 36, y);
  y += 16;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  const kpiLines = [
    `Cumplimiento EPA: ${s.compliance_rate_pct}% (${s.compliant_assets}/${s.total_assets} estaciones activas)`,
    `Auditorías registradas: ${s.total_audits} (Cumple: ${s.audits_pass} · Falla: ${s.audits_fail})`,
    `Tickets CAPA: ${s.total_capas} (Cerrados: ${s.capas_closed} · Con firma Step-Up MFA: ${s.capas_mfa_verified})`,
    `SOPs vigentes: ${s.active_sops_count} · Instrumentos NIST vigentes: ${s.instruments_vigentes}/${s.instruments_total} (Vencidos: ${s.instruments_vencidos})`,
  ];
  for (const line of kpiLines) {
    doc.text(line, 36, y);
    y += 14;
  }

  y += 8;
  ensureSpace(40);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(`2. Historial de Mediciones Científicas (${pack.audits.length})`, 36, y);
  y += 15;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  for (const au of pack.audits.slice(0, 40)) {
    const wrapped = doc.splitTextToSize(
      `${String(au.fecha).slice(0, 10)} | ${au.id_auditoria} | ${au.id_activo} (${au.cuadrante_path}) | ${au.lectura_resumen} | ${au.dictamen} | Inst: ${au.instrument_id || 'N/A'}`,
      520
    );
    ensureSpace(wrapped.length * 11 + 4);
    doc.text(wrapped, 36, y);
    y += wrapped.length * 11 + 3;
  }

  y += 8;
  ensureSpace(40);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(`3. Cierres CAPA Multidisciplinarios & Firma MFA (${pack.tickets.length})`, 36, y);
  y += 15;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  for (const tk of pack.tickets.slice(0, 30)) {
    const mfaTag = tk.mfa_verified_at_utc ? `MFA ${tk.mfa_method || 'OK'}` : 'Sin MFA';
    const wrapped = doc.splitTextToSize(
      `${tk.id_ticket} [${tk.estado}] | ${tk.id_activo} (${tk.cuadrante_path}) | ${tk.disciplina_responsable} (${tk.asignado_a}) | ${mfaTag} | SOP: ${tk.sop_referencia} | RCA: ${(tk.causa_raiz || 'En proceso').slice(0, 80)}`,
      520
    );
    ensureSpace(wrapped.length * 11 + 4);
    doc.text(wrapped, 36, y);
    y += wrapped.length * 11 + 3;
  }

  y += 8;
  ensureSpace(40);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(`4. SOPs Vigentes (${pack.sops.length}) e Instrumentos Calibrados NIST (${pack.instruments.length})`, 36, y);
  y += 15;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  for (const sop of pack.sops.slice(0, 20)) {
    const wrapped = doc.splitTextToSize(
      `SOP ${sop.codigo_documento} v${sop.version_doc} — ${sop.titulo} | Vigente hasta: ${sop.vigente_hasta || 'N/A'} | Aprobó: ${sop.aprobado_por}`,
      520
    );
    ensureSpace(wrapped.length * 11 + 3);
    doc.text(wrapped, 36, y);
    y += wrapped.length * 11 + 3;
  }
  for (const inst of pack.instruments.slice(0, 20)) {
    const wrapped = doc.splitTextToSize(
      `INST ${inst.id_instrumento} (${inst.tipo_instrumento}) — ${inst.marca_modelo} | Serie: ${inst.numero_serie} | NIST: ${inst.certificado_nist} | Vence: ${inst.fecha_vencimiento} [${inst.estado}]`,
      520
    );
    ensureSpace(wrapped.length * 11 + 3);
    doc.text(wrapped, 36, y);
    y += wrapped.length * 11 + 3;
  }

  doc.save(`Expediente_ANSI_ESD_S2020_${s.tenant_id}_${s.generated_at_utc.slice(0, 10)}.pdf`);
}
