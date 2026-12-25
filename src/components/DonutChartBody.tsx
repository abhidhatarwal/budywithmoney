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
  height = 160,
}: Props) {
  const total = data.reduce((s, d) => s + Math.max(0, Number(d.value) || 0), 0);
  const sorted = [...data].sort((a, b) => b.value - a.value);
  const legendItems =
    sorted.length > 7
      ? [
          ...sorted.slice(0, 6),
          {
            name: `+${sorted.length - 6} more`,
            value: sorted.slice(6).reduce((s, d) => s + d.value, 0),
          },
        ]
      : sorted;

  const compact = height <= 120;
  const innerRadius = compact ? 33 : 44;
  const outerRadius = compact ? 49 : 66;

  return (
    <div className="grid grid-cols-10 items-center gap-2 sm:gap-4">
      <div className="col-span-6 flex items-center justify-center">
        <div className={`relative w-full ${compact ? 'max-w-[140px]' : 'max-w-[180px]'}`} style={{ height }}>
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={data}
                cx="50%"
                cy="50%"
                innerRadius={innerRadius}
                outerRadius={outerRadius}
                paddingAngle={data.length > 1 ? 3 : 0}
                cornerRadius={compact ? 4 : 6}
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
          <div className={`pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center ${compact ? 'px-2' : 'px-6'}`}>
            <span className={`${compact ? 'text-[8px] max-w-[54px]' : 'text-[9px] max-w-[78px]'} uppercase tracking-wider text-muted-foreground font-medium truncate`}>
              {centerLabel}
            </span>
            <span className={`${compact ? 'text-[11px] max-w-[58px]' : 'text-xs max-w-[86px]'} font-bold text-foreground tabular-nums truncate`}>
              {centerValue}
            </span>
          </div>
        </div>
      </div>

      {legendItems.length > 0 && (
        <div className={`col-span-4 min-w-0 pr-1 ${compact ? 'space-y-1.5' : 'space-y-2'}`}>
          {legendItems.map((item) => {
            const idx = data.findIndex((d) => d.name === item.name);
            const color = idx >= 0 ? colors[idx % colors.length] : '#94A3B8';
            const pct = total > 0 ? (item.value / total) * 100 : 0;
            return (
              <div key={item.name} className={`flex items-center justify-between gap-2 min-w-0 leading-tight ${compact ? 'text-[11px]' : 'text-xs'}`}>
                <span className="flex items-center gap-1.5 min-w-0">
                  <span className={`${compact ? 'w-2 h-2' : 'w-2.5 h-2.5'} rounded-full shrink-0`} style={{ background: color }} />
                  <span className="truncate text-muted-foreground font-medium">{item.name}</span>
                </span>
                <span className="font-semibold text-foreground tabular-nums shrink-0">{pct.toFixed(1)}%</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
