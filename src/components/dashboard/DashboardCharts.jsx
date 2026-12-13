import Chart from 'react-apexcharts'
import { useResolvedTheme } from '../../lib/appearance'
import { conditionCounts } from '../../lib/fieldConditions'
import { FIELD_STATUS_COLORS, FIELD_STATUS_LABELS } from '../../lib/constants'
import { bySeedType, bySoil, byIrrigation, byPurok, byVariety, harvestByMonth } from '../../lib/fieldStats'

const DARK = '#203e2f'
const DARK_BAR = '#5bbf8a'

function baseOptions(theme) {
  const dark = theme === 'dark'
  return {
    chart: { toolbar: { show: false }, fontFamily: 'inherit', foreColor: dark ? '#9aaa9f' : '#6f7d72', background: 'transparent', animations: { speed: 400 } },
    grid: { borderColor: dark ? '#2a372f' : '#edf1e8', strokeDashArray: 4 },
    dataLabels: { enabled: false },
    theme: { mode: dark ? 'dark' : 'light' },
  }
}

function countBy(items, keyFn) {
  const counts = {}
  for (const item of items) {
    const key = keyFn(item) ?? 'Unknown'
    counts[key] = (counts[key] ?? 0) + 1
  }
  return Object.entries(counts).map(([name, value]) => ({ name, value }))
}

function ChartCard({ title, subtitle, minHeight = 240, children }) {
  return (
    <section className="dash-card">
      <div className="dash-card-head">
        <h2>{title}</h2>
        {subtitle && <span>{subtitle}</span>}
      </div>
      <div className="dash-chart" style={{ minHeight }}>{children}</div>
    </section>
  )
}

export function ConditionChart({ reports }) {
  const theme = useResolvedTheme()
  const data = conditionCounts(reports)
  const total = data.reduce((sum, d) => sum + d.value, 0)
  return (
    <ChartCard title="Field conditions" subtitle="Latest report per field">
      {total === 0 ? (
        <p className="dash-empty">No field condition reports in this period.</p>
      ) : (
        <Chart
          type="bar"
          height="100%"
          series={[{ name: 'Fields', data: data.map((d) => d.value) }]}
          options={{
            ...baseOptions(theme),
            colors: data.map((d) => d.color),
            plotOptions: { bar: { horizontal: true, distributed: true, borderRadius: 6, barHeight: '55%' } },
            dataLabels: { enabled: true, style: { fontSize: '12px', fontWeight: 600 } },
            legend: { show: false },
            grid: { ...baseOptions(theme).grid, xaxis: { lines: { show: true } }, yaxis: { lines: { show: false } } },
            xaxis: { categories: data.map((d) => d.label), min: 0, forceNiceScale: true, labels: { formatter: (v) => Math.round(v) }, axisBorder: { show: false } },
            tooltip: { theme, y: { formatter: (v) => `${v} ${v === 1 ? 'field' : 'fields'}` } },
          }}
        />
      )}
    </ChartCard>
  )
}

export function PurokCountChart({ data, title = 'Fields by purok', subtitle = 'Registered fields' }) {
  const theme = useResolvedTheme()
  return (
    <ChartCard title={title} subtitle={subtitle}>
      {data.length === 0 ? (
        <p className="dash-empty">No fields registered yet.</p>
      ) : (
        <Chart
          type="bar"
          height="100%"
          series={[{ name: 'Fields', data: data.map((d) => d.value) }]}
          options={{
            ...baseOptions(theme),
            colors: [theme === 'dark' ? DARK_BAR : DARK],
            plotOptions: { bar: { borderRadius: 8, columnWidth: '38%' } },
            xaxis: { categories: data.map((d) => d.name), axisBorder: { show: false }, axisTicks: { show: false } },
            yaxis: { min: 0, forceNiceScale: true, labels: { formatter: (v) => Math.round(v) } },
            tooltip: { theme, y: { formatter: (v) => `${v} ${v === 1 ? 'field' : 'fields'}` } },
          }}
        />
      )}
    </ChartCard>
  )
}

export function PurokChart({ fields }) {
  return <PurokCountChart data={countBy(fields, (f) => f.purok)} />
}

export function StatusCountDonut({ data }) {
  const theme = useResolvedTheme()
  return (
    <ChartCard title="Status distribution" subtitle="By crop stage" minHeight={300}>
      {data.length === 0 ? (
        <p className="dash-empty">No fields registered yet.</p>
      ) : (
        <Chart
          type="donut"
          height={300}
          series={data.map((d) => d.value)}
          options={{
            ...baseOptions(theme),
            labels: data.map((d) => FIELD_STATUS_LABELS[d.name] ?? d.name),
            colors: data.map((d) => FIELD_STATUS_COLORS[d.name] ?? '#9CA3AF'),
            stroke: { width: 3, colors: [theme === 'dark' ? '#18211c' : '#fff'] },
            legend: { position: 'bottom', markers: { size: 6, shape: 'circle' }, itemMargin: { horizontal: 8, vertical: 4 } },
            plotOptions: { pie: { donut: { size: '72%', labels: { show: true, total: { show: true, label: 'Fields', fontSize: '13px', color: theme === 'dark' ? '#9aaa9f' : '#6f7d72', formatter: (w) => w.globals.seriesTotals.reduce((a, b) => a + b, 0) }, value: { fontSize: '26px', fontWeight: 650, color: theme === 'dark' ? '#eef3ef' : DARK } } } } },
          }}
        />
      )}
    </ChartCard>
  )
}

export function StatusDonut({ fields }) {
  return <StatusCountDonut data={countBy(fields, (f) => f.field_status)} />
}

// Colors for groups that are not a field status. Hybrid and Inbred are told apart by the first two.
const GROUP_COLORS = ['#2563EB', '#F97316', '#0D9488', '#7C3AED', '#DB2777', '#6B7280']
const fieldsLabel = (v) => `${v} ${v === 1 ? 'field' : 'fields'}`

function GroupDonut({ title, subtitle, data, empty }) {
  const theme = useResolvedTheme()
  return (
    <ChartCard title={title} subtitle={subtitle} minHeight={300}>
      {data.length === 0 ? (
        <p className="dash-empty">{empty}</p>
      ) : (
        <Chart
          type="donut"
          height={300}
          series={data.map((d) => d.value)}
          options={{
            ...baseOptions(theme),
            labels: data.map((d) => d.name),
            colors: data.map((d, i) => (d.name === 'Not specified' ? '#9CA3AF' : GROUP_COLORS[i % GROUP_COLORS.length])),
            stroke: { width: 3, colors: [theme === 'dark' ? '#18211c' : '#fff'] },
            legend: { position: 'bottom', markers: { size: 6, shape: 'circle' }, itemMargin: { horizontal: 8, vertical: 4 } },
            tooltip: { theme, y: { formatter: (v, { seriesIndex }) => `${fieldsLabel(v)} · ${data[seriesIndex].hectares.toFixed(2)} ha` } },
            plotOptions: { pie: { donut: { size: '72%', labels: { show: true, total: { show: true, label: 'Fields', fontSize: '13px', color: theme === 'dark' ? '#9aaa9f' : '#6f7d72', formatter: (w) => w.globals.seriesTotals.reduce((a, b) => a + b, 0) }, value: { fontSize: '26px', fontWeight: 650, color: theme === 'dark' ? '#eef3ef' : DARK } } } } },
          }}
        />
      )}
    </ChartCard>
  )
}

function GroupBars({ title, subtitle, data, empty, horizontal = false, measure = 'value', unit }) {
  const theme = useResolvedTheme()
  const values = data.map((d) => (measure === 'hectares' ? Number(d.hectares.toFixed(2)) : d.value))
  return (
    <ChartCard title={title} subtitle={subtitle}>
      {data.length === 0 ? (
        <p className="dash-empty">{empty}</p>
      ) : (
        <Chart
          type="bar"
          height="100%"
          series={[{ name: unit, data: values }]}
          options={{
            ...baseOptions(theme),
            colors: [theme === 'dark' ? DARK_BAR : DARK],
            plotOptions: { bar: { horizontal, borderRadius: 6, columnWidth: '38%', barHeight: '55%' } },
            dataLabels: horizontal ? { enabled: true, style: { fontSize: '12px', fontWeight: 600 } } : { enabled: false },
            xaxis: { categories: data.map((d) => d.name), axisBorder: { show: false }, axisTicks: { show: false }, ...(horizontal ? { min: 0, forceNiceScale: true, labels: { formatter: (v) => Math.round(v) } } : {}) },
            yaxis: horizontal ? undefined : { min: 0, forceNiceScale: true, labels: { formatter: (v) => (measure === 'hectares' ? v.toFixed(1) : Math.round(v)) } },
            tooltip: { theme, y: { formatter: (v, { dataPointIndex }) => `${fieldsLabel(data[dataPointIndex].value)} · ${data[dataPointIndex].hectares.toFixed(2)} ha` } },
          }}
        />
      )}
    </ChartCard>
  )
}

export const SeedTypeChart = ({ fields }) => <GroupDonut title="Hybrid vs Inbred" subtitle="By seed type" data={bySeedType(fields)} empty="No fields in this period." />
export const IrrigationChart = ({ fields }) => <GroupDonut title="Irrigation type" subtitle="Water source" data={byIrrigation(fields)} empty="No fields in this period." />
export const SoilChart = ({ fields }) => <GroupDonut title="Soil type" subtitle="Registered fields" data={bySoil(fields)} empty="No fields in this period." />
export const VarietyChart = ({ fields }) => <GroupBars title="Crop variety" subtitle="Other = a variety typed by the farmer" data={byVariety(fields)} horizontal unit="Fields" empty="No fields in this period." />
export const AreaPurokChart = ({ fields }) => <GroupBars title="Area by purok" subtitle="Hectares" data={byPurok(fields)} measure="hectares" unit="Hectares" empty="No fields in this period." />
export const HarvestChart = ({ fields }) => <GroupBars title="Harvest projections" subtitle="Estimated harvest, upcoming months" data={harvestByMonth(fields)} unit="Fields" empty="No upcoming harvests with an estimated date." />
