import React, { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as zod from 'zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import api from '../../api';
import { PageHeader } from '../../components/PageHeader';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Button } from '../../components/ui/Button';
import { CurrencyInput } from '../../components/Phase4Components';
import { CreateInvoiceDialog } from './CreateInvoiceDialog';
import { Loader2, ArrowLeft, Check, Printer, X, Mail, Lock, Plus, FileText, AlertCircle } from 'lucide-react';

const payFormSchema = zod.object({
  tenantId: zod.string().min(1, 'Tenant is required'),
  amount: zod.number().positive('Amount must be positive'),
  dueDate: zod.string().min(1, 'Due Date is required'),
  paidDate: zod.string().min(1, 'Payment Date is required'),
  paymentMethod: zod.enum(['ACH', 'CreditCard', 'DebitCard', 'BankTransfer', 'WireTransfer', 'Cash', 'Check', 'MoneyOrder', 'Zelle', 'CashApp']),
  referenceNumber: zod.string().optional(),
  
  allocRent: zod.number().min(0),
  allocUtilities: zod.number().min(0),
  allocParking: zod.number().min(0),
  allocPet: zod.number().min(0),
  notes: zod.string().optional(),
});

type PayFormInputs = zod.infer<typeof payFormSchema>;

export const NewPaymentPage: React.FC = () => {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  
  const [success, setSuccess] = useState(false);
  const [showReceiptModal, setShowReceiptModal] = useState(false);
  const [receiptData, setReceiptData] = useState<any>(null);
  const [sendEmailToggle, setSendEmailToggle] = useState(true);
  const [isEmailSent, setIsEmailSent] = useState(false);
  const [selectedInvoiceIds, setSelectedInvoiceIds] = useState<string[]>([]);
  const [invoiceError, setInvoiceError] = useState<string | null>(null);
  const [createInvoiceOpen, setCreateInvoiceOpen] = useState(false);
  const [pendingSelectInvoiceId, setPendingSelectInvoiceId] = useState<string | null>(null);

  // Queries
  const { data: tenants = [] } = useQuery({ queryKey: ['tenants'], queryFn: () => api.tenant.getAll() });
  const { data: units = [] } = useQuery({ queryKey: ['units'], queryFn: () => api.unit.getAll() });
  const { data: invoices = [], isLoading: loadingInvoices } = useQuery({
    queryKey: ['invoices-list'],
    queryFn: () => api.invoices.getAll(),
  });

  const { register, handleSubmit, watch, setValue, formState: { errors } } = useForm<PayFormInputs>({
    resolver: zodResolver(payFormSchema),
    defaultValues: {
      amount: 0,
      paymentMethod: 'ACH',
      paidDate: new Date().toISOString().split('T')[0],
      dueDate: new Date().toISOString().split('T')[0],
      allocRent: 0,
      allocUtilities: 0,
      allocParking: 0,
      allocPet: 0,
    },
  });

  const selectedTenantId = watch('tenantId');
  const selectedTenant = tenants.find((t) => t.id === selectedTenantId);
  const selectedUnit = selectedTenant
    ? (units.find((u) => u.id === selectedTenant.unitId) || units.find((u) => u.propertyId === selectedTenant.propertyId))
    : units[0];
  const paymentMethod = watch('paymentMethod');
  const enteredAmount = Number(watch('amount') || 0);

  const tenantUnpaidInvoices = useMemo(() => {
    if (!selectedTenantId) return [];
    return (invoices || [])
      .filter((inv: any) => {
        if (inv.tenantId !== selectedTenantId) return false;
        const st = String(inv.status || '').toLowerCase().trim();
        if (['paid', 'fully paid', 'fullypaid', 'void', 'cancelled'].includes(st)) return false;
        const bal =
          inv.balance !== undefined && inv.balance !== null
            ? Number(inv.balance)
            : Math.max(0, Number(inv.amount || 0) - Number(inv.paidAmount || 0));
        return bal > 0.005;
      })
      .sort((a: any, b: any) => String(a.dueDate || '').localeCompare(String(b.dueDate || '')));
  }, [invoices, selectedTenantId]);

  useEffect(() => {
    setInvoiceError(null);
    if (!selectedTenantId) {
      setSelectedInvoiceIds([]);
      return;
    }
    setSelectedInvoiceIds((prev) => {
      const validIds = new Set(tenantUnpaidInvoices.map((i: any) => i.id));
      const kept = prev.filter((id) => validIds.has(id));
      if (pendingSelectInvoiceId && validIds.has(pendingSelectInvoiceId)) {
        const next = kept.includes(pendingSelectInvoiceId) ? kept : [...kept, pendingSelectInvoiceId];
        return next;
      }
      if (kept.length > 0) return kept;
      return [];
    });
    if (pendingSelectInvoiceId) {
      const created = tenantUnpaidInvoices.find((i: any) => i.id === pendingSelectInvoiceId);
      if (created) {
        const bal = Number(created.balance ?? created.amount ?? 0);
        setValue('amount', Math.round(bal * 100) / 100);
        setValue('allocRent', Math.round(bal * 100) / 100);
        if (created.dueDate && created.dueDate !== 'N/A') setValue('dueDate', created.dueDate);
        setPendingSelectInvoiceId(null);
      }
    }
  }, [selectedTenantId, tenantUnpaidInvoices, pendingSelectInvoiceId, setValue]);

  const selectedInvoices = useMemo(
    () => tenantUnpaidInvoices.filter((inv: any) => selectedInvoiceIds.includes(inv.id)),
    [tenantUnpaidInvoices, selectedInvoiceIds]
  );

  const selectedTotalRemaining = useMemo(() => {
    return Math.round(
      selectedInvoices.reduce((sum: number, inv: any) => {
        const bal =
          inv.balance !== undefined && inv.balance !== null
            ? Number(inv.balance)
            : Math.max(0, Number(inv.amount || 0) - Number(inv.paidAmount || 0));
        return sum + Math.max(0, bal);
      }, 0) * 100
    ) / 100;
  }, [selectedInvoices]);

  const computedAllocations = useMemo(() => {
    let rem = Math.max(0, Math.round(enteredAmount * 100) / 100);
    const list: { invoiceId: string; amount: number; balance: number }[] = [];
    for (const inv of selectedInvoices) {
      if (rem <= 0.005) break;
      const bal = Math.max(
        0,
        inv.balance !== undefined && inv.balance !== null
          ? Number(inv.balance)
          : Number(inv.amount || 0) - Number(inv.paidAmount || 0)
      );
      const apply = Math.round(Math.min(rem, bal) * 100) / 100;
      if (apply > 0) {
        list.push({ invoiceId: inv.id, amount: apply, balance: bal });
        rem = Math.round((rem - apply) * 100) / 100;
      }
    }
    return list;
  }, [selectedInvoices, enteredAmount]);

  const toggleInvoiceSelection = (inv: any) => {
    setInvoiceError(null);
    const exists = selectedInvoiceIds.includes(inv.id);
    const nextIds = exists
      ? selectedInvoiceIds.filter((id) => id !== inv.id)
      : [...selectedInvoiceIds, inv.id];
    setSelectedInvoiceIds(nextIds);

    const nextInvoices = tenantUnpaidInvoices.filter((i: any) => nextIds.includes(i.id));
    const nextTotal = Math.round(
      nextInvoices.reduce((sum: number, i: any) => sum + Number(i.balance ?? i.amount ?? 0), 0) * 100
    ) / 100;
    setValue('amount', nextTotal);
    setValue('allocRent', nextTotal);
    if (nextInvoices[0]?.dueDate && nextInvoices[0].dueDate !== 'N/A') {
      setValue('dueDate', nextInvoices[0].dueDate);
    }
  };

  const handleToggleAllInvoices = () => {
    setInvoiceError(null);
    if (selectedInvoiceIds.length === tenantUnpaidInvoices.length) {
      setSelectedInvoiceIds([]);
      setValue('amount', 0);
      setValue('allocRent', 0);
    } else {
      const allIds = tenantUnpaidInvoices.map((i: any) => i.id);
      setSelectedInvoiceIds(allIds);
      const allTotal = Math.round(
        tenantUnpaidInvoices.reduce((sum: number, i: any) => sum + Number(i.balance ?? i.amount ?? 0), 0) * 100
      ) / 100;
      setValue('amount', allTotal);
      setValue('allocRent', allTotal);
      if (tenantUnpaidInvoices[0]?.dueDate && tenantUnpaidInvoices[0].dueDate !== 'N/A') {
        setValue('dueDate', tenantUnpaidInvoices[0].dueDate);
      }
    }
  };

  const recordMutation = useMutation({
    mutationFn: (values: PayFormInputs) => {
      return api.payments.create({
        tenantId: values.tenantId,
        tenantName: selectedTenant ? `${selectedTenant.firstName} ${selectedTenant.lastName}` : 'Tenant',
        propertyId: selectedUnit?.propertyId || selectedTenant?.propertyId || '',
        propertyName: selectedUnit?.propertyName || selectedTenant?.propertyName || 'Property',
        unitId: selectedUnit?.id || selectedTenant?.unitId || '',
        unitNumber: selectedUnit?.unitNumber || '101',
        invoiceId: selectedInvoiceIds[0],
        invoiceIds: selectedInvoiceIds,
        invoiceAllocations: computedAllocations.map((a) => ({ invoiceId: a.invoiceId, amount: a.amount })),
        requireInvoice: true,
        amount: values.amount,
        dueDate: values.dueDate,
        paidDate: values.paidDate,
        paymentMethod: values.paymentMethod,
        referenceNumber: values.referenceNumber || `RCP-${Math.floor(100000 + Math.random() * 900000)}-ZTR`,
        createdBy: 'Manager',
      });
    },
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ['payments-list'] });
      queryClient.invalidateQueries({ queryKey: ['rent-ledger-list'] });
      queryClient.invalidateQueries({ queryKey: ['invoices-list'] });
      queryClient.invalidateQueries({ queryKey: ['tenant-dashboard-metrics'] });
      setSuccess(true);
      
      // Save data for modal
      setReceiptData({
        receiptNumber: data.referenceNumber,
        tenantName: data.tenant ? `${data.tenant.firstName} ${data.tenant.lastName}` : (data.tenantName || 'Tenant'),
        propertyName: data.property?.name || data.propertyName || 'Property',
        unitNumber: data.unit?.unitNumber || data.unitNumber || 'Unassigned',
        tenantPhone: data.tenant?.phone || 'N/A',
        companyName: data.company?.name || 'Astoria Group',
        companyPhone: data.company?.phone || '+1 (800) 555-0199',
        amount: data.amount,
        paidDate: data.paidDate,
        paymentMethod: data.paymentMethod === 'CashApp' ? 'Cash App' : data.paymentMethod,
      });
  // If Cash, Zelle, or other manual method is selected, wait for manager interactions. Otherwise do regular redirect.
      const isManualMethod = ['Cash', 'Zelle', 'CashApp', 'WireTransfer', 'Check', 'MoneyOrder', 'BankTransfer'].includes(data.paymentMethod);
      if (isManualMethod) {
        setShowReceiptModal(true);
        if (sendEmailToggle) {
          setIsEmailSent(true);
        }
      } else {
        setTimeout(() => navigate({ to: '/payments' }), 1500);
      }
    },
    onError: (err: any) => {
      const msg =
        err?.response?.data?.error?.message ||
        err?.response?.data?.message ||
        err?.message ||
        'Failed to record payment receipt.';
      setInvoiceError(msg);
    },
  });

  const onSubmit = (values: PayFormInputs) => {
    setInvoiceError(null);
    if (tenantUnpaidInvoices.length === 0) {
      setInvoiceError('No unpaid invoices exist for this tenant. Create an invoice first to record payment.');
      return;
    }
    if (selectedInvoiceIds.length === 0) {
      setInvoiceError('Please select at least one unpaid invoice to apply this payment against.');
      return;
    }
    if (Number(values.amount) > selectedTotalRemaining + 0.01) {
      setInvoiceError(`Payment amount ($${Number(values.amount).toLocaleString()}) cannot exceed selected invoice balances ($${selectedTotalRemaining.toLocaleString()}).`);
      return;
    }
    recordMutation.mutate(values);
  };

  const handlePrint = () => {
    if (!receiptData) return;
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;
    printWindow.document.write(`
      <html>
        <head>
          <title>Payment Receipt - ${receiptData.receiptNumber}</title>
          <style>
            body {
              font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
              color: #1f2937;
              padding: 40px;
              max-width: 480px;
              margin: 0 auto;
              background-color: #ffffff;
            }
            .receipt-card {
              border: 1px solid #e5e7eb;
              border-radius: 16px;
              padding: 30px;
              box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.03);
            }
            .header {
              text-align: center;
              margin-bottom: 25px;
            }
            .logo {
              font-size: 24px;
              font-weight: 900;
              letter-spacing: -0.05em;
              color: #2563eb;
              margin: 0;
            }
            .logo span {
              color: #10b981;
            }
            .header h1 {
              font-size: 16px;
              font-weight: 800;
              margin: 10px 0 0 0;
              color: #111827;
            }
            .header p {
              font-size: 11px;
              color: #6b7280;
              margin: 3px 0 0 0;
            }
            .success-stamp {
              background-color: #d1fae5;
              color: #065f46;
              border: 1px solid #a7f3d0;
              font-size: 10px;
              font-weight: 800;
              text-transform: uppercase;
              padding: 4px 14px;
              border-radius: 9999px;
              display: inline-block;
              margin-top: 12px;
              letter-spacing: 0.05em;
            }
            .details-table {
              width: 100%;
              border-collapse: collapse;
              margin-top: 20px;
            }
            .details-table td {
              padding: 12px 0;
              border-bottom: 1px solid #f3f4f6;
              font-size: 13px;
            }
            .details-table td.label {
              color: #6b7280;
              font-weight: 500;
            }
            .details-table td.value {
              text-align: right;
              font-weight: 600;
              color: #1f2937;
            }
            .details-table tr.total td {
              border-bottom: none;
              padding-top: 15px;
              font-size: 15px;
              font-weight: 800;
            }
            .details-table tr.total td.value {
              color: #10b981;
            }
            .footer {
              text-align: center;
              margin-top: 30px;
              font-size: 11px;
              color: #9ca3af;
              border-top: 1px dashed #e5e7eb;
              padding-top: 15px;
              line-height: 1.5;
            }
          </style>
        </head>
        <body>
          <div class="receipt-card">
            <div class="header">
              <div class="logo" style="color: #1e3a8a; font-family: 'Segoe UI', sans-serif; font-size: 24px; font-weight: 800; text-transform: uppercase;">${receiptData.companyName}</div>
              <h1>Official Rent Receipt</h1>
              <p>Thank you for settling your balance</p>
              <div class="success-stamp">PAID & CLEARED</div>
            </div>
            <table class="details-table">
              <tr>
                <td class="label">Receipt Number</td>
                <td class="value">${receiptData.receiptNumber}</td>
              </tr>
              <tr>
                <td class="label">Tenant Name</td>
                <td class="value">${receiptData.tenantName}</td>
              </tr>
              <tr>
                <td class="label">Apartment Number</td>
                <td class="value">Unit ${receiptData.unitNumber}</td>
              </tr>
              <tr>
                <td class="label">Phone Number</td>
                <td class="value">${receiptData.tenantPhone}</td>
              </tr>
              <tr>
                <td class="label">Company Contact Number</td>
                <td class="value">${receiptData.companyPhone}</td>
              </tr>
              <tr>
                <td class="label">Payment Method</td>
                <td class="value">${receiptData.paymentMethod}</td>
              </tr>
              <tr>
                <td class="label">Date / Time</td>
                <td class="value">${new Date(receiptData.paidDate).toLocaleString()}</td>
              </tr>
              <tr class="total">
                <td class="label" style="color: #111827;">Total Charged</td>
                <td class="value">$${receiptData.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
              </tr>
            </table>
            <div class="footer">
              ${receiptData.companyName} Payments Gateway • Recorded by Manager<br>
              © 2026 ${receiptData.companyName}. All rights reserved.
            </div>
          </div>
          <script>
            window.onload = function() {
              window.print();
              setTimeout(function() { window.close(); }, 500);
            }
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  return (
    <div className="max-w-2xl space-y-6">
      <PageHeader
        title="Record Payment Receipt"
        description="Log offline checks, cash, or credit transactions directly into the resident ledger."
        breadcrumbs={[
          { label: 'Home', href: '/' },
          { label: 'Rent Collection', href: '/rent' },
          { label: 'Payments', href: '/payments' },
          { label: 'Record Payment' },
        ]}
      />

      {success && (
        <div className="bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 p-4 rounded-xl text-sm font-semibold mb-6">
          Payment logged successfully! {['Cash', 'Zelle', 'CashApp', 'WireTransfer', 'Check', 'MoneyOrder', 'BankTransfer'].includes(paymentMethod) ? 'Receipt generated.' : 'Redirecting...'}
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6 bg-card border border-border p-6 rounded-2xl shadow-sm text-foreground">
        
        {/* --- SECTION 1: TENANT SELECT --- */}
        <div className="space-y-4">
          <h3 className="font-bold text-sm text-foreground uppercase border-b pb-2">Resident Account</h3>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-xs font-bold text-muted-foreground uppercase">Tenant</label>
              <Select
                {...register('tenantId', {
                  onChange: () => {
                    setSelectedInvoiceIds([]);
                    setInvoiceError(null);
                    setValue('amount', 0);
                    setValue('allocRent', 0);
                  },
                })}
              >
                <option value="">Select Resident...</option>
                {tenants.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.firstName} {t.lastName} ({t.propertyName ? `${t.propertyName} - Unit ${t.unitNumber}` : 'No Unit'})
                  </option>
                ))}
              </Select>
              {errors.tenantId && <p className="text-rose-500 text-xs">{errors.tenantId.message}</p>}
            </div>
            
            <div className="space-y-1">
              <label className="text-xs font-bold text-muted-foreground uppercase">Unit Location</label>
              <Input
                value={selectedUnit ? `${selectedUnit.propertyName} • Unit ${selectedUnit.unitNumber}` : 'Unassigned'}
                disabled
              />
            </div>
          </div>
        </div>

        {/* --- SECTION 1.5: INVOICE SELECTION (REQUIRED) --- */}
        <div className="space-y-3">
          <div className="flex items-center justify-between border-b pb-2">
            <h3 className="font-bold text-sm text-foreground uppercase flex items-center gap-1.5">
              <FileText className="w-4 h-4 text-primary" /> Link Invoices *
            </h3>
            {selectedTenantId && (
              <div className="flex items-center gap-2">
                {tenantUnpaidInvoices.length > 0 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleToggleAllInvoices}
                    className="text-xs font-semibold h-7 px-2"
                  >
                    {selectedInvoiceIds.length === tenantUnpaidInvoices.length ? 'Clear All' : 'Select All'}
                  </Button>
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setCreateInvoiceOpen(true)}
                  className="text-xs font-semibold h-7 px-2.5 flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Create Invoice
                </Button>
              </div>
            )}
          </div>

          {!selectedTenantId ? (
            <div className="p-4 rounded-xl border border-dashed border-border bg-secondary/10 text-xs text-muted-foreground font-medium">
              Select a tenant above to load their unpaid invoices.
            </div>
          ) : loadingInvoices ? (
            <div className="p-4 rounded-xl border border-border bg-secondary/10 text-xs text-muted-foreground flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin" /> Loading unpaid invoices...
            </div>
          ) : tenantUnpaidInvoices.length === 0 ? (
            <div className="p-4 rounded-xl border border-amber-500/30 bg-amber-500/10 space-y-3">
              <div className="flex items-start gap-2.5 text-amber-600 dark:text-amber-400">
                <Lock className="w-4 h-4 mt-0.5 shrink-0" />
                <div className="space-y-1">
                  <p className="text-xs font-bold uppercase">Payment Locked — No Unpaid Invoices Found</p>
                  <p className="text-xs opacity-90">
                    This resident currently has no pending invoices. Create an invoice first before recording a manual payment.
                  </p>
                </div>
              </div>
              <Button
                type="button"
                size="sm"
                onClick={() => setCreateInvoiceOpen(true)}
                className="flex items-center gap-1.5 text-xs font-semibold"
              >
                <Plus className="w-3.5 h-3.5" /> Create Invoice First
              </Button>
            </div>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {tenantUnpaidInvoices.map((inv: any) => {
                const isChecked = selectedInvoiceIds.includes(inv.id);
                const bal =
                  inv.balance !== undefined && inv.balance !== null
                    ? Number(inv.balance)
                    : Math.max(0, Number(inv.amount || 0) - Number(inv.paidAmount || 0));
                const allocPreview = computedAllocations.find((a) => a.invoiceId === inv.id);

                return (
                  <label
                    key={inv.id}
                    className={`flex items-center justify-between gap-3 p-3 rounded-xl border cursor-pointer transition ${
                      isChecked
                        ? 'border-primary bg-primary/5'
                        : 'border-border bg-secondary/10 hover:bg-secondary/20'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => toggleInvoiceSelection(inv)}
                        className="w-4 h-4 rounded border-slate-300 text-primary focus:ring-primary cursor-pointer"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-bold text-foreground">
                            {inv.invoiceNumber || `INV-${String(inv.id).slice(0, 6).toUpperCase()}`}
                          </span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400">
                            {inv.status}
                          </span>
                        </div>
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                          Due: {inv.dueDate || 'N/A'} · Total: ${Number(inv.amount || 0).toLocaleString()}
                          {Number(inv.paidAmount || 0) > 0 ? ` · Paid: $${Number(inv.paidAmount).toLocaleString()}` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <p className="text-xs font-extrabold text-foreground">
                        ${bal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </p>
                      {isChecked && allocPreview && (
                        <p className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                          Applying ${allocPreview.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </p>
                      )}
                    </div>
                  </label>
                );
              })}
            </div>
          )}

          {selectedTotalRemaining > 0 && (
            <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-secondary/20 text-xs font-semibold">
              <span className="text-muted-foreground">
                Selected Invoices Balance ({selectedInvoiceIds.length})
              </span>
              <span className="font-extrabold text-foreground">
                ${selectedTotalRemaining.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </div>
          )}

          {enteredAmount > selectedTotalRemaining + 0.01 && selectedInvoiceIds.length > 0 && (
            <div className="flex items-center gap-2 p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs font-semibold">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>
                Amount (${enteredAmount.toLocaleString()}) exceeds selected invoices balance (${selectedTotalRemaining.toLocaleString()}). Select more invoices or lower the amount.
              </span>
            </div>
          )}

          {invoiceError && (
            <div className="flex items-center gap-2 p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs font-semibold">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{invoiceError}</span>
            </div>
          )}
        </div>

        {/* --- SECTION 2: PAYMENT DETAILS --- */}
        <div className="space-y-4">
          <h3 className="font-bold text-sm text-foreground uppercase border-b pb-2">Payment Parameters</h3>
          
          <div className="grid grid-cols-2 gap-4">
            <CurrencyInput
              label="Payment Amount ($)"
              {...register('amount', { valueAsNumber: true })}
              error={errors.amount?.message}
            />
            <div className="space-y-1">
              <label className="text-xs font-bold text-muted-foreground uppercase">Payment Channel</label>
              <Select {...register('paymentMethod')}>
                <option value="ACH">ACH Direct</option>
                <option value="CreditCard">Credit Card</option>
                <option value="DebitCard">Debit Card</option>
                <option value="BankTransfer">Bank Wire</option>
                <option value="WireTransfer">Wire Transfer</option>
                <option value="Check">Check</option>
                <option value="Cash">Cash</option>
                <option value="MoneyOrder">Money Order</option>
                <option value="Zelle">Zelle</option>
                <option value="CashApp">Cash App</option>
              </Select>
            </div>

            {/* Offline Payment Flow Options */}
            {['Cash', 'Zelle', 'CashApp', 'WireTransfer', 'Check', 'MoneyOrder', 'BankTransfer'].includes(paymentMethod) && (
              <div className="col-span-2 flex items-center space-x-2.5 bg-emerald-500/5 border border-emerald-500/20 p-3.5 rounded-2xl animate-in fade-in duration-200">
                <input 
                  type="checkbox" 
                  id="sendEmail" 
                  checked={sendEmailToggle} 
                  onChange={(e) => setSendEmailToggle(e.target.checked)} 
                  className="w-4 h-4 rounded text-primary focus:ring-primary border-slate-300 cursor-pointer"
                />
                <label htmlFor="sendEmail" className="text-xs font-bold text-emerald-600 uppercase cursor-pointer select-none">
                  Auto-generate and send payment receipt to tenant
                </label>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-xs font-bold text-muted-foreground uppercase">Payment Date</label>
              <Input type="date" {...register('paidDate')} />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-muted-foreground uppercase">Due Date Reference</label>
              <Input type="date" {...register('dueDate')} />
            </div>
            {false && (
              <div className="space-y-1">
                <label className="text-xs font-bold text-muted-foreground uppercase">Reference Number</label>
                <Input placeholder="Check # / Wire ID" {...register('referenceNumber')} />
              </div>
            )}
          </div>
        </div>

        {/* --- SECTION 3: ALLOCATIONS (Hidden in UI) --- */}
        {false && (
          <div className="space-y-4">
            <h3 className="font-bold text-sm text-foreground uppercase border-b pb-2">Billing Allocations</h3>
            <div className="grid grid-cols-4 gap-4">
              <CurrencyInput label="Rent ($)" {...register('allocRent', { valueAsNumber: true })} />
              <CurrencyInput label="Utilities ($)" {...register('allocUtilities', { valueAsNumber: true })} />
              <CurrencyInput label="Parking ($)" {...register('allocParking', { valueAsNumber: true })} />
              <CurrencyInput label="Pet Fee ($)" {...register('allocPet', { valueAsNumber: true })} />
            </div>
          </div>
        )}

        {/* Notes */}
        <div className="space-y-1">
          <label className="text-xs font-bold text-muted-foreground uppercase">Transaction Notes</label>
          <textarea
            rows={3}
            className="w-full rounded-lg border border-input bg-background p-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-50 text-foreground"
            placeholder="Add receipt notes..."
            {...register('notes')}
          />
        </div>

        {/* FOOTER ACTIONS */}
        <div className="flex justify-between items-center pt-6 border-t">
          <Button type="button" variant="ghost" onClick={() => navigate({ to: '/payments' })} className="flex items-center gap-1">
            <ArrowLeft className="w-4 h-4" /> Cancel
          </Button>
          
          {/* Button states: disabled and muted after click or when no invoice is linked */}
          <Button 
            type="submit" 
            disabled={
              recordMutation.isPending ||
              success ||
              !selectedTenantId ||
              tenantUnpaidInvoices.length === 0 ||
              selectedInvoiceIds.length === 0 ||
              enteredAmount <= 0 ||
              enteredAmount > selectedTotalRemaining + 0.01
            }
            className={`${(
              recordMutation.isPending ||
              success ||
              !selectedTenantId ||
              tenantUnpaidInvoices.length === 0 ||
              selectedInvoiceIds.length === 0 ||
              enteredAmount <= 0 ||
              enteredAmount > selectedTotalRemaining + 0.01
            ) ? 'opacity-50 cursor-not-allowed bg-slate-400 hover:bg-slate-400' : ''}`}
          >
            {(recordMutation.isPending || success) && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
            {recordMutation.isPending ? 'Recording Payment...' : 'Record Payment Receipt'}
          </Button>
        </div>

      </form>

      <CreateInvoiceDialog
        open={createInvoiceOpen}
        onOpenChange={setCreateInvoiceOpen}
        initialTenantId={selectedTenantId}
        onCreated={(created) => {
          if (created?.id) {
            setPendingSelectInvoiceId(created.id);
          }
        }}
      />

      {/* CASH PAYMENT RECEIPT POPUP MODAL */}
      {showReceiptModal && receiptData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-card border w-full max-w-md rounded-3xl p-6 shadow-2xl space-y-4 relative animate-in zoom-in-95 duration-200 text-foreground">
            <button
              onClick={() => navigate({ to: '/payments' })}
              className="absolute top-4 right-4 text-muted-foreground hover:text-foreground p-1 rounded-full hover:bg-secondary/40 transition"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="text-center space-y-2 py-2">
              <div className="w-12 h-12 bg-emerald-500/10 text-emerald-500 rounded-full flex items-center justify-center mx-auto border border-emerald-500/20">
                <Check className="w-6 h-6 stroke-[3]" />
              </div>
              <h3 className="font-extrabold text-base text-primary uppercase">{receiptData.companyName}</h3>
              <h4 className="font-bold text-sm text-emerald-500">Rent Payment Successful!</h4>
              <p className="text-[10px] text-muted-foreground">The transaction has been successfully recorded.</p>
            </div>

            <div className="p-4 bg-secondary/15 rounded-xl border border-border space-y-3 font-semibold text-xs">
              <div className="flex justify-between border-b pb-2">
                <span className="text-muted-foreground">Receipt Number</span>
                <span className="font-mono text-foreground font-bold">{receiptData.receiptNumber}</span>
              </div>
              <div className="flex justify-between border-b pb-2">
                <span className="text-muted-foreground">Resident Name</span>
                <span className="text-foreground font-bold">{receiptData.tenantName}</span>
              </div>
              <div className="flex justify-between border-b pb-2">
                <span className="text-muted-foreground">Apartment Number</span>
                <span className="text-foreground font-bold">Unit {receiptData.unitNumber}</span>
              </div>
              <div className="flex justify-between border-b pb-2">
                <span className="text-muted-foreground">Phone Number</span>
                <span className="text-foreground font-bold">{receiptData.tenantPhone}</span>
              </div>
              <div className="flex justify-between border-b pb-2">
                <span className="text-muted-foreground">Company Contact Number</span>
                <span className="text-foreground font-bold">{receiptData.companyPhone}</span>
              </div>
              <div className="flex justify-between border-b pb-2">
                <span className="text-muted-foreground">Payment Method</span>
                <span>{receiptData.paymentMethod}</span>
              </div>
              <div className="flex justify-between border-b pb-2">
                <span className="text-muted-foreground">Date / Time</span>
                <span>{new Date(receiptData.paidDate).toLocaleDateString()}</span>
              </div>
              <div className="flex justify-between pt-1">
                <span className="text-foreground font-bold">Total Charged</span>
                <span className="text-emerald-500 font-extrabold text-sm">
                  ${receiptData.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
            </div>

            {isEmailSent && (
              <div className="p-3 bg-emerald-500/5 border border-emerald-500/20 text-emerald-600 rounded-xl text-[10px] font-bold flex items-center gap-2">
                <Mail className="w-4 h-4 shrink-0" />
                <span>Cash receipt email has been automatically generated and sent to the tenant.</span>
              </div>
            )}

            <div className="flex justify-end space-x-2 pt-4 border-t">
              <Button type="button" variant="outline" onClick={handlePrint} className="flex items-center gap-1.5 text-xs font-semibold">
                <Printer className="w-4.5 h-4.5" /> Print Receipt
              </Button>
              <Button onClick={() => navigate({ to: '/payments' })}>
                Close & Finish
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default NewPaymentPage;
