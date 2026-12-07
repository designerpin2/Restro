import { useMemo, useState } from 'react';
import {
  Download,
  BarChart3,
  Receipt,
  Users,
  TrendingUp,
  TrendingDown,
  Search,
} from 'lucide-react';
import { buildSalesReport } from '../utils/salesReport';
import { formatMoney } from '../utils/format';
import type { DailyExpense, Order, ReportPeriod } from '../types/order';

interface SalesReportPanelProps {
  title: string;
  subtitle: string;
  orders: Order[];
  expenses: DailyExpense[];
  currencySymbol?: string;
  showRestaurantColumn?: boolean;
  exportFilePrefix: string;
}

const PERIOD_OPTIONS: { id: ReportPeriod; label: string }[] = [
  { id: 'day', label: 'Day' },
  { id: 'week', label: 'Week' },
  { id: 'month', label: 'Month' },
  { id: 'quarter', label: 'Quarter' },
  { id: 'year', label: 'Year' },
  { id: 'all', label: 'All Time' },
];

type DetailTab = 'breakdown' | 'orders' | 'customers';

export function SalesReportPanel({
  title,
  subtitle,
  orders,
  expenses,
  currencySymbol = '₹',
  showRestaurantColumn = false,
  exportFilePrefix,
}: SalesReportPanelProps) {
  const [period, setPeriod] = useState<ReportPeriod>('month');
  const [detailTab, setDetailTab] = useState<DetailTab>('breakdown');
  const [searchQuery, setSearchQuery] = useState('');

  const report = useMemo(
    () => buildSalesReport(orders, expenses, period),
    [orders, expenses, period]
  );

  const maxBucketRevenue = useMemo(
    () => Math.max(1, ...report.buckets.map((b) => b.revenue)),
    [report.buckets]
  );

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return report.filteredOrders;
    return report.filteredOrders.filter(
      (o) =>
        o.customerName.toLowerCase().includes(q) ||
        o.customerPhone.toLowerCase().includes(q) ||
        o.restaurantName.toLowerCase().includes(q) ||
        String(o.tokenNumber).includes(q)
    );
  }, [report.filteredOrders, searchQuery]);

  const filteredCustomers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return report.customers;
    return report.customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.favoriteDish.toLowerCase().includes(q)
    );
  }, [report.customers, searchQuery]);

  const handleExportCsv = () => {
    const header = [
      'Token',
      'Date & Time',
      ...(showRestaurantColumn ? ['Restaurant'] : []),
      'Customer Name',
      'Customer Phone',
      'Fulfillment',
      'Payment',
      'Status',
      'Items',
      'Sales (INR)',
      'Est. Food Cost (INR)',
      'Gross Profit (INR)',
    ];
    const rows = report.filteredOrders.map((o) => {
      const cost = o.estimatedCost || Math.round(o.total * 0.4);
      return [
        `#${o.tokenNumber}`,
        `"${new Date(o.createdAt).toLocaleString('en-IN')}"`,
        ...(showRestaurantColumn ? [`"${o.restaurantName.replace(/"/g, '""')}"`] : []),
        `"${o.customerName.replace(/"/g, '""')}"`,
        `"${o.customerPhone}"`,
        o.fulfillmentType === 'dine_in' ? `Table ${o.tableNumber ?? ''}` : o.fulfillmentType,
        o.paymentMethod.toUpperCase(),
        o.status,
        `"${o.items.map((i) => `${i.quantity}x ${i.name}`).join('; ').replace(/"/g, '""')}"`,
        o.total,
        cost,
        o.total - cost,
      ].join(',');
    });

    const summary = [
      '',
      `Report Period,${report.periodLabel}`,
      `Total Orders,${report.totalOrders}`,
      `Total Sales (INR),${report.totalRevenue}`,
      `Food Cost COGS (INR),${report.totalFoodCost}`,
      `Logged Expenses (INR),${report.totalExpenses}`,
      `Net Profit (INR),${report.netProfit}`,
    ];

    const csv = [header.join(','), ...rows, ...summary].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${exportFilePrefix}-${period}-sales-report.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const isProfit = report.netProfit >= 0;

  return (
    <div className="space-y-6">
      {/* Header + Period Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white rounded-2xl border border-[#E5E5E0] p-4 sm:p-5">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#141413]">{title}</h2>
          <p className="text-xs text-[#575752] mt-0.5">
            {subtitle} · <span className="font-medium text-[#141413]">{report.periodLabel}</span>
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5 w-full lg:w-auto">
          <div
            role="tablist"
            aria-label="Sales report timeframe"
            className="flex items-center gap-1 p-1 rounded-xl bg-[#F2F2EE] overflow-x-auto no-scrollbar w-full sm:w-auto"
          >
            {PERIOD_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={period === opt.id}
                onClick={() => setPeriod(opt.id)}
                className={`min-h-[40px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  period === opt.id
                    ? 'bg-white text-[#141413] shadow-xs'
                    : 'text-[#575752] hover:text-[#141413]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            className="min-h-[40px] px-3.5 rounded-xl border border-[#E5E5E0] bg-white hover:bg-[#F7F7F5] text-xs font-semibold text-[#141413] inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer w-full sm:w-auto"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white rounded-2xl border border-[#E5E5E0] p-3.5 sm:p-5">
          <p className="text-[11px] sm:text-xs text-[#6B6B65]">Total Orders</p>
          <p className="mt-1.5 font-mono tabular-nums text-lg sm:text-3xl font-semibold text-[#141413]">
            {report.totalOrders}
          </p>
          <p className="mt-1 text-[11px] sm:text-xs text-[#575752] font-mono tabular-nums">
            {report.customers.length} unique customers
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-[#E5E5E0] p-3.5 sm:p-5">
          <p className="text-[11px] sm:text-xs text-[#6B6B65]">Total Sales</p>
          <p className="mt-1.5 font-mono tabular-nums text-lg sm:text-3xl font-semibold text-[#141413] truncate">
            {formatMoney(report.totalRevenue, currencySymbol)}
          </p>
          <p className="mt-1 text-[11px] sm:text-xs text-[#575752] font-mono tabular-nums truncate">
            Avg {formatMoney(report.avgOrderValue, currencySymbol)}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-[#E5E5E0] p-3.5 sm:p-5">
          <p className="text-[11px] sm:text-xs text-[#6B6B65]">Food Cost + Ops</p>
          <p className="mt-1.5 font-mono tabular-nums text-lg sm:text-3xl font-semibold text-[#B45309] truncate">
            {formatMoney(report.totalFoodCost + report.totalExpenses, currencySymbol)}
          </p>
          <p className="mt-1 text-[11px] sm:text-xs text-[#575752] font-mono tabular-nums truncate">
            COGS {formatMoney(report.totalFoodCost, currencySymbol)} · Ops{' '}
            {formatMoney(report.totalExpenses, currencySymbol)}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-[#E5E5E0] p-3.5 sm:p-5">
          <p className="text-[11px] sm:text-xs text-[#6B6B65]">{isProfit ? 'Net Profit' : 'Net Loss'}</p>
          <p
            className={`mt-1.5 font-mono tabular-nums text-lg sm:text-3xl font-semibold flex items-center gap-1 sm:gap-1.5 truncate ${
              isProfit ? 'text-[#166534]' : 'text-[#B91C1C]'
            }`}
          >
            {isProfit ? (
              <TrendingUp className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
            ) : (
              <TrendingDown className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
            )}
            <span className="truncate">{formatMoney(report.netProfit, currencySymbol)}</span>
          </p>
          <p className="mt-1 text-[11px] sm:text-xs text-[#575752] font-mono tabular-nums">
            {report.marginPct}% net margin
          </p>
        </div>
      </div>

      {/* Sub-View Switcher: Period Chart / All Orders / Customer History */}
      <div className="bg-white rounded-2xl border border-[#E5E5E0] p-4 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#F2F2EE] w-full sm:w-fit max-w-full overflow-x-auto no-scrollbar">
            {(
              [
                { id: 'breakdown', label: 'Period Breakdown', icon: BarChart3 },
                { id: 'orders', label: `All Orders (${report.totalOrders})`, icon: Receipt },
                {
                  id: 'customers',
                  label: `Customer History (${report.customers.length})`,
                  icon: Users,
                },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setDetailTab(t.id)}
                  className={`min-h-[40px] px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                    detailTab === t.id
                      ? 'bg-white text-[#141413] shadow-xs'
                      : 'text-[#575752] hover:text-[#141413]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>

          {detailTab !== 'breakdown' && (
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-[#6B6B65] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  detailTab === 'customers' ? 'Search customer or phone...' : 'Filter orders...'
                }
                className="w-full min-h-[42px] pl-9 pr-3 rounded-lg border border-[#E5E5E0] bg-[#FAF9F7] text-xs"
              />
            </div>
          )}
        </div>

        {/* Tab 1: Period Breakdown Bars + Table */}
        {detailTab === 'breakdown' && (
          <div className="space-y-6">
            <div className="space-y-3">
              {report.buckets.map((bucket) => {
                const widthPct =
                  bucket.revenue > 0
                    ? Math.max(4, Math.round((bucket.revenue / maxBucketRevenue) * 100))
                    : 0;
                return (
                  <div key={bucket.label} className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-3 text-xs">
                      <span className="font-medium text-[#141413]">{bucket.label}</span>
                      <span className="font-mono tabular-nums text-[#575752]">
                        {bucket.ordersCount} order{bucket.ordersCount === 1 ? '' : 's'} ·{' '}
                        <strong className="text-[#141413]">
                          {formatMoney(bucket.revenue, currencySymbol)}
                        </strong>
                      </span>
                    </div>
                    <div className="h-3 rounded-full bg-[#F2F2EE] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#166534] transition-all duration-300"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="overflow-x-auto pt-2 border-t border-[#ECECE7]">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E5E5E0] text-[#6B6B65]">
                  <tr>
                    <th className="py-2.5 pr-3 font-medium">Interval</th>
                    <th className="py-2.5 px-3 font-medium text-right">Orders</th>
                    <th className="py-2.5 px-3 font-medium text-right">Sales</th>
                    <th className="py-2.5 px-3 font-medium text-right">Est. Food Cost</th>
                    <th className="py-2.5 pl-3 font-medium text-right">Gross Profit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECECE7]">
                  {report.buckets.map((b) => (
                    <tr key={b.label} className="hover:bg-[#FAF9F7]">
                      <td className="py-2.5 pr-3 font-medium text-[#141413]">{b.label}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#575752]">
                        {b.ordersCount}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-[#141413]">
                        {formatMoney(b.revenue, currencySymbol)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#575752]">
                        {formatMoney(b.cost, currencySymbol)}
                      </td>
                      <td className="py-2.5 pl-3 text-right font-mono tabular-nums font-semibold text-[#166534]">
                        {formatMoney(b.profit, currencySymbol)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Tab 2: All Orders Table / Mobile Cards for Selected Period */}
        {detailTab === 'orders' && (
          <>
            {/* Mobile Card List */}
            <div className="md:hidden divide-y divide-[#ECECE7]">
              {filteredOrders.length === 0 ? (
                <p className="py-8 text-center text-xs text-[#6B6B65]">
                  No orders found for this period.
                </p>
              ) : (
                filteredOrders.map((ord) => {
                  const cost = ord.estimatedCost || Math.round(ord.total * 0.4);
                  return (
                    <div key={ord.id} className="py-3.5 space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono tabular-nums text-sm font-semibold text-[#141413]">
                              #{ord.tokenNumber}
                            </span>
                            <span className="capitalize text-[11px] font-semibold px-2 py-0.5 rounded-md bg-[#F2F2EE] text-[#575752]">
                              {ord.status}
                            </span>
                            {showRestaurantColumn && (
                              <span className="text-[11px] font-medium text-[#166534] truncate">
                                {ord.restaurantName}
                              </span>
                            )}
                          </div>
                          <p className="font-mono tabular-nums text-[11px] text-[#6B6B65] mt-0.5">
                            {new Date(ord.createdAt).toLocaleDateString('en-IN', {
                              day: '2-digit',
                              month: 'short',
                            })}{' '}
                            ·{' '}
                            {new Date(ord.createdAt).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </p>
                        </div>
                        <div className="text-right font-mono tabular-nums shrink-0">
                          <p className="text-sm font-semibold text-[#141413]">
                            {formatMoney(ord.total, currencySymbol)}
                          </p>
                          <p className="text-[11px] text-[#166534]">
                            +{formatMoney(ord.total - cost, currencySymbol)}
                          </p>
                        </div>
                      </div>
                      <p className="text-xs text-[#141413]">
                        <span className="font-medium">{ord.customerName}</span>
                        {ord.customerPhone ? (
                          <span className="font-mono text-[11px] text-[#6B6B65]">
                            {' '}· {ord.customerPhone}
                          </span>
                        ) : null}
                      </p>
                      <p className="text-xs text-[#575752] leading-relaxed">
                        {ord.items.map((i) => `${i.quantity}x ${i.name}`).join(', ')}
                      </p>
                    </div>
                  );
                })
              )}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E5E5E0] text-[#6B6B65]">
                  <tr>
                    <th className="py-2.5 pr-3 font-medium">Token &amp; Date</th>
                    {showRestaurantColumn && <th className="py-2.5 px-3 font-medium">Outlet</th>}
                    <th className="py-2.5 px-3 font-medium">Customer</th>
                    <th className="py-2.5 px-3 font-medium">Items</th>
                    <th className="py-2.5 px-3 font-medium">Status</th>
                    <th className="py-2.5 pl-3 font-medium text-right">Sales / Profit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECECE7]">
                  {filteredOrders.length === 0 ? (
                    <tr>
                      <td
                        colSpan={showRestaurantColumn ? 6 : 5}
                        className="py-8 text-center text-[#6B6B65]"
                      >
                        No orders found for this period.
                      </td>
                    </tr>
                  ) : (
                    filteredOrders.map((ord) => {
                      const cost = ord.estimatedCost || Math.round(ord.total * 0.4);
                      return (
                        <tr key={ord.id} className="hover:bg-[#FAF9F7]">
                          <td className="py-3 pr-3 whitespace-nowrap">
                            <p className="font-mono tabular-nums font-semibold text-[#141413]">
                              #{ord.tokenNumber}
                            </p>
                            <p className="font-mono tabular-nums text-[11px] text-[#6B6B65]">
                              {new Date(ord.createdAt).toLocaleDateString('en-IN', {
                                day: '2-digit',
                                month: 'short',
                              })}{' '}
                              ·{' '}
                              {new Date(ord.createdAt).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </p>
                          </td>
                          {showRestaurantColumn && (
                            <td className="py-3 px-3 font-medium text-[#141413] whitespace-nowrap">
                              {ord.restaurantName}
                            </td>
                          )}
                          <td className="py-3 px-3">
                            <p className="font-medium text-[#141413]">{ord.customerName}</p>
                            <p className="font-mono tabular-nums text-[11px] text-[#6B6B65]">
                              {ord.customerPhone}
                            </p>
                          </td>
                          <td className="py-3 px-3 max-w-xs text-[#141413]">
                            {ord.items.map((i) => `${i.quantity}x ${i.name}`).join(', ')}
                          </td>
                          <td className="py-3 px-3 capitalize font-medium text-[#575752]">
                            {ord.status}
                          </td>
                          <td className="py-3 pl-3 text-right whitespace-nowrap font-mono tabular-nums">
                            <p className="font-semibold text-[#141413]">
                              {formatMoney(ord.total, currencySymbol)}
                            </p>
                            <p className="text-[11px] text-[#166534]">
                              +{formatMoney(ord.total - cost, currencySymbol)}
                            </p>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}

        {/* Tab 3: Customer History Directory */}
        {detailTab === 'customers' && (
          <>
            {/* Mobile Card List */}
            <div className="md:hidden divide-y divide-[#ECECE7]">
              {filteredCustomers.length === 0 ? (
                <p className="py-8 text-center text-xs text-[#6B6B65]">
                  No customer order history found for this period.
                </p>
              ) : (
                filteredCustomers.map((cust) => (
                  <div key={`${cust.phone}-${cust.name}`} className="py-3.5 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#141413] truncate">{cust.name}</p>
                        <p className="font-mono tabular-nums text-[11px] text-[#6B6B65]">
                          {cust.phone}
                        </p>
                      </div>
                      <div className="text-right font-mono tabular-nums shrink-0">
                        <p className="text-sm font-semibold text-[#166534]">
                          {formatMoney(cust.totalSpent, currencySymbol)}
                        </p>
                        <p className="text-[11px] text-[#6B6B65]">
                          {cust.orderCount} {cust.orderCount === 1 ? 'order' : 'orders'}
                        </p>
                      </div>
                    </div>
                    <p className="text-xs text-[#575752]">
                      Fav: <span className="font-medium text-[#141413]">{cust.favoriteDish}</span>
                    </p>
                    <div className="flex items-center justify-between gap-2 text-[11px] text-[#6B6B65]">
                      <span className="truncate">
                        {showRestaurantColumn ? cust.restaurants.join(', ') : 'Last visit'}
                      </span>
                      <span className="font-mono tabular-nums shrink-0">
                        {new Date(cust.lastOrderAt).toLocaleDateString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E5E5E0] text-[#6B6B65]">
                  <tr>
                    <th className="py-2.5 pr-3 font-medium">Customer</th>
                    <th className="py-2.5 px-3 font-medium">Favorite Dish</th>
                    {showRestaurantColumn && <th className="py-2.5 px-3 font-medium">Outlets</th>}
                    <th className="py-2.5 px-3 font-medium text-right">Orders</th>
                    <th className="py-2.5 px-3 font-medium text-right">Last Visit</th>
                    <th className="py-2.5 pl-3 font-medium text-right">Total Spend</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECECE7]">
                  {filteredCustomers.length === 0 ? (
                    <tr>
                      <td
                        colSpan={showRestaurantColumn ? 6 : 5}
                        className="py-8 text-center text-[#6B6B65]"
                      >
                        No customer order history found for this period.
                      </td>
                    </tr>
                  ) : (
                    filteredCustomers.map((cust) => (
                      <tr key={`${cust.phone}-${cust.name}`} className="hover:bg-[#FAF9F7]">
                        <td className="py-3 pr-3">
                          <p className="font-semibold text-[#141413]">{cust.name}</p>
                          <p className="font-mono tabular-nums text-[11px] text-[#6B6B65]">
                            {cust.phone}
                          </p>
                        </td>
                        <td className="py-3 px-3 text-[#141413]">{cust.favoriteDish}</td>
                        {showRestaurantColumn && (
                          <td className="py-3 px-3 text-[#575752]">{cust.restaurants.join(', ')}</td>
                        )}
                        <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-[#141413]">
                          {cust.orderCount}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-[#6B6B65] whitespace-nowrap">
                          {new Date(cust.lastOrderAt).toLocaleDateString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </td>
                        <td className="py-3 pl-3 text-right font-mono tabular-nums font-semibold text-[#166534] whitespace-nowrap">
                          {formatMoney(cust.totalSpent, currencySymbol)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
