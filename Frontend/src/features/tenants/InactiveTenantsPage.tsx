import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../../api';
import { RestoreBinItem } from '../../types';
import { PageHeader } from '../../components/PageHeader';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import {
  UserX,
  UserCheck,
  Search,
  Eye,
  Loader2,
  CheckCircle2,
  X,
} from 'lucide-react';
import { clsx } from 'clsx';

export const isInactiveTenantArchive = (item: any): boolean => {
  if (!item || String(item.entityType || '').toLowerCase() !== 'tenant') return false;
  try {
    const parsed = typeof item.data === 'string' ? JSON.parse(item.data) : item.data;
    return parsed?.archivedReason === 'inactive';
  } catch {
    return false;
  }
};

export const InactiveTenantsPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState('');
  const [itemToReactivate, setItemToReactivate] = useState<RestoreBinItem | null>(null);
  const [itemToView, setItemToView] = useState<RestoreBinItem | null>(null);
  const [toastMsg, setToastMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToastMsg({ type, text });
    setTimeout(() => setToastMsg(null), 4000);
  };

  const { data: allBinItems = [], isLoading } = useQuery<RestoreBinItem[]>({
    queryKey: ['restore-bin-items'],
    queryFn: () => api.restoreBin.getAll(),
  });

  const inactiveTenants = allBinItems.filter((item) => isInactiveTenantArchive(item));

  const { data: viewDetails, isLoading: loadingDetails } = useQuery({
    queryKey: ['restore-bin-details', itemToView?.id],
    queryFn: () => api.restoreBin.getDetails(itemToView!.id),
    enabled: !!itemToView?.id,
  });

  const { data: restoreCheck, isLoading: checkingRestore } = useQuery({
    queryKey: ['restore-bin-check', itemToReactivate?.id],
    queryFn: () => api.restoreBin.checkRestore(itemToReactivate!.id),
    enabled: !!itemToReactivate?.id,
  });

  const reactivateMutation = useMutation({
    mutationFn: (item: RestoreBinItem) =>
      api.restoreBin.restore(item.id, item.entityType, item.entityId, Boolean(restoreCheck?.hasConflict)),
    onSuccess: (_data, item) => {
      queryClient.invalidateQueries({ queryKey: ['restore-bin-items'] });
      queryClient.invalidateQueries({ queryKey: ['tenants'] });
      queryClient.invalidateQueries({ queryKey: ['units'] });
      queryClient.invalidateQueries({ queryKey: ['leases'] });
      queryClient.invalidateQueries({ queryKey: ['invoices-list'] });
      queryClient.invalidateQueries({ queryKey: ['payments-list'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-metrics'] });
      queryClient.invalidateQueries({ queryKey: ['delinquency-report'] });
      queryClient.invalidateQueries({ queryKey: ['payment-history-report'] });
      showToast(`"${item.title}" has been reactivated! Their active profile & billing are restored.`);
      setItemToReactivate(null);
    },
    onError: (err: any) => {
      showToast(err?.message || 'Failed to reactivate tenant', 'error');
      setItemToReactivate(null);
    },
  });

  const filteredItems = inactiveTenants.filter((item) => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    return (
      String(item.title || '').toLowerCase().includes(q) ||
      String(item.subtitle || '').toLowerCase().includes(q) ||
      String(item.deletedBy || '').toLowerCase().includes(q)
    );
  });

  const formatDate = (isoString: string) => {
    try {
      const d = new Date(isoString);
      return d.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return isoString;
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Inactive Tenants"
        description="View archived inactive residents along with their complete billing history. Inactive tenants do not affect any collections, outstanding balances, or financial reports until reactivated."
      />

      {toastMsg && (
        <div
          className={clsx(
            'p-4 rounded-xl border flex items-center gap-3 shadow-sm text-sm font-medium',
            toastMsg.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-600 dark:text-rose-400'
          )}
        >
          <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
          <span>{toastMsg.text}</span>
        </div>
      )}

      {/* Stats & Search */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-card border border-border p-4 rounded-xl shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Inactive Residents</p>
            <h3 className="text-2xl font-extrabold text-foreground mt-1">{inactiveTenants.length}</h3>
            <p className="text-xs text-muted-foreground mt-0.5">Excluded from active reports & billing</p>
          </div>
          <div className="w-11 h-11 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
            <UserX className="w-5 h-5" />
          </div>
        </div>

        <div className="md:col-span-2 bg-card border border-border p-4 rounded-xl shadow-sm flex items-center">
          <div className="relative w-full">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search inactive tenants by name, email, phone..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 w-full bg-background"
            />
          </div>
        </div>
      </div>

      {/* Responsive Table / Cards */}
      <div className="bg-card border border-border rounded-xl shadow-sm overflow-hidden">
        {isLoading ? (
          <div className="p-12 flex flex-col items-center justify-center text-muted-foreground">
            <Loader2 className="w-8 h-8 animate-spin mb-3 text-primary" />
            <p className="text-sm font-medium">Loading inactive tenants...</p>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="p-16 text-center max-w-md mx-auto">
            <div className="w-14 h-14 rounded-2xl bg-muted/60 text-muted-foreground flex items-center justify-center mx-auto mb-4">
              <UserX className="w-7 h-7" />
            </div>
            <h3 className="text-base font-bold text-foreground">No Inactive Tenants</h3>
            <p className="text-xs text-muted-foreground mt-1.5 leading-relaxed">
              {searchQuery
                ? 'No inactive tenants match your search filter.'
                : 'Tenants marked as Inactive will appear here with their read-only invoices & payments until reactivated.'}
            </p>
          </div>
        ) : (
          <>
            {/* Mobile / Tablet Card View */}
            <div className="md:hidden divide-y divide-border">
              {filteredItems.map((item) => (
                <div key={item.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="inline-flex items-center text-[11px] font-semibold px-2 py-0.5 rounded-full border bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20 mb-1.5">
                        Inactive
                      </span>
                      <h4 className="font-bold text-foreground text-sm">{item.title}</h4>
                      <p className="text-xs text-muted-foreground mt-0.5">{item.subtitle || 'No contact details'}</p>
                    </div>
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    Archived: {formatDate(item.deletedAt)} · By {item.deletedBy || 'Property Manager'}
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setItemToView(item)}
                      className="flex-1 bg-blue-500/10 hover:bg-blue-500/20 text-blue-600 dark:text-blue-400 border-blue-500/30 text-xs font-bold h-8"
                    >
                      <Eye className="w-3.5 h-3.5 mr-1" /> View Billing
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setItemToReactivate(item)}
                      className="flex-1 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 text-xs font-bold h-8"
                    >
                      <UserCheck className="w-3.5 h-3.5 mr-1" /> Reactivate
                    </Button>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table View */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-sm border-collapse">
                <thead>
                  <tr className="border-b border-border bg-muted/30 text-xs font-bold text-muted-foreground uppercase tracking-wider">
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Resident</th>
                    <th className="py-3 px-4">Contact / Summary</th>
                    <th className="py-3 px-4">Marked Inactive At</th>
                    <th className="py-3 px-4">By</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {filteredItems.map((item) => (
                    <tr key={item.id} className="hover:bg-muted/20 transition-colors">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className="inline-flex items-center text-xs font-semibold px-2.5 py-1 rounded-full border bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20">
                          <UserX className="w-3.5 h-3.5 mr-1" />
                          Inactive
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-bold text-foreground text-sm">{item.title}</div>
                        <div className="text-[11px] font-mono text-muted-foreground opacity-75">
                          ID: {item.entityId ? item.entityId.substring(0, 12) : item.id}
                        </div>
                      </td>
                      <td className="py-3 px-4 max-w-xs">
                        <div className="text-xs text-muted-foreground truncate">
                          {item.subtitle || 'No extra contact info'}
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-xs text-muted-foreground">
                        {formatDate(item.deletedAt)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className="inline-flex items-center text-xs font-medium text-foreground/80 bg-muted px-2 py-0.5 rounded">
                          {item.deletedBy || 'Property Manager'}
                        </span>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setItemToView(item)}
                            className="bg-blue-500/10 hover:bg-blue-500/20 text-blue-600 dark:text-blue-400 border-blue-500/30 text-xs font-bold flex items-center h-8 px-2.5"
                          >
                            <Eye className="w-3.5 h-3.5 mr-1" /> View Billing
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setItemToReactivate(item)}
                            className="bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 text-xs font-bold flex items-center h-8 px-2.5"
                          >
                            <UserCheck className="w-3.5 h-3.5 mr-1" /> Reactivate
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Read-Only Billing History Modal */}
      {itemToView && createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-card border border-border rounded-2xl shadow-2xl w-full max-w-4xl max-h-[88vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-border bg-muted/30">
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 text-[10px] font-bold uppercase rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                    Inactive Resident Archive
                  </span>
                  <span className="text-xs text-muted-foreground uppercase font-semibold">Read-Only Billing</span>
                </div>
                <h3 className="text-lg font-extrabold text-foreground mt-1">{itemToView.title}</h3>
                {itemToView.subtitle && <p className="text-xs text-muted-foreground">{itemToView.subtitle}</p>}
              </div>
              <button
                onClick={() => setItemToView(null)}
                className="p-2 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-6">
              {loadingDetails ? (
                <div className="py-12 flex flex-col items-center justify-center text-muted-foreground">
                  <Loader2 className="w-7 h-7 animate-spin text-primary mb-2" />
                  <p className="text-sm font-medium">Loading invoices, payments & billing history...</p>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-3.5 rounded-xl border border-border bg-muted/20">
                      <p className="text-[10px] font-bold uppercase text-muted-foreground">Total Invoiced</p>
                      <p className="text-lg font-black text-foreground mt-0.5">${Number(viewDetails?.summary?.totalInvoiced || 0).toLocaleString()}</p>
                      <p className="text-[11px] text-muted-foreground">{viewDetails?.summary?.invoiceCount || 0} invoices</p>
                    </div>
                    <div className="p-3.5 rounded-xl border border-emerald-500/20 bg-emerald-500/5">
                      <p className="text-[10px] font-bold uppercase text-emerald-600 dark:text-emerald-400">Total Paid</p>
                      <p className="text-lg font-black text-emerald-600 dark:text-emerald-400 mt-0.5">${Number(viewDetails?.summary?.totalPaid || 0).toLocaleString()}</p>
                      <p className="text-[11px] text-muted-foreground">{viewDetails?.summary?.paymentCount || 0} payments</p>
                    </div>
                    <div className="p-3.5 rounded-xl border border-rose-500/20 bg-rose-500/5">
                      <p className="text-[10px] font-bold uppercase text-rose-600 dark:text-rose-400">Outstanding</p>
                      <p className="text-lg font-black text-rose-600 dark:text-rose-400 mt-0.5">${Number(viewDetails?.summary?.totalOutstanding || 0).toLocaleString()}</p>
                      <p className="text-[11px] text-muted-foreground">Unpaid balance</p>
                    </div>
                    <div className="p-3.5 rounded-xl border border-border bg-muted/20">
                      <p className="text-[10px] font-bold uppercase text-muted-foreground">Maintenance</p>
                      <p className="text-lg font-black text-foreground mt-0.5">{viewDetails?.summary?.maintenanceCount || 0}</p>
                      <p className="text-[11px] text-muted-foreground">Recorded tickets</p>
                    </div>
                  </div>

                  <div>
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-muted-foreground mb-2">
                      Invoices ({viewDetails?.invoices?.length || 0})
                    </h4>
                    {!viewDetails?.invoices?.length ? (
                      <p className="text-xs text-muted-foreground italic p-3 rounded-lg border border-border/60 bg-muted/10">No invoices found.</p>
                    ) : (
                      <div className="border border-border rounded-xl overflow-hidden overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-muted/40 text-muted-foreground uppercase text-[10px]">
                            <tr>
                              <th className="py-2 px-3">Due Date</th>
                              <th className="py-2 px-3">Resident</th>
                              <th className="py-2 px-3">Amount</th>
                              <th className="py-2 px-3">Paid</th>
                              <th className="py-2 px-3">Balance</th>
                              <th className="py-2 px-3">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border">
                            {viewDetails.invoices.map((inv: any) => (
                              <tr key={inv.id}>
                                <td className="py-2 px-3 font-medium">{inv.dueDate}</td>
                                <td className="py-2 px-3">{inv.tenantName}</td>
                                <td className="py-2 px-3 font-bold">${Number(inv.amount).toLocaleString()}</td>
                                <td className="py-2 px-3 text-emerald-600 font-semibold">${Number(inv.paidAmount).toLocaleString()}</td>
                                <td className="py-2 px-3 text-rose-500 font-bold">${Number(inv.balance).toLocaleString()}</td>
                                <td className="py-2 px-3">
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-muted">{inv.status}</span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  <div>
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-muted-foreground mb-2">
                      Paid Payments ({viewDetails?.payments?.length || 0})
                    </h4>
                    {!viewDetails?.payments?.length ? (
                      <p className="text-xs text-muted-foreground italic p-3 rounded-lg border border-border/60 bg-muted/10">No payments found.</p>
                    ) : (
                      <div className="border border-border rounded-xl overflow-hidden overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-muted/40 text-muted-foreground uppercase text-[10px]">
                            <tr>
                              <th className="py-2 px-3">Paid Date</th>
                              <th className="py-2 px-3">Resident</th>
                              <th className="py-2 px-3">Amount</th>
                              <th className="py-2 px-3">Method</th>
                              <th className="py-2 px-3">Reference</th>
                              <th className="py-2 px-3">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border">
                            {viewDetails.payments.map((pay: any) => (
                              <tr key={pay.id}>
                                <td className="py-2 px-3 font-medium">{pay.paidDate}</td>
                                <td className="py-2 px-3">{pay.tenantName}</td>
                                <td className="py-2 px-3 font-bold text-emerald-600">${Number(pay.amount).toLocaleString()}</td>
                                <td className="py-2 px-3">{pay.paymentMethod}</td>
                                <td className="py-2 px-3 font-mono text-[11px]">{pay.referenceNumber || '-'}</td>
                                <td className="py-2 px-3">
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-600">{pay.status}</span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>

            <div className="px-6 py-3 border-t border-border bg-muted/20 flex justify-end">
              <Button variant="outline" size="sm" onClick={() => setItemToView(null)}>
                Close
              </Button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Confirm Reactivate Dialog (Yes/No on conflict) */}
      <ConfirmDialog
        open={!!itemToReactivate}
        onOpenChange={(open) => !open && setItemToReactivate(null)}
        title={restoreCheck?.hasConflict ? '⚠️ Unit Occupied / Unavailable' : 'Reactivate Resident'}
        description={
          checkingRestore
            ? 'Checking previous unit availability...'
            : restoreCheck?.hasConflict
            ? `${restoreCheck.warningMessage} Click "Yes, Reactivate Fresh" to permanently clear old billing and reactivate as Unassigned, or "Cancel" to keep safely in Inactive Tenants.`
            : `Are you sure you want to reactivate "${itemToReactivate?.title}"? Their profile, invoices, payments, and financial reports will become active again.`
        }
        confirmText={restoreCheck?.hasConflict ? 'Yes, Clear Old Data & Reactivate' : 'Yes, Reactivate'}
        variant={restoreCheck?.hasConflict ? 'destructive' : 'default'}
        loading={reactivateMutation.isPending || checkingRestore}
        onConfirm={() => itemToReactivate && reactivateMutation.mutate(itemToReactivate)}
      />
    </div>
  );
};

export default InactiveTenantsPage;
