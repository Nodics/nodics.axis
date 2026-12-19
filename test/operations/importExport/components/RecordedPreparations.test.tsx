import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, cleanup, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RecordedPreparations } from '../../../../src/operations/importExport/components/RecordedPreparations';
import {
  installDataReleases,
  loadDataReleaseExecutions,
} from '../../../../src/operations/importExport/api/dataReleaseClient';
import type { DataReleaseExecution } from '../../../../src/operations/importExport/api/dataReleaseContracts';
import type { AxisModuleConnection } from '../../../../src/bootstrap/publicBootstrap';
vi.mock('../../../../src/operations/importExport/api/dataReleaseClient', () => ({
  installDataReleases: vi.fn(),
  loadDataReleaseExecutions: vi.fn(),
}));
const execution: DataReleaseExecution = {
  code: 'releaseExecution_' + 'a'.repeat(64),
  planHash: 'b'.repeat(64),
  dataType: 'sample',
  status: 'READY',
  revision: 3,
  completed: 1,
  total: 2,
  canContinue: true,
  nextAction: 'Continue the recorded preparation when ready.',
  releaseCodes: ['example:first', 'example:second'],
  expectedReleases: { 'example:first': '0.0.1', 'example:second': '0.0.1' },
};
const connection = {
  moduleName: 'import',
  endpoint: 'http://localhost:4300/nodics/import',
  server: 'platformServer',
  instanceId: 'platform-1',
} as AxisModuleConnection;
const configuration = {
  accessToken: 'test-access',
  enterpriseCode: 'default',
  timeoutMs: 1000,
  sessionGeneration: 1,
};
function mount(scopeId = 'actor-a') {
  return render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <RecordedPreparations
        scopeId={scopeId}
        configuration={configuration}
        dataType="sample"
        connections={[connection]}
      />
    </QueryClientProvider>,
  );
}
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(loadDataReleaseExecutions).mockResolvedValue([execution]);
});
afterEach(cleanup);
describe('RecordedPreparations', () => {
  it('reloads progress without posting and continues the exact recorded plan only after an explicit action', async () => {
    const first = mount();
    expect(await screen.findByText(/1 of 2 release stages prepared/)).toBeVisible();
    expect(installDataReleases).not.toHaveBeenCalled();
    first.unmount();
    mount();
    await screen.findByRole('button', { name: 'Continue preparation' });
    expect(installDataReleases).not.toHaveBeenCalled();
    vi.mocked(installDataReleases).mockImplementation(() => {
      const completed = {
        ...execution,
        completed: 2,
        status: 'COMPLETED' as const,
        canContinue: false,
      };
      vi.mocked(loadDataReleaseExecutions).mockResolvedValue([completed]);
      return Promise.resolve({
        dataType: 'sample' as const,
        tenant: 'default',
        releases: [],
        execution: completed,
      });
    });
    await userEvent.click(screen.getByRole('button', { name: 'Continue preparation' }));
    await screen.findByText(/2 of 2 release stages prepared/);
    expect(installDataReleases).toHaveBeenCalledExactlyOnceWith(
      connection,
      configuration,
      {
        dataType: 'sample',
        releaseCodes: execution.releaseCodes,
        expectedReleases: execution.expectedReleases,
        continuation: true,
        executionCode: execution.code,
      },
    );
    expect(
      screen.getByRole('heading', { name: 'Recorded preparations' }),
    ).toHaveFocus();
  });
  it('sends exact owner proof only on a separate operator action and reconciles a lost acknowledgement without replay', async () => {
    const releaseCode = 'example:first';
    const command = {
      releaseCode,
      checksum: 'a'.repeat(64),
      proofDigest: 'c'.repeat(64),
      planHash: execution.planHash,
      expectedExecutionRevision: 3,
      expectedInstallationRevision: 2,
    };
    const original: DataReleaseExecution = {
      ...execution,
      status: 'UNCERTAIN',
      completed: 0,
      total: 1,
      releaseCodes: [releaseCode],
      expectedReleases: { [releaseCode]: '0.0.0' },
      ownerRecovery: {
        label: 'Finish saved references',
        retainedCount: 1,
        missingCount: 2,
        command,
      },
    };
    vi.mocked(loadDataReleaseExecutions).mockResolvedValue([original]);
    vi.mocked(installDataReleases).mockResolvedValueOnce({
      dataType: 'sample',
      tenant: 'default',
      releases: [],
      execution: original,
    });
    mount();
    await screen.findByRole('button', { name: 'Finish saved references' });
    expect(installDataReleases).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Reconcile receipt' }));
    expect(vi.mocked(installDataReleases).mock.calls[0]?.[2]).not.toHaveProperty(
      'recoverOwnedMembers',
    );
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Finish saved references' }),
      ).toBeEnabled(),
    );
    vi.mocked(installDataReleases).mockImplementationOnce(() => {
      vi.mocked(loadDataReleaseExecutions).mockResolvedValue([
        {
          ...original,
          revision: 5,
          status: 'COMPLETED',
          completed: 1,
          canContinue: false,
        },
      ]);
      return Promise.reject(new Error('Acknowledgement lost'));
    });
    await userEvent.click(
      screen.getByRole('button', { name: 'Finish saved references' }),
    );
    expect(vi.mocked(installDataReleases).mock.calls[1]?.[2]).toEqual({
      dataType: 'sample',
      releaseCodes: [releaseCode],
      expectedReleases: original.expectedReleases,
      executionCode: original.code,
      continuation: true,
      recoverOwnedMembers: command,
    });
    await screen.findByText(/1 of 1 release stages prepared/);
    await screen.findByText(
      'The original receipt confirms that preparation completed.',
    );
    expect(screen.queryByText(/Acknowledgement lost/)).toBeNull();
    expect(
      screen.queryByRole('button', { name: 'Finish saved references' }),
    ).toBeNull();
    expect(installDataReleases).toHaveBeenCalledTimes(2);
  });
  it('hides continuation after owner permission denial and never posts for the new actor', async () => {
    vi.mocked(loadDataReleaseExecutions).mockResolvedValue([
      { ...execution, canContinue: false },
    ]);
    mount('actor-b');
    await screen.findByText(/1 of 2 release stages prepared/);
    expect(screen.queryByRole('button', { name: 'Continue preparation' })).toBeNull();
    expect(installDataReleases).not.toHaveBeenCalled();
  });
  it('holds competing clicks while pending and inspects the owner after a lost acknowledgement without replay', async () => {
    let fail!: (error: Error) => void;
    vi.mocked(installDataReleases).mockImplementation(
      () =>
        new Promise((_, reject) => {
          fail = reject;
        }),
    );
    mount();
    const button = await screen.findByRole('button', { name: 'Continue preparation' });
    await userEvent.click(button);
    expect(button).toBeDisabled();
    fireEvent.click(button);
    vi.mocked(loadDataReleaseExecutions).mockResolvedValue([
      {
        ...execution,
        status: 'RUNNING',
        revision: 4,
        stepStates: ['COMPLETED', 'RUNNING'],
        nextAction: 'The original import is running.',
      },
    ]);
    await userEvent.click(screen.getByRole('button', { name: 'Refresh preparations' }));
    expect(await screen.findByText('The original import is running.')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Reconcile receipt' })).toBeDisabled();
    expect(installDataReleases).toHaveBeenCalledTimes(1);
    vi.mocked(loadDataReleaseExecutions).mockResolvedValue([
      {
        ...execution,
        status: 'UNCERTAIN',
        nextAction: 'Inspect this receipt. Do not repeat the import.',
      },
    ]);
    fail(new Error('Acknowledgement lost'));
    await screen.findByRole('button', { name: 'Reconcile receipt' });
    await waitFor(() => expect(screen.getByText(/Acknowledgement lost/)).toBeVisible());
    expect(installDataReleases).toHaveBeenCalledTimes(1);
  });
});

it('shows a held middle step and unattempted work without posting during refresh', async () => {
  vi.mocked(loadDataReleaseExecutions).mockResolvedValue([
    {
      ...execution,
      status: 'UNCERTAIN',
      total: 3,
      stepStates: ['COMPLETED', 'RUNNING', 'PENDING'],
      releaseCodes: [...execution.releaseCodes, 'example:third'],
      expectedReleases: { ...execution.expectedReleases, 'example:third': '0.0.1' },
    },
  ]);
  vi.mocked(installDataReleases).mockClear();
  mount();
  await userEvent.click(await screen.findByText('Preparation evidence'));
  expect(screen.getByText(/example:first · 0.0.1 · Completed/u)).toBeVisible();
  expect(
    screen.getByText(/example:second · 0.0.1 · Outcome unconfirmed/u),
  ).toBeVisible();
  expect(screen.getByText(/example:third · 0.0.1 · Not started/u)).toBeVisible();
  await userEvent.click(screen.getByRole('button', { name: 'Refresh preparations' }));
  expect(installDataReleases).not.toHaveBeenCalled();
});
