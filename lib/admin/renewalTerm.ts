/** Staff renewal-date helpers. Created timestamps stay on created_at. */

export function addRenewalTerm(from: unknown, input: { years?: number; months?: number }): string {
  const start = from ? new Date(String(from)) : new Date();
  const base = Number.isNaN(start.getTime()) ? new Date() : start;
  const next = new Date(base.getTime());
  const years = Math.max(0, Math.trunc(Number(input.years) || 0));
  const months = Math.max(0, Math.trunc(Number(input.months) || 0));
  if (years) next.setFullYear(next.getFullYear() + years);
  if (months) next.setMonth(next.getMonth() + months);
  return next.toISOString();
}

export function domainYearsFromTermMonths(termMonths: unknown): number {
  const months = Math.trunc(Number(termMonths) || 12);
  return Math.min(10, Math.max(1, Math.round(months / 12) || 1));
}
