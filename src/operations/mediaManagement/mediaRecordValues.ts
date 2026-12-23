import type { WorkbenchRecord } from '../../workbench/api/workbenchContracts';

/** Convert a metadata value into a readable display string. */
export function displayValue(value: unknown): string {
  if (typeof value === 'string' && value.trim()) return value.trim();
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (Array.isArray(value)) {
    const values = value
      .map((item) => displayValue(item))
      .filter((item) => item !== '—');
    return values.length ? values.join(', ') : '—';
  }
  if (value && typeof value === 'object') {
    try {
      return JSON.stringify(value);
    } catch {
      return '—';
    }
  }
  return '—';
}

/** Extract a text value for use in Media controls. */
export function textValue(record: WorkbenchRecord | undefined, key: string): string {
  return displayValue(record?.[key]);
}

/** Read a numeric metadata value for display. */
export function numberValue(
  record: WorkbenchRecord | undefined,
  key: string,
): number | undefined {
  const value = record?.[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

/** Express an asset size in human-readable units. */
export function formatBytes(value: number | undefined): string {
  if (value === undefined) return '—';
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / (1024 * 1024)).toFixed(1)} MB`;
}

/** Turn a technical Media identifier into a display label. */
export function humanize(value: string): string {
  return value
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

/** Summarize a referenced record using its name or code. */
export function recordNameOrCodeSummary(record: WorkbenchRecord): string {
  const name = textValue(record, 'name');
  if (name !== '—') return name;
  return textValue(record, 'code');
}
