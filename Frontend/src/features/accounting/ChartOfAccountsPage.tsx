import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import api from '../../api';
import { PageHeader } from '../../components/PageHeader';
import { DataTable } from '../../components/DataTable';
import { FilterBar } from '../../components/FilterBar';
import { StatusBadge } from '../../components/StatusBadge';
import { ColumnDef } from '@tanstack/react-table';

interface CoALedgerRow {
  id: string;
  date: string;
  partyName: string;
  propertyName: string;
  category: string;
  entryType: 'Income' | 'Expenses';
  amount: number;
  status: string;
}

export const ChartOfAccountsPage: React.FC = () => {
  const { t } = useTranslation();
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('');

  // Read-only queries strictly from Income & Expenses endpoints
  const { data: income = [], isLoading: isIncLoading } = useQuery({
    queryKey: ['income-list'],
    queryFn: () => api.income.getAll(),
  });
  const { data: expenses = [], isLoading: isExpLoading } = useQuery({
    queryKey: ['expenses-list'],
    queryFn: () => api.expenses.getAll(),
  });

  const isLoading = isIncLoading || isExpLoading;

  // Build line-by-line read-only ledger combining all Income and Expense entries
  const ledgerRows: CoALedgerRow[] = React.useMemo(() => {
    const incRows: CoALedgerRow[] = (income || []).map((inc: any) => ({
      id: `inc-${inc.id}`,
      date: inc.date || 'N/A',
      partyName: inc.tenantName || inc.residentName || 'Resident',
      propertyName: inc.propertyName || 'Property',
      category: inc.category || 'Rent',
      entryType: 'Income',
      amount: Number(inc.amount) || 0,
      status: inc.status || 'Cleared',
    }));

    const expRows: CoALedgerRow[] = (expenses || []).map((exp: any) => ({
      id: `exp-${exp.id}`,
      date: exp.date || 'N/A',
      partyName: exp.vendorName || exp.payeeName || 'Vendor',
      propertyName: exp.propertyName || 'Property',
      category: exp.category || 'Maintenance',
      entryType: 'Expenses',
      amount: Number(exp.amount) || 0,
      status: exp.status || 'Cleared',
    }));

    return [...incRows, ...expRows].sort((a, b) => String(b.date).localeCompare(String(a.date)));
  }, [income, expenses]);

  const filteredRows = ledgerRows.filter((row) => {
    const q = (searchQuery || '').toLowerCase().trim();
    const searchMatch =
      !q ||
      row.partyName.toLowerCase().includes(q) ||
      row.propertyName.toLowerCase().includes(q) ||
      row.category.toLowerCase().includes(q) ||
      row.entryType.toLowerCase().includes(q) ||
      row.date.toLowerCase().includes(q);

    const typeMatch =
      !typeFilter ||
      row.entryType.toLowerCase() === typeFilter.toLowerCase();

    return searchMatch && typeMatch;
  });

  const columns: ColumnDef<CoALedgerRow>[] = [
    { accessorKey: 'date', header: t('pmIncome.clearingDate') || 'Date', id: 'date' },
    {
      accessorKey: 'partyName',
      header: 'Payee / Source',
      id: 'partyName',
      cell: ({ row }) => <span className="font-bold">{row.original.partyName}</span>,
    },
    { accessorKey: 'propertyName', header: t('pmIncome.propertyLocation') || 'Property', id: 'propertyName' },
    {
      accessorKey: 'category',
      header: t('pmIncome.category') || 'Category',
      id: 'category',
      cell: ({ row }) => (
        <span className="font-bold text-[10px] bg-secondary px-2 py-0.5 rounded-lg border uppercase">
          {row.original.category}
        </span>
      ),
    },
    {
      accessorKey: 'entryType',
      header: t('pmCoa.type') || 'Type',
      id: 'entryType',
      cell: ({ row }) => (
        <span
          className={`font-bold text-[11px] px-2 py-0.5 rounded-full ${
            row.original.entryType === 'Income'
              ? 'bg-emerald-500/10 text-emerald-600'
              : 'bg-rose-500/10 text-rose-600'
          }`}
        >
          {row.original.entryType}
        </span>
      ),
    },
    {
      accessorKey: 'amount',
      header: t('pmIncome.amount') || 'Amount',
      id: 'amount',
      cell: ({ row }) => (
        <span
          className={`font-extrabold ${
            row.original.entryType === 'Income' ? 'text-emerald-500' : 'text-rose-500'
          }`}
        >
          {row.original.entryType === 'Income' ? '+' : '-'}${row.original.amount.toLocaleString()}
        </span>
      ),
    },
    {
      accessorKey: 'status',
      header: t('pmIncome.status') || 'Status',
      id: 'status',
      cell: ({ row }) => <StatusBadge status={row.original.status} />,
    },
  ];

  return (
    <div>
      <PageHeader
        title={t('pmCoa.title')}
        description={t('pmCoa.desc')}
        breadcrumbs={[
          { label: t('header.home'), href: '/' },
          { label: t('nav.accounting'), href: '/accounting' },
          { label: t('pmCoa.title') },
        ]}
      />

      <FilterBar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder={t('pmCoa.searchPlaceholder')}
        filters={[
          {
            key: 'type',
            value: typeFilter,
            placeholder: t('pmCoa.type'),
            options: [
              { label: 'Income', value: 'Income' },
              { label: 'Expenses', value: 'Expenses' },
            ],
          },
        ]}
        onFilterChange={(key, val) => {
          if (key === 'type') setTypeFilter(val);
        }}
        onReset={() => {
          setSearchQuery('');
          setTypeFilter('');
        }}
      />

      <DataTable columns={columns} data={filteredRows.slice(0, 100)} loading={isLoading} />
    </div>
  );
};

export default ChartOfAccountsPage;
