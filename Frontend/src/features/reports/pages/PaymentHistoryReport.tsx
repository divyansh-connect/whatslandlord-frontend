import React, { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { reportApi } from '../services/reportApi';
import { ReportLayout } from '../components/ReportLayout';
import { ReportFilters } from '../components/ReportFilters';
import { ExportActions } from '../components/ExportActions';
import { ReportTable } from '../components/ReportTable';
import { ReportDetailsModal } from '../components/ReportDetailsModal';
import { useReportFilters } from '../hooks/useReportFilters';
import { useReportExport } from '../hooks/useReportExport';
import { useReportDataFilter } from '../hooks/useReportDataFilter';
import { DollarSign, CheckCircle2, Clock, TrendingUp, Eye } from 'lucide-react';

export const PaymentHistoryReport: React.FC = () => {
  const { filters, setFilterVal, resetFilters } = useReportFilters('paymentDate');
  const { isExporting, handleExport } = useReportExport();
  const [selectedRow, setSelectedRow] = useState<any>(null);

  // Query Payment History data
  const { data, isLoading } = useQuery({
    queryKey: ['report-payment-history', filters],
    queryFn: () => reportApi.getPaymentHistory(filters),
  });

  const reportItems = data?.data || [];
  const filteredReportItems = useReportDataFilter(reportItems, filters);

  const summary = useMemo(() => {
    const serverSummary = data?.summary as any;
    if (serverSummary && serverSummary.totalCollectedAmount !== undefined) {
      return {
        totalCollectedAmount: Number(serverSummary.totalCollectedAmount ?? 0),
        fullPaidAmount: Number(serverSummary.fullPaidAmount ?? serverSummary.totalCollectedAmount ?? 0),
        fullPaidCount: Number(serverSummary.fullPaidCount ?? serverSummary.totalTransactions ?? 0),
        partialPaidAmount: Number(serverSummary.partialPaidAmount ?? 0),
        partialPaidCount: Number(serverSummary.partialPaidCount ?? 0),
        totalTransactions: Number(serverSummary.totalTransactions ?? data?.pagination?.totalRecords ?? filteredReportItems.length),
        averageTransaction: Number(serverSummary.averageTransaction ?? 0),
      };
    }

    const fullPaidItems = filteredReportItems.filter((curr: any) => {
      const st = String(curr.paymentStatus || '').toLowerCase().replace(/[\s_-]/g, '');
      return st === 'paid' || st === 'cleared' || st === 'completed' || !st;
    });

    const partialPaidItems = filteredReportItems.filter((curr: any) => {
      const st = String(curr.paymentStatus || '').toLowerCase().replace(/[\s_-]/g, '');
      return st === 'partiallypaid' || st === 'partial';
    });

    const fullPaidAmount = fullPaidItems.reduce(
      (acc: number, curr: any) => acc + Number(curr.amount || 0),
      0
    );
    const partialPaidAmount = partialPaidItems.reduce(
      (acc: number, curr: any) => acc + Number(curr.amount || 0),
      0
    );
    const totalCollectedAmount = fullPaidAmount + partialPaidAmount;

    return {
      totalCollectedAmount,
      fullPaidAmount,
      fullPaidCount: fullPaidItems.length,
      partialPaidAmount,
      partialPaidCount: partialPaidItems.length,
      totalTransactions: filteredReportItems.length,
      averageTransaction:
        filteredReportItems.length > 0
          ? Math.round(totalCollectedAmount / filteredReportItems.length)
          : 0,
    };
  }, [filteredReportItems, data]);

  const columns = [
    { key: 'tenantName', header: 'Tenant Name' },
    { key: 'propertyName', header: 'Property' },
    { key: 'unitNumber', header: 'Unit' },
    {
      key: 'paymentDate',
      header: 'Payment Date',
      render: (row: any) => (row.paymentDate && row.paymentDate !== 'N/A' ? new Date(`${String(row.paymentDate).split('T')[0]}T00:00:00`).toLocaleDateString() : 'N/A'),
    },
    {
      key: 'amount',
      header: 'Amount Paid',
      render: (row: any) => `$${Number(row.amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}`,
    },
    { key: 'paymentMethod', header: 'Payment Method' },
    { key: 'referenceNumber', header: 'Reference/Check #' },
    {
      key: 'paymentStatus',
      header: 'Status',
      render: (row: any) => (
        <span
          className={`inline-flex items-center whitespace-nowrap px-2.5 py-0.5 rounded-full text-xs font-bold ${
            row.paymentStatus === 'Paid' || row.paymentStatus === 'Cleared'
              ? 'bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
              : 'bg-amber-100 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
          }`}
        >
          {row.paymentStatus}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (row: any) => (
        <button
          className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-900/30 rounded-md transition-colors"
          title="View Details"
          onClick={() => setSelectedRow(row)}
        >
          <Eye className="w-4 h-4" />
        </button>
      ),
    },
  ];

  return (
    <ReportLayout
      title="Payment History Report"
      description="List of all completed rental payments and transaction references."
    >
      <ExportActions
        onExport={async (fileType) => {
          let exportData = filteredReportItems;
          if ((data?.pagination?.totalPages ?? 1) > 1) {
            try {
              const allRes = await reportApi.getPaymentHistory({
                ...filters,
                page: 1,
                limit: Math.max(data?.pagination?.totalRecords || 1000, 1000),
              });
              if (Array.isArray(allRes?.data)) exportData = allRes.data;
            } catch (_) {}
          }
          await handleExport({
            reportType: 'PAYMENT_HISTORY',
            filters,
            data: exportData,
            totalRecords: exportData.length,
            fileType,
          });
        }}
        isExporting={isExporting}
      />

      <ReportFilters
        filters={filters}
        onChange={setFilterVal}
        onReset={resetFilters}
        showStatusFilter={true}
        statusOptions={['Paid', 'Partially Paid', 'Pending', 'Failed', 'Refunded']}
      />

      {/* KPI Cards Header (4 Cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 bg-teal-50 dark:bg-teal-950/20 border border-teal-200 dark:border-teal-900/50 rounded-xl flex items-center justify-between">
          <div>
            <span className="text-[10px] font-extrabold text-teal-700 dark:text-teal-400 uppercase tracking-wide">
              Total Collected Revenue
            </span>
            <h3 className="text-2xl font-black text-teal-950 dark:text-teal-200 mt-0.5">
              ${summary.totalCollectedAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </h3>
          </div>
          <div className="p-2.5 bg-teal-100 dark:bg-teal-900/40 rounded-lg text-teal-700 dark:text-teal-300">
            <DollarSign className="w-5 h-5" />
          </div>
        </div>

        <div className="p-4 bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/50 rounded-xl flex items-center justify-between">
          <div>
            <span className="text-[10px] font-extrabold text-emerald-700 dark:text-emerald-400 uppercase tracking-wide">
              Full Paid Collected ({summary.fullPaidCount})
            </span>
            <h3 className="text-2xl font-black text-emerald-950 dark:text-emerald-200 mt-0.5">
              ${summary.fullPaidAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </h3>
          </div>
          <div className="p-2.5 bg-emerald-100 dark:bg-emerald-900/40 rounded-lg text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>

        <div className="p-4 bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/50 rounded-xl flex items-center justify-between">
          <div>
            <span className="text-[10px] font-extrabold text-amber-700 dark:text-amber-400 uppercase tracking-wide">
              Partial Payments Collected ({summary.partialPaidCount})
            </span>
            <h3 className="text-2xl font-black text-amber-950 dark:text-amber-200 mt-0.5">
              ${summary.partialPaidAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </h3>
          </div>
          <div className="p-2.5 bg-amber-100 dark:bg-amber-900/40 rounded-lg text-amber-700 dark:text-amber-300">
            <Clock className="w-5 h-5" />
          </div>
        </div>

        <div className="p-4 bg-indigo-50 dark:bg-indigo-950/20 border border-indigo-200 dark:border-indigo-900/50 rounded-xl flex items-center justify-between">
          <div>
            <span className="text-[10px] font-extrabold text-indigo-700 dark:text-indigo-400 uppercase tracking-wide">
              Total Transactions
            </span>
            <h3 className="text-xl font-black text-indigo-950 dark:text-indigo-200 mt-0.5">
              {summary.totalTransactions} Transactions
            </h3>
          </div>
          <div className="p-2.5 bg-indigo-100 dark:bg-indigo-900/40 rounded-lg text-indigo-700 dark:text-indigo-300">
            <TrendingUp className="w-5 h-5" />
          </div>
        </div>
      </div>

      <ReportTable
        columns={columns}
        data={filteredReportItems}
        isLoading={isLoading}
        pagination={data?.pagination}
        onPageChange={(page) => setFilterVal('page', page)}
        onSort={(key) => {
          const order = filters.sortBy === key && filters.sortOrder === 'asc' ? 'desc' : 'asc';
          setFilterVal('sortBy', key);
          setFilterVal('sortOrder', order);
        }}
        sortBy={filters.sortBy}
        sortOrder={filters.sortOrder}
      />

      {selectedRow && (
        <ReportDetailsModal
          title="Payment Details"
          data={selectedRow}
          columns={columns}
          onClose={() => setSelectedRow(null)}
        />
      )}
    </ReportLayout>
  );
};
export default PaymentHistoryReport;
