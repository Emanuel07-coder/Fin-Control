export type RecurrenceType = 'NONE' | 'DAILY' | 'WEEKLY' | 'MONTHLY';

/** Soma meses mantendo o dia, com clamp para o último dia do mês destino
 *  (ex.: 31/jan + 1 mês = 28/fev, e não 3/mar como faz setMonth). */
export const addMonthsClamped = (base: Date, months: number): Date => {
  const result = new Date(base.getTime());
  const day = base.getDate();
  result.setDate(1);
  result.setMonth(base.getMonth() + months);
  const lastDay = new Date(result.getFullYear(), result.getMonth() + 1, 0).getDate();
  result.setDate(Math.min(day, lastDay));
  return result;
};

/** Data da ocorrência `index` (1 = primeira futura) a partir da data base. */
export const occurrenceDate = (base: Date, recurrence: RecurrenceType, index: number): Date => {
  const result = new Date(base.getTime());
  switch (recurrence) {
    case 'DAILY':
      result.setDate(base.getDate() + index);
      return result;
    case 'WEEKLY':
      result.setDate(base.getDate() + index * 7);
      return result;
    case 'MONTHLY':
      return addMonthsClamped(base, index);
    default:
      return result;
  }
};
