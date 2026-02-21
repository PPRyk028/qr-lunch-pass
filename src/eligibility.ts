export type EligibilityStatus = 'eligible' | 'not_eligible' | 'expired' | 'unknown';
export type EligibilityRow = { eligible: boolean; expiry_date: string | null };

const schoolDateFormat = new Intl.DateTimeFormat('en-CA', { timeZone: 'Pacific/Auckland', year: 'numeric', month: '2-digit', day: '2-digit' });

export function schoolDate(now = new Date()): string {
  const parts = schoolDateFormat.formatToParts(now);
  const value = (type: string) => parts.find((part) => part.type === type)!.value;
  return `${value('year')}-${value('month')}-${value('day')}`;
}

export function eligibilityStatus(row: EligibilityRow | undefined, today = schoolDate()): EligibilityStatus {
  if (!row) return 'unknown';
  if (!row.eligible) return 'not_eligible';
  return row.expiry_date !== null && row.expiry_date < today ? 'expired' : 'eligible';
}

export function validStudentNumber(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9]{1,20}$/.test(value);
}

// PostgreSQL dates have no year 0000.
export function validExpiry(value: unknown): value is string | null {
  if (value === null) return true;
  if (typeof value !== 'string' || !/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}
