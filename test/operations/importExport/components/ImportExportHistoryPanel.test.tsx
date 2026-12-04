/**
 * @module axis/test/operations/importExport/components/ImportExportHistoryPanel
 * @description Verifies that receipt labels use the published localization keys and preserve the exact owner counts and run identifier.
 * @layer test
 * @owner nodics.axis
 * @override Extend these assertions when the backend receipt or localization contract changes.
 */
import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { AxisThemeProvider } from '../../../../src/app/AxisThemeProvider';
import { AxisLocalizationBoundary } from '../../../../src/localization/AxisLocalizationContext';
import { ImportExportHistoryPanel } from '../../../../src/operations/importExport/components/ImportExportHistoryPanel';

it('presents the published history labels and keeps the original receipt and owner counts', () => {
  const runs = [
    {
      runId: 'import-original',
      createdAt: '2026-12-03T18:37:24.029Z',
      status: 'COMPLETED',
      modules: ['catalog'],
      summary: { recordsRead: 7, recordsSucceeded: 6, recordsFailed: 1 },
    },
  ];
  const format = vi.fn(
    (
      key: string,
      fallback: string,
      parameters?: Readonly<Record<string, string | number | boolean>>,
    ) =>
      key.startsWith('axis.import-history.')
        ? [key, parameters?.count].filter((value) => value !== undefined).join(' ')
        : fallback,
  );
  render(
    <AxisThemeProvider>
      <AxisLocalizationBoundary
        value={{
          locale: 'ar',
          direction: 'rtl',
          supportedLocales: ['ar', 'en'],
          stale: false,
          setLocale: vi.fn(),
          format,
          formatError: (_error, fallback) => fallback,
        }}
      >
        <ImportExportHistoryPanel
          exportDenied={false}
          filter="all"
          filteredRuns={runs}
          isError={false}
          isLoading={false}
          isSuccess
          onFilterChange={vi.fn()}
          onRefresh={vi.fn()}
          onSearchChange={vi.fn()}
          runs={runs}
          search=""
          errorMessage={undefined}
        />
      </AxisLocalizationBoundary>
    </AxisThemeProvider>,
  );
  expect(
    screen.getByRole('heading', { name: 'axis.import-history.type.import' }),
  ).toBeVisible();
  for (const label of [
    'status.completed',
    'records.read 7',
    'records.succeeded 6',
    'records.failed 1',
  ]) {
    expect(screen.getByText('axis.import-history.' + label)).toBeVisible();
  }
  const instant = '2026-12-03T18:37:24.029Z';
  const timestamp = screen.getByTitle(instant);
  expect(timestamp).toHaveAttribute('datetime', instant);
  expect(timestamp).toHaveTextContent(
    new Intl.DateTimeFormat('ar', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: '2-digit',
      timeZoneName: 'short',
    }).format(new Date(instant)),
  );
  expect(screen.getByText('Run import-original')).toBeVisible();
});
