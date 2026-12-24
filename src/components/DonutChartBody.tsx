import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from 'recharts';

export interface DonutDatum {
  name: string;
  value: number;
}

interface Props {
  data: DonutDatum[];
  colors: string[];
  centerLabel: string;
  centerValue: string;
  formatAmount: (n: number) => string;
  height?: number;
}

export default function DonutChartBody({
  data,
  colors,
  centerLabel,
  centerValue,
  formatAmount,
  height = 190,
}: Props) {
  const total = data.reduce((s, d) => s + Math.max(0, Number(d.value) || 0), 0);
  const topLegend = [...data]
    .sort((a, b) => b.value - a.value)
    .slice(0, 6);

  return (
    <div className="space-y-3">
      <div className="relative" style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              cx="50%"
              cy="50%"
              innerRadius={46}
              outerRadius={68}
              paddingAngle={data.length > 1 ? 3 : 0}
              cornerRadius={6}
              strokeWidth={0}
              dataKey="value"
              labelLine={false}
            >
              {data.map((_, i) => (
                <Cell key={i} fill={colors[i % colors.length]} />
              ))}
            </Pie>
            <Tooltip formatter={(v: number) => formatAmount(v)} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
          <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium truncate max-w-[84px]">
            {centerLabel}
          </span>
          <span className="text-xs font-bold text-foreground tabular-nums truncate max-w-[92px]">
            {centerValue}
          </span>
        </div>
      </div>

      {topLegend.length > 0 && (
        <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 pt-1 border-t border-border/40">
          {topLegend.map((item) => {
            const idx = data.findIndex((d) => d.name === item.name);
            const color = colors[(idx >= 0 ? idx : 0) % colors.length];
            const pct = total > 0 ? (item.value / total) * 100 : 0;
            return (
              <div key={item.name} className="flex items-center justify-between gap-1.5 min-w-0 text-[11px]">
                <span className="flex items-center gap-1.5 min-w-0">
                  <span className="w-2 h-2 rounded-full shrink-0" style={{ background: color }} />
                  <span className="truncate text-muted-foreground">{item.name}</span>
                </span>
                <span className="font-semibold text-foreground tabular-nums shrink-0">{pct.toFixed(0)}%</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
