import React, { useMemo } from 'react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  Legend,
  TooltipContentProps,
} from 'recharts';
import {
  startOfMonth,
  endOfMonth,
  subMonths,
} from 'date-fns';
import { Skeleton } from '../ui/skeleton';
import { useDashboardCharts } from '../../hooks/useDashboardCharts';
import { formatCurrency } from '../../types';

interface ChartItem {
  name: string;
  value: number;
  color: string;
}

interface DashboardChartsProps {
  startDate: string;
  endDate: string;
  setStartDate: (d: string) => void;
  setEndDate: (d: string) => void;
}

const CARD_CLASS =
  'rounded-2xl bg-near-black border border-charcoal-lighter p-5 text-paper-dark';

const QUICK_FILTERS: Array<{
  label: string;
  getDates: () => { start: string; end: string };
}> = [
  {
    label: 'Mês Atual',
    getDates: () => ({
      start: startOfMonth(new Date()).toISOString().split('T')[0],
      end: endOfMonth(new Date()).toISOString().split('T')[0],
    }),
  },
  {
    label: 'Mês Passado',
    getDates: () => {
      const lastMonth = subMonths(new Date(), 1);
      return {
        start: startOfMonth(lastMonth).toISOString().split('T')[0],
        end: endOfMonth(lastMonth).toISOString().split('T')[0],
      };
    },
  },
  {
    label: 'Últimos 3 Meses',
    getDates: () => ({
      start: startOfMonth(subMonths(new Date(), 2)).toISOString().split('T')[0],
      end: endOfMonth(new Date()).toISOString().split('T')[0],
    }),
  },
  {
    label: 'Últimos 12 Meses',
    getDates: () => ({
      start: startOfMonth(subMonths(new Date(), 11)).toISOString().split('T')[0],
      end: endOfMonth(new Date()).toISOString().split('T')[0],
    }),
  },
];

const toISODate = (date: Date): string =>
  date.toISOString().split('T')[0];

interface PieLabelProps {
  x?: number;
  y?: number;
  cx?: number;
  percent?: number;
  fill?: string;
}

// Rótulo externo em percentual: curto o bastante para não sair do card,
// ao contrário do valor completo em reais. O valor exato fica no tooltip.
const renderPercentLabel = ({ x, y, cx, percent, fill }: PieLabelProps) => {
  if (x === undefined || y === undefined || !percent || percent < 0.03) {
    return null;
  }
  return (
    <text
      x={x}
      y={y}
      fill={fill}
      fontSize={12}
      textAnchor={cx !== undefined && x > cx ? 'start' : 'end'}
      dominantBaseline="central"
    >
      {`${(percent * 100).toLocaleString('pt-BR', {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      })}%`}
    </text>
  );
};

// Tooltip customizado para exibir valores formatados
const CustomTooltip = ({ active, payload }: TooltipContentProps<number, string>) => {
  if (active && payload && payload.length) {
    return (
      <div className="rounded-lg border border-charcoal-lighter bg-near-black px-3 py-2 shadow-xl">
        <p className="text-sm font-medium text-paper">{payload[0].name}</p>
        <p className="text-sm text-paper-dark">{formatCurrency(payload[0].value as number)}</p>
      </div>
    );
  }
  return null;
};

export const DashboardCharts: React.FC<DashboardChartsProps> = ({
  startDate,
  endDate,
  setStartDate,
  setEndDate,
}) => {
  const { data, isLoading, error } = useDashboardCharts(startDate, endDate);

  const chartData = useMemo<ChartItem[]>(() => {
    if (!data?.expensesByCategory) return [];
    return data.expensesByCategory
      .filter((item) => item.value > 0)
      .map((item, index) => ({
        ...item,
        color: [
          '#8B5CF6',
          '#EC4899',
          '#F59E0B',
          '#10B981',
          '#3B82F6',
          '#EF4444',
          '#06B6D4',
          '#84CC16',
        ][index % 8],
      }));
  }, [data]);

  const handleQuickFilter = (getDates: () => { start: string; end: string }) => {
    const { start, end } = getDates();
    setStartDate(start);
    setEndDate(end);
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-9 w-32 rounded-full bg-charcoal" />
          ))}
        </div>
        <Skeleton className={`h-80 w-full ${CARD_CLASS}`} />
      </div>
    );
  }

  if (error) {
    return (
      <div className={`${CARD_CLASS} border-red-500/30`}>
        <p className="text-red-400">Erro ao carregar dados do gráfico: {error.message}</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Filtros rápidos e inputs personalizados */}
      <div className="flex flex-wrap items-center gap-2">
        {QUICK_FILTERS.map((filter) => {
          const dates = filter.getDates();
          const isActive = startDate === dates.start && endDate === dates.end;
          return (
            <button
              key={filter.label}
              onClick={() => handleQuickFilter(filter.getDates)}
              className={`rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-violet-600 text-white'
                  : 'border border-charcoal-lighter bg-near-black text-paper-dark hover:bg-charcoal hover:text-paper'
              }`}
            >
              {filter.label}
            </button>
          );
        })}
        <div className="ml-auto flex items-center gap-2">
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="rounded-lg border border-charcoal-lighter bg-near-black px-3 py-2 text-sm text-paper"
          />
          <span className="text-paper-dark">até</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="rounded-lg border border-charcoal-lighter bg-near-black px-3 py-2 text-sm text-paper"
          />
        </div>
      </div>

      {/* Gráfico de pizza */}
      <div className={CARD_CLASS}>
        <h3 className="mb-4 text-lg font-semibold text-paper">Balanço Geral</h3>
        {chartData.length > 0 ? (
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart margin={{ top: 16, right: 36, bottom: 0, left: 36 }}>
                <Pie
                  data={chartData}
                  cx="50%"
                  cy="50%"
                  innerRadius={52}
                  outerRadius={80}
                  paddingAngle={2}
                  dataKey="value"
                  label={renderPercentLabel}
                  labelLine={false}
                >
                  {chartData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip content={<CustomTooltip />} />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="flex h-80 items-center justify-center">
            <p className="text-paper-dark">Nenhuma despesa encontrada no período selecionado.</p>
          </div>
        )}
      </div>
    </div>
  );
};
