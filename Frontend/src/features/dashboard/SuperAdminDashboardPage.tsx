import React from 'react';
import { StatsCard } from '../../components/StatsCard';
import { ChartCard } from '../../components/ChartCard';
import { PageHeader } from '../../components/PageHeader';
import { Building2, Users, CreditCard, BarChart3, RefreshCw } from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  BarChart as ReBarChart,
  Bar,
  Legend,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { useTranslation } from 'react-i18next';
import api from '../../api';

export const SuperAdminDashboardPage: React.FC = () => {
  const { t } = useTranslation();
  const [stats, setStats] = React.useState<any>(null);
  const [loading, setLoading] = React.useState<boolean>(true);

  const fetchStats = React.useCallback(async () => {
    try {
      setLoading(true);
      const data = await api.superadmin.getStats();
      setStats(data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  const metrics = {
    activeCompanies: stats?.activeCompanies ?? 0,
    activeUsers: stats?.activeUsers ?? stats?.totalUsers ?? 0,
    activeTeamUsers: stats?.activeTeamUsers ?? stats?.activeUsers ?? 0,
    activeTenants: stats?.activeTenants ?? 0,
    activeOwners: stats?.activeOwners ?? 0,
    monthlyRecurringRevenue: stats?.totalArr ?? 0,
    activeSubscriptions: stats?.activeSubscriptions ?? 0,
    newCompaniesThisMonth: stats?.newCompaniesThisMonth ?? 0,
    newUsersThisWeek: stats?.newUsersThisWeek ?? 0,
    monthlyGrowth: stats?.monthlyGrowth ?? '0%',
    retentionRate: stats?.retentionRate ?? '0%',
  };

  const revenueData = Array.isArray(stats?.revenueSeries) ? stats.revenueSeries : [];
  const growthData = Array.isArray(stats?.growthSeries) ? stats.growthSeries : [];
  const planDistribution: { name: string; value: number }[] = Array.isArray(stats?.planDistribution)
    ? stats.planDistribution
    : [];

  const COLORS = ['#3b82f6', '#10b981', '#8b5cf6'];

  const getTrendDirection = (val: string): 'up' | 'down' | 'neutral' => {
    if (val.startsWith('-') && val !== '-0%' && val !== '-0.0%') return 'down';
    if (val === '0%' || val === '+0' || val === '0') return 'neutral';
    return 'up';
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('superAdmin.title')}
        description={t('superAdmin.desc')}
        breadcrumbs={[
          { label: t('superAdmin.platformHome'), href: '/' },
          { label: t('superAdmin.saasDashboard') },
        ]}
        action={{
          label: loading ? 'Syncing...' : t('superAdmin.syncMetrics'),
          onClick: fetchStats,
          icon: <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />,
          variant: 'outline',
        }}
      />

      {/* --- SaaS STATS GRID (100% REAL DB DATA) --- */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatsCard
          title={t('superAdmin.activeCompanies')}
          value={metrics.activeCompanies}
          icon={<Building2 className="w-5 h-5" />}
          trend={metrics.newCompaniesThisMonth > 0 ? 'up' : 'neutral'}
          trendLabel={`+${metrics.newCompaniesThisMonth} new`}
          description={t('superAdmin.thisMonth')}
          loading={loading && !stats}
        />
        <StatsCard
          title={t('superAdmin.activeUsers')}
          value={metrics.activeUsers.toLocaleString()}
          icon={<Users className="w-5 h-5" />}
          trend={metrics.newUsersThisWeek > 0 ? 'up' : 'neutral'}
          trendLabel={`+${metrics.newUsersThisWeek} new`}
          description={`Team: ${metrics.activeTeamUsers} · Tenants: ${metrics.activeTenants} · Owners: ${metrics.activeOwners}`}
          loading={loading && !stats}
        />
        <StatsCard
          title={t('superAdmin.mrrRevenue')}
          value={`$${Number(metrics.monthlyRecurringRevenue || 0).toLocaleString()}`}
          icon={<CreditCard className="w-5 h-5" />}
          trend={getTrendDirection(metrics.monthlyGrowth)}
          trendLabel={metrics.monthlyGrowth}
          description={t('superAdmin.mmGrowth')}
          loading={loading && !stats}
        />
        <StatsCard
          title={t('superAdmin.activeSubscriptions')}
          value={metrics.activeSubscriptions}
          icon={<BarChart3 className="w-5 h-5" />}
          trend={metrics.activeSubscriptions > 0 ? 'up' : 'neutral'}
          trendLabel={metrics.retentionRate}
          description="active rate"
          loading={loading && !stats}
        />
      </div>

      {/* --- SaaS CHARTS GRID --- */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <ChartCard title={t('superAdmin.mrrGrowthTitle')}>
            <div className="h-80 w-full">
              {revenueData.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-muted-foreground">
                  No paid revenue records yet.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={revenueData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <defs>
                      <linearGradient id="mrrGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.2} />
                        <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" className="stroke-border/60" />
                    <XAxis dataKey="name" stroke="currentColor" className="text-[10px] text-muted-foreground" />
                    <YAxis stroke="currentColor" className="text-[10px] text-muted-foreground" />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'hsl(var(--card))',
                        borderColor: 'hsl(var(--border))',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="revenue"
                      stroke="#3b82f6"
                      strokeWidth={2}
                      fillOpacity={1}
                      fill="url(#mrrGradient)"
                      name="Paid Revenue ($)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </div>
          </ChartCard>
        </div>

        <ChartCard title={t('superAdmin.planDistributionTitle')}>
          <div className="h-80 w-full flex flex-col justify-between">
            {planDistribution.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-muted-foreground">
                No companies registered yet (0).
              </div>
            ) : (
              <>
                <div className="h-60 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={planDistribution}
                        cx="50%"
                        cy="50%"
                        innerRadius={60}
                        outerRadius={80}
                        paddingAngle={5}
                        dataKey="value"
                      >
                        {planDistribution.map((_, index) => (
                          <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'hsl(var(--card))',
                          borderColor: 'hsl(var(--border))',
                          borderRadius: '8px',
                          fontSize: '12px',
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="flex flex-wrap justify-center gap-4 pb-2">
                  {planDistribution.map((plan, index) => (
                    <div key={plan.name} className="flex items-center space-x-2">
                      <div className="w-3 h-3 rounded-full" style={{ backgroundColor: COLORS[index % COLORS.length] }} />
                      <span className="text-xs font-semibold text-muted-foreground">
                        {plan.name} ({plan.value})
                      </span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </ChartCard>
      </div>

      {/* --- PLATFORM USERS AND GROWTH CHART --- */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-3">
          <ChartCard title={t('superAdmin.userGrowthTitle')}>
            <div className="h-80 w-full">
              {growthData.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-muted-foreground">
                  No signup history yet.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <ReBarChart data={growthData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" className="stroke-border/60" />
                    <XAxis dataKey="name" stroke="currentColor" className="text-[10px] text-muted-foreground" />
                    <YAxis yAxisId="left" allowDecimals={false} stroke="#3b82f6" className="text-[10px]" />
                    <YAxis yAxisId="right" allowDecimals={false} orientation="right" stroke="#10b981" className="text-[10px]" />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'hsl(var(--card))',
                        borderColor: 'hsl(var(--border))',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Legend verticalAlign="top" height={36} wrapperStyle={{ fontSize: '11px' }} />
                    <Bar
                      yAxisId="left"
                      dataKey="companies"
                      fill="#3b82f6"
                      radius={[4, 4, 0, 0]}
                      name={t('superAdmin.activeCompaniesLegend')}
                    />
                    <Bar
                      yAxisId="right"
                      dataKey="users"
                      fill="#10b981"
                      radius={[4, 4, 0, 0]}
                      name={t('superAdmin.totalRegisteredUsers')}
                    />
                  </ReBarChart>
                </ResponsiveContainer>
              )}
            </div>
          </ChartCard>
        </div>
      </div>
    </div>
  );
};
