const ROLE_LABELS: Record<string, string> = {
  SAAS_OWNER: 'Administrador Corporativo',
  SAAS_SUPPORT: 'Soporte Corporativo',
  SAAS_CS_ANALYST: 'Éxito del Cliente',
  CLIENT_ADMIN: 'Administrador de Empresa',
  ADMIN_PLANTA: 'Administrador de Planta',
  SUPERVISOR: 'Supervisor de Calidad',
  AUDITOR: 'Verificador / Auditor',
  TECNICO_CAPA: 'Técnico de Acciones',
  AUDITOR_EXTERNO: 'Auditor Externo',
  OPERADOR: 'Operador en Piso',
  SIN_PERFIL: 'Perfil pendiente',
};

export function formatCorporateRoleLabel(rol?: string | null): string {
  const key = String(rol || '').trim().toUpperCase();
  if (!key) return 'Cuenta activa';
  return ROLE_LABELS[key] || rol || 'Cuenta activa';
}
