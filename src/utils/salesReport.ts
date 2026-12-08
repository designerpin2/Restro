import type { DailyExpense, Order, ReportPeriod } from '../types/order';

export interface PeriodBucket {
  label: string;
  ordersCount: number;
  revenue: number;
  cost: number;
  profit: number;
}

export interface CustomerSummary {
  phone: string;
  name: string;
  orderCount: number;
  totalSpent: number;
  lastOrderAt: string;
  favoriteDish: string;
  restaurants: string[];
}

export interface SalesReportResult {
  period: ReportPeriod;
  periodLabel: string;
  filteredOrders: Order[];
  totalOrders: number;
  totalRevenue: number;
  totalFoodCost: number;
  totalExpenses: number;
  netProfit: number;
  marginPct: number;
  avgOrderValue: number;
  buckets: PeriodBucket[];
  customers: CustomerSummary[];
}

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function getCutoffDate(period: ReportPeriod, now: Date): Date | null {
  const todayStart = startOfDay(now);
  switch (period) {
    case 'day':
      return todayStart;
    case 'week': {
      const d = new Date(todayStart);
      d.setDate(d.getDate() - 6);
      return d;
    }
    case 'month':
      return new Date(now.getFullYear(), now.getMonth(), 1);
    case 'quarter': {
      const qMonth = Math.floor(now.getMonth() / 3) * 3;
      return new Date(now.getFullYear(), qMonth, 1);
    }
    case 'year':
      return new Date(now.getFullYear(), 0, 1);
    case 'all':
      return null;
  }
}

export function getPeriodLabel(period: ReportPeriod): string {
  switch (period) {
    case 'day':
      return 'Today (Day-wise)';
    case 'week':
      return 'Last 7 Days (Week-wise)';
    case 'month':
      return 'This Month (Month-wise)';
    case 'quarter':
      return 'This Quarter (Quarter-wise)';
    case 'year':
      return 'This Year (Year-wise)';
    case 'all':
      return 'All Time';
  }
}

function buildBuckets(period: ReportPeriod, orders: Order[], now: Date): PeriodBucket[] {
  const map = new Map<string, PeriodBucket>();
  const ensure = (key: string) => {
    if (!map.has(key)) {
      map.set(key, { label: key, ordersCount: 0, revenue: 0, cost: 0, profit: 0 });
    }
    return map.get(key)!;
  };

  if (period === 'day') {
    ['Morning (6–12)', 'Afternoon (12–17)', 'Evening (17–21)', 'Late (21–24)'].forEach(ensure);
    orders.forEach((o) => {
      const h = new Date(o.createdAt).getHours();
      const slot =
        h < 12
          ? 'Morning (6–12)'
          : h < 17
            ? 'Afternoon (12–17)'
            : h < 21
              ? 'Evening (17–21)'
              : 'Late (21–24)';
      const b = ensure(slot);
      const c = o.estimatedCost || Math.round(o.total * 0.4);
      b.ordersCount += 1;
      b.revenue += o.total;
      b.cost += c;
      b.profit += o.total - c;
    });
    return Array.from(map.values());
  }

  if (period === 'week') {
    const keys: string[] = [];
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const label = d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric' });
      keys.push(label);
      ensure(label);
    }
    orders.forEach((o) => {
      const d = new Date(o.createdAt);
      const label = d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric' });
      if (map.has(label)) {
        const b = ensure(label);
        const c = o.estimatedCost || Math.round(o.total * 0.4);
        b.ordersCount += 1;
        b.revenue += o.total;
        b.cost += c;
        b.profit += o.total - c;
      }
    });
    return keys.map((k) => map.get(k)!);
  }

  if (period === 'month') {
    ['Week 1', 'Week 2', 'Week 3', 'Week 4', 'Week 5'].forEach(ensure);
    orders.forEach((o) => {
      const dayOfMonth = new Date(o.createdAt).getDate();
      const weekIdx = Math.min(5, Math.ceil(dayOfMonth / 7));
      const b = ensure(`Week ${weekIdx}`);
      const c = o.estimatedCost || Math.round(o.total * 0.4);
      b.ordersCount += 1;
      b.revenue += o.total;
      b.cost += c;
      b.profit += o.total - c;
    });
    return Array.from(map.values()).filter((b, idx) => idx < 4 || b.ordersCount > 0);
  }

  if (period === 'quarter') {
    const qStart = Math.floor(now.getMonth() / 3) * 3;
    const months: string[] = [];
    for (let m = qStart; m < qStart + 3; m += 1) {
      const label = new Date(now.getFullYear(), m, 1).toLocaleDateString('en-IN', {
        month: 'short',
      });
      months.push(label);
      ensure(label);
    }
    orders.forEach((o) => {
      const label = new Date(o.createdAt).toLocaleDateString('en-IN', { month: 'short' });
      if (map.has(label)) {
        const b = ensure(label);
        const c = o.estimatedCost || Math.round(o.total * 0.4);
        b.ordersCount += 1;
        b.revenue += o.total;
        b.cost += c;
        b.profit += o.total - c;
      }
    });
    return months.map((m) => map.get(m)!);
  }

  // Year or All Time -> Quarter buckets (Q1..Q4)
  ['Q1 (Jan–Mar)', 'Q2 (Apr–Jun)', 'Q3 (Jul–Sep)', 'Q4 (Oct–Dec)'].forEach(ensure);
  orders.forEach((o) => {
    const m = new Date(o.createdAt).getMonth();
    const qLabel =
      m < 3
        ? 'Q1 (Jan–Mar)'
        : m < 6
          ? 'Q2 (Apr–Jun)'
          : m < 9
            ? 'Q3 (Jul–Sep)'
            : 'Q4 (Oct–Dec)';
    const b = ensure(qLabel);
    const c = o.estimatedCost || Math.round(o.total * 0.4);
    b.ordersCount += 1;
    b.revenue += o.total;
    b.cost += c;
    b.profit += o.total - c;
  });
  return Array.from(map.values());
}

export function buildCustomerSummaries(orders: Order[]): CustomerSummary[] {
  const byPhone = new Map<
    string,
    {
      phone: string;
      name: string;
      orderCount: number;
      totalSpent: number;
      lastOrderAt: string;
      dishCounts: Map<string, number>;
      restaurants: Set<string>;
    }
  >();

  orders.forEach((ord) => {
    const normalized = ord.customerPhone.replace(/\D/g, '') || ord.customerPhone.trim();
    const existing = byPhone.get(normalized);
    if (!existing) {
      const dishCounts = new Map<string, number>();
      ord.items.forEach((i) => dishCounts.set(i.name, (dishCounts.get(i.name) ?? 0) + i.quantity));
      byPhone.set(normalized, {
        phone: ord.customerPhone,
        name: ord.customerName,
        orderCount: 1,
        totalSpent: ord.total,
        lastOrderAt: ord.createdAt,
        dishCounts,
        restaurants: new Set([ord.restaurantName]),
      });
    } else {
      existing.orderCount += 1;
      existing.totalSpent += ord.total;
      if (new Date(ord.createdAt).getTime() > new Date(existing.lastOrderAt).getTime()) {
        existing.lastOrderAt = ord.createdAt;
        existing.name = ord.customerName;
      }
      existing.restaurants.add(ord.restaurantName);
      ord.items.forEach((i) =>
        existing.dishCounts.set(i.name, (existing.dishCounts.get(i.name) ?? 0) + i.quantity)
      );
    }
  });

  return Array.from(byPhone.values())
    .map((entry) => {
      let fav = '—';
      let maxQty = 0;
      entry.dishCounts.forEach((qty, dishName) => {
        if (qty > maxQty) {
          maxQty = qty;
          fav = dishName;
        }
      });
      return {
        phone: entry.phone,
        name: entry.name,
        orderCount: entry.orderCount,
        totalSpent: entry.totalSpent,
        lastOrderAt: entry.lastOrderAt,
        favoriteDish: fav,
        restaurants: Array.from(entry.restaurants),
      };
    })
    .sort((a, b) => b.totalSpent - a.totalSpent);
}

export function buildSalesReport(
  orders: Order[],
  expenses: DailyExpense[],
  period: ReportPeriod,
  now = new Date()
): SalesReportResult {
  const cutoff = getCutoffDate(period, now);
  const billableOrders = orders.filter((o) => o.status !== 'cancelled');
  const filteredOrders = cutoff
    ? billableOrders.filter((o) => new Date(o.createdAt).getTime() >= cutoff.getTime())
    : billableOrders;

  const filteredExpenses = cutoff
    ? expenses.filter((e) => new Date(e.createdAt).getTime() >= cutoff.getTime())
    : expenses;

  const totalOrders = filteredOrders.length;
  const totalRevenue = filteredOrders.reduce((s, o) => s + o.total, 0);
  const totalFoodCost = filteredOrders.reduce(
    (s, o) => s + (o.estimatedCost || Math.round(o.total * 0.4)),
    0
  );
  const totalExpenses = filteredExpenses.reduce((s, e) => s + e.amount, 0);
  const netProfit = totalRevenue - totalFoodCost - totalExpenses;
  const marginPct = totalRevenue > 0 ? Math.round((netProfit / totalRevenue) * 100) : 0;
  const avgOrderValue = totalOrders > 0 ? Math.round(totalRevenue / totalOrders) : 0;

  return {
    period,
    periodLabel: getPeriodLabel(period),
    filteredOrders,
    totalOrders,
    totalRevenue,
    totalFoodCost,
    totalExpenses,
    netProfit,
    marginPct,
    avgOrderValue,
    buckets: buildBuckets(period, filteredOrders, now),
    customers: buildCustomerSummaries(filteredOrders),
  };
}
