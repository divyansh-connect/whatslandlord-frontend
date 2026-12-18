export function getFormattedRequestNumber(req: any, index?: number): string {
  if (index !== undefined && index !== null && index >= 0) {
    return `#${index + 1}`;
  }
  if (!req) return '#1';

  if (typeof req === 'number') {
    return `#${req}`;
  }

  if (typeof req === 'string') {
    if (/^\d+$/.test(req)) return `#${req}`;
    if (req.startsWith('#')) return req;
    if (req.startsWith('sr-') || req.startsWith('SR-')) {
      const num = req.replace(/sr-/i, '');
      if (/^\d+$/.test(num)) return `#${num}`;
    }
    return `#1`;
  }

  if (req.requestNumber) {
    return String(req.requestNumber).startsWith('#') ? String(req.requestNumber) : `#${req.requestNumber}`;
  }
  if (req.ticketNumber) {
    return String(req.ticketNumber).startsWith('#') ? String(req.ticketNumber) : `#${req.ticketNumber}`;
  }
  if (req.serialNumber || req.seqNo) {
    return `#${req.serialNumber || req.seqNo}`;
  }

  return '#1';
}

export function formatNotificationDateTime(rawDate: any, fallback = 'Recent'): string {
  if (!rawDate) return fallback;
  const d = new Date(rawDate);
  if (Number.isNaN(d.getTime())) return fallback;
  const datePart = d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
  const timePart = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return `${datePart}, ${timePart}`;
}

export function isActiveEntityRecord(item: any): boolean {
  if (!item) return false;
  if (item.deletedAt) return false;
  if (item.isActive === false) return false;
  const st = String(item.status || '').toLowerCase().trim();
  return st !== 'deleted' && st !== 'inactive';
}

export function getActiveAccountingEntities({
  properties = [],
  units = [],
  tenants = [],
  owners = [],
  users = [],
}: {
  properties?: any[];
  units?: any[];
  tenants?: any[];
  owners?: any[];
  users?: any[];
}) {
  const activeProperties = (properties || []).filter(isActiveEntityRecord);
  const activePropertyIds = new Set(activeProperties.map((p: any) => p.id));

  const activeUnits = (units || []).filter((u: any) => {
    if (!isActiveEntityRecord(u)) return false;
    const pId = u.propertyId || u.property?.id || '';
    return Boolean(pId && activePropertyIds.has(pId));
  });
  const activeUnitIds = new Set(activeUnits.map((u: any) => u.id));

  const activeTenants = (tenants || []).filter((t: any) => {
    if (!isActiveEntityRecord(t)) return false;
    const uId = t.unitId || t.unit?.id || '';
    if (!uId || !activeUnitIds.has(uId)) return false;
    const unitObj = activeUnits.find((u: any) => u.id === uId);
    const pId = t.propertyId || t.unit?.propertyId || unitObj?.propertyId || '';
    return Boolean(pId && activePropertyIds.has(pId));
  });

  const activeOwners = (owners || []).filter(
    (o: any) => isActiveEntityRecord(o) && activeProperties.some((p: any) => p.ownerId === o.id)
  );

  const activeStaff = (users || []).filter(
    (u: any) =>
      isActiveEntityRecord(u) &&
      (u.role === 'Maintenance Staff' || u.role === 'Maintenance')
  );

  return {
    activeProperties,
    activePropertyIds,
    activeUnits,
    activeUnitIds,
    activeTenants,
    activeOwners,
    activeStaff,
  };
}
