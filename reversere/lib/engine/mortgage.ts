/** Monthly payment per $1 borrowed on a fully amortizing fixed-rate loan. */
export function paymentFactor(annualRate: number, termYears: number): number {
  const n = termYears * 12;
  const r = annualRate / 12;
  if (r === 0) return 1 / n;
  return r / (1 - Math.pow(1 + r, -n));
}

export function monthlyPayment(loan: number, annualRate: number, termYears: number): number {
  return loan * paymentFactor(annualRate, termYears);
}

/** Balance left after `months` scheduled payments. */
export function remainingBalance(
  loan: number,
  annualRate: number,
  termYears: number,
  months: number,
): number {
  const n = termYears * 12;
  if (months >= n) return 0;
  const r = annualRate / 12;
  if (r === 0) return loan * (1 - months / n);
  const growth = Math.pow(1 + r, months);
  return loan * growth - (monthlyPayment(loan, annualRate, termYears) * (growth - 1)) / r;
}
