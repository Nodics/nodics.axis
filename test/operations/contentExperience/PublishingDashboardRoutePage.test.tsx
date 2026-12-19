import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { DashboardActionsRenderer } from '../../../src/cms/renderers/components/dashboard/DashboardActionsRenderer';
import userEvent from '@testing-library/user-event';
import { PublishingShortcut } from '../../../src/operations/contentExperience/PublishingShortcut';
import { MemoryRouter, useLocation } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

import { AxisThemeProvider } from '../../../src/app/AxisThemeProvider';
import type {
  AxisAuthenticatedBootstrap,
  AxisNavigationItem,
} from '../../../src/bootstrap/publicBootstrap';
import { PublishingDashboardRoutePage } from '../../../src/operations/contentExperience/PublishingDashboardRoutePage';
import type { AxisRuntimeConfig } from '../../../src/runtime/runtimeConfig';

const runtime: AxisRuntimeConfig = {
  backofficeBaseUrl: 'http://localhost:4300',
  enterpriseCode: 'default',
  projectCode: 'nodics.kickoff',
  clientContractVersion: 1,
  requestTimeoutMs: 1_000,
  browserSessionTimeoutMs: 15_000,
  browserSessionCsrfCookieName: 'csrf',
  assistantMaximumEventBytes: 1_024,
  assistantReconnectWindowMs: 1_000,
  assistantIdleTimeoutMs: 1_000,
};

const navigation: AxisNavigationItem = {
  id: 'publishing',
  label: 'Publishing',
  route: '/publishing',
  order: 280,
  moduleName: 'publish',
  category: 'content',
  icon: 'workflow',
  availability: 'UP',
  featureState: 'ACTIVE',
  group: {
    id: 'publishing',
    label: 'Publishing',
    order: 1_700,
  },
  help: {
    summary:
      'Review and manage governed publication from staged authoring content to online delivery state.',
  },
};

const bootstrap: AxisAuthenticatedBootstrap = {
  axisPolicy: {
    contractVersion: 0,
    screenLockEnabled: true,
    idleTimeoutSeconds: 900,
    recentNavigationLimit: 12,
    revision: 1,
    source: 'DEFAULT',
  },
  navigation: [
    navigation,
    { ...navigation, id: 'tasks', route: '/process/tasks', moduleName: 'workflow' },
    { ...navigation, id: 'status', route: '/publishing/status', moduleName: 'cms' },
  ],
  environments: ['kickoffLocal'],
  moduleCatalog: {},
  moduleConnections: {
    cms: [
      {
        moduleName: 'cms',
        instanceId: 'cms',
        server: 'wcmsServer',
        environment: 'kickoffLocal',
        state: 'UP',
        endpoint: 'http://localhost:4311/nodics/cms',
        runtimeRole: { code: 'WCMS_ONLINE', publication: 'ONLINE' },
      },
    ],
    workflow: [
      {
        moduleName: 'workflow',
        instanceId: 'kickoffLocal:processServer:workflow:0',
        endpoint: 'http://localhost:4330/nodics/process',
        environment: 'kickoffLocal',
        server: 'processServer',
        runtimeRole: { code: 'PROCESS', publication: 'OPERATIONAL' },
        state: 'UP',
      },
    ],
    publish: [
      {
        moduleName: 'publish',
        instanceId: 'kickoffLocal:wcmsStagedServer:publish:0',
        endpoint: 'http://localhost:4312/nodics/publish',
        environment: 'kickoffLocal',
        server: 'wcmsStagedServer',
        state: 'UP',
      },
    ],
  },
  documentationSources: [],
  tenantCode: 'default',
};

function renderPage(
  options: {
    bootstrap?: AxisAuthenticatedBootstrap;
    tasks?: readonly unknown[];
    total?: number;
  } = {},
) {
  const queryClient = new QueryClient({
    defaultOptions: { mutations: { retry: false }, queries: { retry: false } },
  });
  vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
    const url = new URL(
      typeof input === 'string' ? input : input instanceof URL ? input.href : input.url,
    );
    return Promise.resolve(
      new Response(
        JSON.stringify(
          url.pathname.endsWith('/tasks')
            ? {
                data: options.tasks ?? [],
                pagination: {
                  page: 1,
                  pageSize: 25,
                  total: options.total ?? options.tasks?.length ?? 0,
                  hasNext: (options.total ?? 0) > 25,
                  hasPrevious: false,
                },
              }
            : { result: { items: [] } },
        ),
      ),
    );
  });
  return render(
    <AxisThemeProvider>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <PublishingDashboardRoutePage
            accessToken="employee-token"
            bootstrap={options.bootstrap ?? bootstrap}
            routeNavigation={navigation}
            runtime={runtime}
          />
        </MemoryRouter>
      </QueryClientProvider>
    </AxisThemeProvider>,
  );
}

describe('PublishingDashboardRoutePage', () => {
  it('shows publication review evidence across owners without relying on workflow names', async () => {
    renderPage({
      tasks: [
        {
          code: 'media-review',
          name: 'Review Media Publication',
          instanceCode: 'owner-chosen-instance',
          nodeCode: 'mediaReview',
          status: 'OPEN',
          reviewContext: {
            contractVersion: 1,
            owner: 'media',
            publicationCode: 'media-request',
            rootType: 'media',
            rootCode: 'asset',
            sourceVersion: 'source-0',
          },
          decisionContract: {
            contractVersion: 1,
            kind: 'APPROVAL',
            approveLabel: 'Approve',
            rejectLabel: 'Reject',
            reasonLabel: 'Reason',
            rejectionReasonRequired: true,
            maximumReasonLength: 1000,
          },
        },
      ],
    });
    expect(await screen.findByText('1 pending')).toBeTruthy();
    expect(screen.getByText('media-review')).toBeTruthy();
  });
  it('keeps the approval count unknown when its required Process authority is absent', async () => {
    renderPage({
      bootstrap: {
        ...bootstrap,
        moduleConnections: { publish: bootstrap.moduleConnections.publish! },
      },
    });
    expect(await screen.findByText('Task count unavailable')).toBeTruthy();
    expect(screen.queryByText('0 pending')).toBeNull();
  });
  it('makes approval review discoverable from the Publishing workspace', async () => {
    renderPage();

    expect(screen.getByRole('heading', { name: 'Publishing' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Approval tasks' })).toBeTruthy();
    expect(await screen.findByText('0 pending')).toBeTruthy();
    expect(globalThis.fetch).toHaveBeenCalledWith(
      new URL('http://localhost:4330/nodics/process/v0/tasks?page=1&queue=actionable'),
      expect.any(Object),
    );
    expect(screen.getByRole('link', { name: 'Review approval tasks' })).toHaveAttribute(
      'href',
      '/process/tasks',
    );
    expect(
      screen
        .getAllByRole('link', { name: 'Check Online status' })
        .some((link) => link.getAttribute('href') === '/publishing/status'),
    ).toBe(true);
  });
});

it('does not read or link to Process when the employee lacks the inbox, even with a live receiver', async () => {
  renderPage({ bootstrap: { ...bootstrap, navigation: [navigation] } });
  expect(await screen.findByText('Task count unavailable')).toBeTruthy();
  expect(screen.queryByRole('link', { name: 'Review approval tasks' })).toBeNull();
  expect(screen.queryByRole('link', { name: 'Check Online status' })).toBeNull();
  expect(
    vi
      .mocked(globalThis.fetch)
      .mock.calls.some(([input]) =>
        (input instanceof Request ? input.url : input.toString()).includes('/tasks?'),
      ),
  ).toBe(false);
});

it('does not infer an empty approval queue from a partial page or load unrelated Process operations', async () => {
  renderPage({ total: 26 });
  expect(await screen.findByText('Partial task list')).toBeTruthy();
  expect(screen.queryByText('0 pending')).toBeNull();
  const calls = vi
    .mocked(globalThis.fetch)
    .mock.calls.map(([input]) =>
      input instanceof Request ? input.url : input.toString(),
    );
  expect(calls.filter((url) => url.includes('/process/'))).toEqual([
    'http://localhost:4330/nodics/process/v0/tasks?page=1&queue=actionable',
  ]);
});

it('allows keyboard access only to an active unambiguous Publishing destination with a live owner', async () => {
  function Destination() {
    return <output data-testid="path">{useLocation().pathname}</output>;
  }
  const renderAction = (scope: AxisAuthenticatedBootstrap) => (
    <MemoryRouter>
      <PublishingShortcut bootstrap={scope} to="/publishing">
        Publish
      </PublishingShortcut>
      <Destination />
    </MemoryRouter>
  );
  const view = render(renderAction(bootstrap));
  const user = userEvent.setup();
  await user.tab();
  expect(screen.getByRole('link', { name: 'Publish' })).toHaveFocus();
  await user.keyboard('{Enter}');
  expect(screen.getByTestId('path')).toHaveTextContent('/publishing');
  for (const invalid of [
    { ...bootstrap, navigation: [] },
    { ...bootstrap, moduleConnections: {} },
    { ...bootstrap, navigation: [navigation, navigation] },
    {
      ...bootstrap,
      navigation: [{ ...navigation, featureState: 'DISABLED' as const }],
    },
  ]) {
    view.rerender(renderAction(invalid));
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByRole('button', { name: 'Publish' })).toBeDisabled();
  }
});

it('connects the legacy approval shortcut only when the inbox is available and the composition allows actions', () => {
  const shortcut = (placeholder: boolean) => (
    <MemoryRouter>
      <DashboardActionsRenderer
        component={{
          code: 'actions',
          typeCode: 'actions',
          renderer: 'axis.component.dashboard-actions',
          rendererContractVersion: 1,
          rendererChannels: ['web'],
          rendererDeprecated: false,
          properties: { title: 'Actions', placeholder },
          slot: 'quickActions',
          index: 40,
          components: [],
        }}
        actions={{
          dashboard: {
            employeeId: 'reviewer',
            bootstrap,
            accessToken: 'employee-token',
            runtime,
          },
        }}
      />
    </MemoryRouter>
  );
  const view = render(shortcut(false));
  expect(screen.getByRole('link', { name: 'Review approvals' })).toHaveAttribute(
    'href',
    '/process/tasks',
  );
  view.rerender(shortcut(true));
  expect(screen.getByRole('button', { name: 'Review approvals' })).toBeDisabled();
});
