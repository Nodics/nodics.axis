import type { WorkbenchRecord } from '../../../../workbench/api/workbenchContracts';
import { numberValue, recordNameOrCodeSummary } from '../../mediaRecordValues';

/** Summarize the selected folder and its upload restrictions. */
export function mediaFolderSummary(record: WorkbenchRecord): string {
  return recordNameOrCodeSummary(record);
}

/** Display a retention period in days for the policy panel. */
export function formatRetentionDays(record: WorkbenchRecord): string {
  const value = numberValue(record, 'retentionDays');
  if (value === undefined) return '—';
  return `${value} day${value === 1 ? '' : 's'}`;
}
