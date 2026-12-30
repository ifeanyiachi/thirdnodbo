import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts'
import {
  Users,
  FileText,
  DollarSign,
  ShoppingCart,
  TrendingUp,
  TrendingDown,
  Minus,
  Search,
  Globe,
} from 'lucide-react'
import {
  getAnalyticsSummary,
  getWhatsAppSummary,
  getUserGrowthData,
  getNodActivityData,
  getRevenueData,
  getTopSearchQueries,
  getGeographicDistribution,
} from '@/lib/admin-analytics.functions'
import { Page, PageHeader } from '@/components/admin/page'

export const Route = createFileRoute('/_admin/analytics')({
  loader: async () => {
    const [summary, whatsApp, userGrowth, nodActivity, revenue, searches, geo] =
      await Promise.all([
        getAnalyticsSummary(),
        getWhatsAppSummary(),
        getUserGrowthData({ data: { period: 'daily' } }),
        getNodActivityData({ data: { period: 'daily' } }),
        getRevenueData({ data: { period: 'daily' } }),
        getTopSearchQueries(),
        getGeographicDistribution(),
      ])
    return { summary, whatsApp, userGrowth, nodActivity, revenue, searches, geo }
  },
  component: AnalyticsDashboardPage,
})

type Period = 'daily' | 'weekly' | 'monthly'

const PERIOD_OPTIONS: { value: Period; label: string }[] = [
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
]

function formatChartDate(iso: string, period: Period): string {
  const d = new Date(iso)
  switch (period) {
    case 'daily':
      return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
    case 'weekly':
      return `W${Math.ceil(d.getDate() / 7)} ${d.toLocaleDateString('en-US', { month: 'short' })}`
    case 'monthly':
      return d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' })
  }
}

function PeriodSelector({
  value,
  onChange,
}: {
  value: Period
  onChange: (p: Period) => void
}) {
  return (
    <div className="flex gap-1 rounded-lg border border-border bg-muted/40 p-0.5">
      {PERIOD_OPTIONS.map((opt) => (
        <button
          key={opt.value}
          onClick={() => onChange(opt.value)}
          className={`rounded-md px-2.5 py-1 text-caption font-medium transition-colors ${
            value === opt.value
              ? 'bg-background text-foreground shadow-sm'
              : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          {opt.label}
        </button>
      ))}
    </div>
  )
}

function ChangeIndicator({ change }: { change: number | null }) {
  if (change === null) return <Minus className="size-3 text-muted-foreground" />
  if (change > 0)
    return (
      <span className="flex items-center gap-0.5 text-caption font-medium text-success-strong">
        <TrendingUp className="size-3" />+{change}%
      </span>
    )
  if (change < 0)
    return (
      <span className="flex items-center gap-0.5 text-caption font-medium text-destructive">
        <TrendingDown className="size-3" />
        {change}%
      </span>
    )
  return (
    <span className="flex items-center gap-0.5 text-caption font-medium text-muted-foreground">
      <Minus className="size-3" />
      0%
    </span>
  )
}

function AnalyticsDashboardPage() {
  const loaderData = Route.useLoaderData()
  const { summary, whatsApp, searches, geo } = loaderData

  const [userPeriod, setUserPeriod] = useState<Period>('daily')
  const [nodPeriod, setNodPeriod] = useState<Period>('daily')
  const [revPeriod, setRevPeriod] = useState<Period>('daily')

  const [userData, setUserData] = useState(loaderData.userGrowth)
  const [nodData, setNodData] = useState(loaderData.nodActivity)
  const [revData, setRevData] = useState(loaderData.revenue)

  const [loading, setLoading] = useState({
    users: false,
    nods: false,
    revenue: false,
  })

  async function switchPeriod(
    chart: 'users' | 'nods' | 'revenue',
    period: Period,
  ) {
    setLoading((prev) => ({ ...prev, [chart]: true }))
    try {
      if (chart === 'users') {
        setUserPeriod(period)
        const data = await getUserGrowthData({ data: { period } })
        setUserData(data)
      } else if (chart === 'nods') {
        setNodPeriod(period)
        const data = await getNodActivityData({ data: { period } })
        setNodData(data)
      } else {
        setRevPeriod(period)
        const data = await getRevenueData({ data: { period } })
        setRevData(data)
      }
    } finally {
      setLoading((prev) => ({ ...prev, [chart]: false }))
    }
  }

  const summaryCards = [
    {
      label: 'New Users',
      value: summary.newUsers.current.toLocaleString(),
      change: summary.newUsers.change,
      icon: Users,
      accent: 'text-info',
    },
    {
      label: 'Nods Published',
      value: summary.nodsPublished.current.toLocaleString(),
      change: summary.nodsPublished.change,
      icon: FileText,
      accent: 'text-success',
    },
    {
      label: 'Revenue',
      value: `${summary.revenue.current.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`,
      change: summary.revenue.change,
      icon: DollarSign,
      accent: 'text-contributor',
    },
    {
      label: 'Orders',
      value: summary.orders.current.toLocaleString(),
      change: summary.orders.change,
      icon: ShoppingCart,
      accent: 'text-warning',
    },
  ]

  const whatsAppFigures = [
    { label: 'Sent', value: whatsApp.sent },
    { label: 'Delivered', value: whatsApp.delivered, ofSent: true },
    { label: 'Read', value: whatsApp.read, ofSent: true },
    { label: 'Opened the link', value: whatsApp.opened, ofSent: true },
    { label: 'Replied YES', value: whatsApp.repliedYes },
    { label: 'Replied STOP', value: whatsApp.stopped },
  ]

  return (
    <Page>
      <PageHeader
        title="Analytics"
        description="Last 30 days vs previous 30 days"
      />

      <div className="mt-6 space-y-8">
        {/* Summary cards */}
        <div className="grid grid-cols-4 gap-4">
          {summaryCards.map((c) => (
            <div
              key={c.label}
              className="rounded-xl border border-border bg-card p-5"
            >
              <div className="mb-3 flex items-center justify-between">
                <p className="text-caption font-medium text-muted-foreground">
                  {c.label}
                </p>
                <c.icon className={`size-4 ${c.accent}`} />
              </div>
              <p className="text-title-lg text-foreground">
                {c.value}
              </p>
              <div className="mt-1">
                <ChangeIndicator change={c.change} />
              </div>
            </div>
          ))}
        </div>

        {/* Nods sent on WhatsApp */}
        <div className="rounded-xl border border-border bg-card p-5">
          <h3 className="text-body font-semibold text-foreground">Nods on WhatsApp</h3>
          <p className="mt-0.5 text-caption text-muted-foreground">
            Last 30 days. WhatsApp doesn&rsquo;t report every delivery or read, so those two can be low. Only people we
            haven&rsquo;t messaged before are asked to reply YES.
          </p>
          <dl className="mt-4 grid grid-cols-6 gap-4">
            {whatsAppFigures.map((f) => (
              <div key={f.label}>
                <dt className="text-caption font-medium text-muted-foreground">{f.label}</dt>
                <dd className="mt-1 text-title-lg text-foreground">
                  {f.value.toLocaleString()}
                  {f.ofSent && whatsApp.sent > 0 && (
                    <span className="ml-1.5 text-caption font-medium text-muted-foreground">
                      {Math.round((f.value / whatsApp.sent) * 100)}%
                    </span>
                  )}
                </dd>
              </div>
            ))}
          </dl>
        </div>

        {/* User growth chart */}
        <ChartCard
          title="User Growth"
          period={userPeriod}
          onPeriodChange={(p) => switchPeriod('users', p)}
          loading={loading.users}
        >
          {userData.length === 0 ? (
            <EmptyChart />
          ) : (
            <ResponsiveContainer width="100%" height={280}>
              <AreaChart data={userData}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  className="stroke-border"
                />
                <XAxis
                  dataKey="date"
                  tickFormatter={(v) => formatChartDate(v, userPeriod)}
                  className="text-caption"
                  tick={{ fill: 'var(--color-muted-foreground)', fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: 'var(--color-muted-foreground)', fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                  width={40}
                />
                <Tooltip content={<ChartTooltip period={userPeriod} />} />
                <Area
                  type="monotone"
                  dataKey="count"
                  name="New Users"
                  stroke="hsl(217, 91%, 60%)"
                  fill="hsl(217, 91%, 60%)"
                  fillOpacity={0.15}
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        {/* Nod activity chart */}
        <ChartCard
          title="Nod Activity"
          period={nodPeriod}
          onPeriodChange={(p) => switchPeriod('nods', p)}
          loading={loading.nods}
        >
          {nodData.length === 0 ? (
            <EmptyChart />
          ) : (
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={nodData}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  className="stroke-border"
                />
                <XAxis
                  dataKey="date"
                  tickFormatter={(v) => formatChartDate(v, nodPeriod)}
                  tick={{ fill: 'var(--color-muted-foreground)', fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: 'var(--color-muted-foreground)', fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                  width={40}
                />
                <Tooltip content={<ChartTooltip period={nodPeriod} />} />
                <Legend
                  wrapperStyle={{ fontSize: 12, paddingTop: 8 }}
                />
                <Bar
                  dataKey="created"
                  name="Created"
                  fill="hsl(217, 91%, 60%)"
                  radius={[3, 3, 0, 0]}
                />
                <Bar
                  dataKey="published"
                  name="Published"
                  fill="hsl(160, 84%, 39%)"
                  radius={[3, 3, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        {/* Revenue chart */}
        <ChartCard
          title="Revenue & Orders"
          period={revPeriod}
          onPeriodChange={(p) => switchPeriod('revenue', p)}
          loading={loading.revenue}
        >
          {revData.length === 0 ? (
            <EmptyChart />
          ) : (
            <ResponsiveContainer width="100%" height={280}>
              <AreaChart data={revData}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  className="stroke-border"
                />
                <XAxis
                  dataKey="date"
                  tickFormatter={(v) => formatChartDate(v, revPeriod)}
                  tick={{ fill: 'var(--color-muted-foreground)', fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  yAxisId="revenue"
                  allowDecimals={false}
                  tick={{ fill: 'var(--color-muted-foreground)', fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                  width={60}
                  tickFormatter={(v) =>
                    v >= 1000 ? `${(v / 1000).toFixed(0)}k` : String(v)
                  }
                />
                <YAxis
                  yAxisId="orders"
                  orientation="right"
                  allowDecimals={false}
                  tick={{ fill: 'var(--color-muted-foreground)', fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                  width={40}
                />
                <Tooltip content={<ChartTooltip period={revPeriod} />} />
                <Legend
                  wrapperStyle={{ fontSize: 12, paddingTop: 8 }}
                />
                <Area
                  yAxisId="revenue"
                  type="monotone"
                  dataKey="revenue"
                  name="Revenue"
                  stroke="hsl(271, 91%, 65%)"
                  fill="hsl(271, 91%, 65%)"
                  fillOpacity={0.15}
                  strokeWidth={2}
                />
                <Area
                  yAxisId="orders"
                  type="monotone"
                  dataKey="orders"
                  name="Orders"
                  stroke="hsl(25, 95%, 53%)"
                  fill="hsl(25, 95%, 53%)"
                  fillOpacity={0.1}
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        {/* Bottom row: Search queries + Geo */}
        <div className="grid grid-cols-2 gap-6">
          {/* Top search queries */}
          <div className="rounded-xl border border-border bg-card">
            <div className="flex items-center gap-2 border-b border-border px-5 py-4">
              <Search className="size-4 text-muted-foreground" />
              <h3 className="text-body font-semibold text-foreground">
                Top Search Queries
              </h3>
            </div>
            {searches.length === 0 ? (
              <div className="px-5 py-12 text-center text-body text-muted-foreground">
                No search data yet
              </div>
            ) : (
              <div className="divide-y divide-border">
                {searches.map((s: { query: string; count: number; avgResults: number }, i: number) => (
                  <div
                    key={s.query}
                    className="flex items-center gap-3 px-5 py-2.5"
                  >
                    <span className="w-5 text-right text-caption font-medium text-muted-foreground">
                      {i + 1}
                    </span>
                    <span className="flex-1 truncate text-body text-foreground">
                      {s.query}
                    </span>
                    <span className="text-caption text-muted-foreground">
                      {s.count} searches
                    </span>
                    <span className="text-caption text-muted-foreground">
                      ~{s.avgResults} results
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Geographic distribution */}
          <div className="rounded-xl border border-border bg-card">
            <div className="flex items-center gap-2 border-b border-border px-5 py-4">
              <Globe className="size-4 text-muted-foreground" />
              <h3 className="text-body font-semibold text-foreground">
                Users by Country
              </h3>
            </div>
            {geo.length === 0 ? (
              <div className="px-5 py-12 text-center text-body text-muted-foreground">
                No geographic data yet
              </div>
            ) : (
              <div className="divide-y divide-border">
                {geo.map((g: { country: string; count: number }) => {
                  const maxCount = geo[0]?.count ?? 1
                  const pct = Math.round((g.count / maxCount) * 100)
                  return (
                    <div
                      key={g.country}
                      className="flex items-center gap-3 px-5 py-2.5"
                    >
                      <span className="w-16 text-body font-medium text-foreground">
                        {g.country}
                      </span>
                      <div className="flex-1">
                        <div className="h-2 rounded-full bg-muted">
                          <div
                            className="h-2 rounded-full bg-info/70"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                      <span className="w-14 text-right text-caption text-muted-foreground">
                        {g.count.toLocaleString()}
                      </span>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </Page>
  )
}

function ChartCard({
  title,
  period,
  onPeriodChange,
  loading,
  children,
}: {
  title: string
  period: Period
  onPeriodChange: (p: Period) => void
  loading: boolean
  children: React.ReactNode
}) {
  return (
    <div className="rounded-xl border border-border bg-card">
      <div className="flex items-center justify-between border-b border-border px-5 py-4">
        <h3 className="text-body font-semibold text-foreground">{title}</h3>
        <PeriodSelector value={period} onChange={onPeriodChange} />
      </div>
      <div className="relative px-5 py-4">
        {loading && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-card/60">
            <p className="text-caption text-muted-foreground">Loading…</p>
          </div>
        )}
        {children}
      </div>
    </div>
  )
}

function EmptyChart() {
  return (
    <div className="flex h-[280px] items-center justify-center">
      <p className="text-body text-muted-foreground">No data for this period</p>
    </div>
  )
}

function ChartTooltip({
  active,
  payload,
  label,
  period,
}: {
  active?: boolean
  payload?: Array<{ name: string; value: number; color: string }>
  label?: string
  period: Period
}) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-lg border border-border bg-popover px-3 py-2 shadow-md">
      <p className="mb-1 text-caption font-medium text-foreground">
        {label ? formatChartDate(label, period) : ''}
      </p>
      {payload.map((entry) => (
        <div key={entry.name} className="flex items-center gap-2 text-caption">
          <span
            className="size-2 rounded-full"
            style={{ backgroundColor: entry.color }}
          />
          <span className="text-muted-foreground">{entry.name}:</span>
          <span className="font-medium text-foreground">
            {typeof entry.value === 'number'
              ? entry.value.toLocaleString()
              : entry.value}
          </span>
        </div>
      ))}
    </div>
  )
}
