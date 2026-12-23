/**
 * Returns true only when a resident is unassigned and has no Active or Pending_Move_In lease.
 */
export function isTenantAvailableForLeasing(tenant: any, leases: any[] = []): boolean {
  if (!tenant) return false;
  if (String(tenant.status || '') === 'Inactive') return false;
  if (tenant.unitId) return false;
  if (tenant.hasActiveLease) return false;
  if (
    Array.isArray(tenant.leases) &&
    tenant.leases.some((l: any) => l.status === 'Active' || l.status === 'Pending_Move_In')
  ) {
    return false;
  }
  if (
    Array.isArray(leases) &&
    leases.some(
      (l: any) =>
        l.tenantId === tenant.id &&
        (l.status === 'Active' || l.status === 'Pending_Move_In')
    )
  ) {
    return false;
  }
  return true;
}

