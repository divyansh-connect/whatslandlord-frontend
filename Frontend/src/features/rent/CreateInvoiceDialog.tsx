import React, { useEffect, useState } from 'react';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as zod from 'zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import api from '../../api';
import { FormDialog } from '../../components/FormDialog';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Button } from '../../components/ui/Button';
import { CurrencyInput, AmountSummary } from '../../components/Phase4Components';
import { Loader2, Plus, Trash2 } from 'lucide-react';

const invoiceSchema = zod.object({
  tenantId: zod.string().min(1, 'Tenant is required'),
  dueDate: zod.string().min(1, 'Due Date is required'),
  notes: zod.string().optional(),
  lineItems: zod
    .array(
      zod.object({
        description: zod.string().min(1, 'Description is required'),
        amount: zod.number().min(1, 'Amount must be positive'),
      })
    )
    .min(1, 'Must add at least 1 line item'),
});

type InvoiceFormInputs = zod.infer<typeof invoiceSchema>;

export function isInvoiceEligibleTenant(
  tenant: any,
  activeUnits: any[],
  allowTenantId?: string
): boolean {
  if (!tenant) return false;
  if (allowTenantId && tenant.id === allowTenantId) return true;
  if (String(tenant.status || '') !== 'Active') return false;
  if (!tenant.unitId) return false;
  if (Array.isArray(activeUnits) && activeUnits.length > 0 && !activeUnits.some((u: any) => u.id === tenant.unitId)) {
    return false;
  }
  if (tenant.canCreateInvoice !== undefined) {
    return Boolean(tenant.canCreateInvoice);
  }
  if (tenant.hasActiveLease !== undefined) {
    return Boolean(tenant.hasActiveLease);
  }
  return true;
}

interface CreateInvoiceDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialTenantId?: string;
  onCreated?: (invoice: any) => void;
}

export const CreateInvoiceDialog: React.FC<CreateInvoiceDialogProps> = ({
  open,
  onOpenChange,
  initialTenantId,
  onCreated,
}) => {
  const queryClient = useQueryClient();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { data: tenants = [] } = useQuery({ queryKey: ['tenants'], queryFn: () => api.tenant.getAll() });
  const { data: units = [] } = useQuery({ queryKey: ['units'], queryFn: () => api.unit.getAll() });

  const {
    register,
    control,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors },
  } = useForm<InvoiceFormInputs>({
    resolver: zodResolver(invoiceSchema),
    defaultValues: {
      tenantId: initialTenantId || '',
      dueDate: new Date().toISOString().split('T')[0],
      notes: '',
      lineItems: [{ description: 'Rent Charge', amount: 0 }],
    },
  });

  const { fields, append, remove } = useFieldArray({
    control,
    name: 'lineItems',
  });

  useEffect(() => {
    if (open) {
      setErrorMsg(null);
      reset({
        tenantId: initialTenantId || '',
        dueDate: new Date().toISOString().split('T')[0],
        notes: '',
        lineItems: [{ description: 'Rent Charge', amount: 0 }],
      });
    }
  }, [open, initialTenantId, reset]);

  const selectedTenantId = watch('tenantId');
  const selectedTenant = tenants.find((t: any) => t.id === selectedTenantId);
  const selectedUnit = selectedTenant ? units.find((u: any) => u.id === selectedTenant.unitId) : null;
  const lineItemsWatch = watch('lineItems') || [];

  useEffect(() => {
    if (selectedUnit && Number(selectedUnit.rentAmount) > 0) {
      const currentItems = watch('lineItems') || [];
      const rentIndex = currentItems.findIndex((item) =>
        item.description.toLowerCase().includes('rent')
      );
      const targetIndex = rentIndex !== -1 ? rentIndex : 0;
      setValue(`lineItems.${targetIndex}.amount`, Number(selectedUnit.rentAmount));
    }
  }, [selectedUnit, setValue]);

  const subtotal = lineItemsWatch.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  const total = subtotal;

  const createMutation = useMutation({
    mutationFn: (values: InvoiceFormInputs) => {
      return api.invoices.create({
        tenantId: values.tenantId,
        tenantName: selectedTenant ? `${selectedTenant.firstName} ${selectedTenant.lastName}` : 'Tenant',
        propertyId: selectedUnit ? selectedUnit.propertyId : (selectedTenant?.propertyId || 'prop-1'),
        propertyName: selectedUnit ? selectedUnit.propertyName : (selectedTenant?.propertyName || 'Property'),
        unitNumber: selectedUnit ? selectedUnit.unitNumber : (selectedTenant?.unitNumber || '101'),
        dueDate: values.dueDate,
        amount: total,
        status: 'Sent',
        lineItems: values.lineItems,
        notes: values.notes,
      });
    },
    onSuccess: async (created: any) => {
      await queryClient.invalidateQueries({ queryKey: ['invoices-list'] });
      onOpenChange(false);
      if (onCreated) onCreated(created);
    },
    onError: (err: any) => {
      setErrorMsg(err?.message || 'Failed to create invoice.');
    },
  });

  const onSubmit = (values: InvoiceFormInputs) => {
    setErrorMsg(null);
    createMutation.mutate(values);
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Create Invoice"
      description="Compile new resident billing statement, itemize utilities, storage, and miscellaneous fees."
      className="sm:max-w-3xl"
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6 text-foreground">
        {errorMsg && (
          <div className="bg-rose-500/10 border border-rose-500/20 text-rose-500 p-3 rounded-xl text-xs font-semibold">
            {errorMsg}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="text-xs font-bold text-muted-foreground uppercase">Tenant</label>
            <Select {...register('tenantId')}>
              <option value="">Select Resident...</option>
              {tenants
                .filter((t: any) => isInvoiceEligibleTenant(t, units, initialTenantId))
                .map((t: any) => (
                  <option key={t.id} value={t.id}>
                    {t.firstName} {t.lastName} ({t.propertyName ? `${t.propertyName} - Unit ${t.unitNumber}` : 'No Unit'})
                  </option>
                ))}
            </Select>
            {errors.tenantId && <p className="text-rose-500 text-xs">{errors.tenantId.message}</p>}
          </div>

          <div className="space-y-1">
            <label className="text-xs font-bold text-muted-foreground uppercase">Due Date</label>
            <Input type="date" {...register('dueDate')} />
            {errors.dueDate && <p className="text-rose-500 text-xs">{errors.dueDate.message}</p>}
          </div>
        </div>

        <div className="space-y-4 pt-4 border-t">
          <div className="flex justify-between items-center">
            <h4 className="font-bold text-sm text-foreground uppercase">Itemized Line Items</h4>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => append({ description: '', amount: 100 })}
              className="text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5 mr-1" /> Add Line Item
            </Button>
          </div>
          {errors.lineItems && <p className="text-rose-500 text-xs">{errors.lineItems.message as string}</p>}

          <div className="space-y-3">
            {fields.map((field, idx) => (
              <div
                key={field.id}
                className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end bg-secondary/15 p-3.5 rounded-xl border border-border/40"
              >
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-muted-foreground uppercase">Item Description</label>
                  <Input placeholder="Rent / Utility Charge" {...register(`lineItems.${idx}.description`)} />
                </div>

                <div className="space-y-1">
                  <CurrencyInput
                    label="Charge Amount ($)"
                    min={0.01}
                    step="0.01"
                    {...register(`lineItems.${idx}.amount`, { valueAsNumber: true })}
                  />
                  {errors.lineItems?.[idx]?.amount && (
                    <p className="text-rose-500 text-xs">{errors.lineItems[idx]?.amount?.message}</p>
                  )}
                </div>

                <div className="flex justify-end">
                  <Button
                    type="button"
                    variant="ghost"
                    className="text-rose-500 hover:bg-rose-500/10 h-10 w-10 flex items-center justify-center rounded-lg"
                    onClick={() => fields.length > 1 && remove(idx)}
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="pt-4 border-t">
          <AmountSummary subtotal={subtotal} total={total} />
        </div>

        <div className="space-y-1 pt-4 border-t">
          <label className="text-xs font-bold text-muted-foreground uppercase">Invoice Notes</label>
          <textarea
            rows={3}
            className="w-full rounded-lg border border-input bg-background p-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-50 text-foreground"
            placeholder="Add notes shown on PDF..."
            {...register('notes')}
          />
        </div>

        <div className="flex justify-end items-center gap-3 pt-4 border-t">
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" disabled={createMutation.isPending}>
            {createMutation.isPending && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
            Save & Send Invoice
          </Button>
        </div>
      </form>
    </FormDialog>
  );
};

export default CreateInvoiceDialog;

