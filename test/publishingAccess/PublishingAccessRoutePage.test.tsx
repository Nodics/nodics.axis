/** @owner publish · Tests receiver selection, withdrawal and uncertain outcomes with stubbed transport. */
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { createAxisQueryClient } from '../../src/app/axisQueryClient';
import type {
  AxisAuthenticatedBootstrap,
  AxisNavigationItem,
} from '../../src/bootstrap/publicBootstrap';
import { PublishingAccessRoutePage } from '../../src/operations/publishingAccess/PublishingAccessRoutePage';
import { runtime } from '../enterprise/registrationFixtures';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
function workspace(publication: string, ambiguous = false) {
  const selector = { runtimeRoleCode: 'RECEIVER', publicationRole: publication };
  const endpoint = 'https://selected.test/publish';
  const selected = {
    moduleName: 'publish',
    instanceId: 'current',
    endpoint,
    state: 'UP' as const,
    environment: 'fixture',
    runtimeRole: { code: 'RECEIVER', publication },
  };
  const bootstrap: AxisAuthenticatedBootstrap = {
    axisPolicy: {
      contractVersion: 1,
      screenLockEnabled: false,
      idleTimeoutSeconds: 300,
      recentNavigationLimit: 5,
      revision: 1,
      source: 'DEFAULT',
    },
    navigation: [],
    moduleCatalog: {},
    environments: ['fixture'],
    documentationSources: [],
    tenantCode: 'primary',
    moduleConnections: {
      publish: [
        {
          ...selected,
          instanceId: 'other',
          endpoint: 'https://wrong.test/publish',
          runtimeRole: { code: 'OTHER', publication },
        },
        selected,
      ],
    },
  };
  const navigation: AxisNavigationItem = {
    id: 'access',
    label: 'Publishing access',
    route: '/publishing/enterprise-access/receiver',
    moduleName: 'publish',
    order: 1,
    category: 'publishing',
    icon: 'workflow',
    availability: 'UP',
    featureState: 'ACTIVE',
    backendWorkspace: {
      title: 'Publishing access',
      contractVersion: 1,
      renderer: 'axis.workspace.native',
      workspaceCode: 'publish.enterpriseAccess',
      viewCode: 'administration',
      ownerSelector: ambiguous ? { publicationRole: publication } : selector,
      tabs: [],
    },
  };
  render(
    <QueryClientProvider client={createAxisQueryClient()}>
      <PublishingAccessRoutePage
        accessToken="operator"
        sessionGeneration={4}
        bootstrap={bootstrap}
        runtime={runtime}
        navigation={navigation}
      />
    </QueryClientProvider>,
  );
}

it('shows the current publishing decision without change controls for an inspector', async () => {
  const user = userEvent.setup();
  vi.stubGlobal(
    'fetch',
    vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      expect(init?.method).toBe('GET');
      const path = new URL(input instanceof Request ? input.url : input).pathname;
      const result = path.endsWith('/enterprise-delegations')
        ? ['shop']
        : {
            enterpriseCode: 'shop',
            expectedCode: 'operation-' + 'a'.repeat(64),
            canChange: false,
            revision: 1,
            enabled: true,
          };
      return Promise.resolve(
        new Response(JSON.stringify({ code: 'SUC_PUB_00000', result })),
      );
    }),
  );
  workspace('STAGED');
  await user.click(await screen.findByRole('combobox', { name: 'Enterprise' }));
  await user.click(await screen.findByRole('option', { name: 'shop' }));
  await screen.findByText('Service access is allowed.');
  expect(screen.queryByLabelText('Reason for changing access')).toBeNull();
  expect(screen.queryByText('Suspend service access')).toBeNull();
});

for (const role of ['OPERATIONAL', 'STAGED'])
  it(
    'uses the selected ' + role + ' receiver and reconciles an interrupted suspension',
    async () => {
      const user = userEvent.setup();
      const changes: unknown[] = [];
      const expectedCode = 'operation-' + 'a'.repeat(64);
      vi.stubGlobal(
        'fetch',
        vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
          const url = new URL(input instanceof Request ? input.url : input);
          expect(url.origin).toBe('https://selected.test');
          expect(new Headers(init?.headers).get('Authorization')).toBe(
            'Bearer operator',
          );
          expect(new Headers(init?.headers).get('x-enterprise-code')).toBe(
            runtime.enterpriseCode,
          );
          if (init?.method === 'POST') {
            expect(url.pathname).toBe('/publish/v0/enterprise-delegations/shop');
            if (typeof init.body !== 'string') throw Error('Expected JSON');
            changes.push(JSON.parse(init.body));
            if (changes.length === 2) throw Error('Response lost');
          }
          const result = url.pathname.endsWith('/enterprise-delegations')
            ? ['shop']
            : {
                enterpriseCode: 'shop',
                expectedCode,
                canChange: true,
                revision: changes.length,
                enabled: changes.length === 1,
              };
          return Promise.resolve(
            new Response(JSON.stringify({ code: 'SUC_PUB_00000', result })),
          );
        }),
      );
      workspace(role);
      await user.click(await screen.findByRole('combobox', { name: 'Enterprise' }));
      await user.click(await screen.findByRole('option', { name: 'shop' }));
      const allow = await screen.findByRole('button', { name: 'Allow service access' });
      expect(allow).toBeDisabled();
      await user.type(
        screen.getByLabelText('Reason for changing access'),
        'Owner review',
      );
      await user.click(allow);
      const suspend = await screen.findByRole('button', {
        name: 'Suspend service access',
      });
      await user.type(
        screen.getByLabelText('Reason for changing access'),
        'Maintenance',
      );
      await user.click(suspend);
      await user.click(
        await screen.findByRole('button', { name: 'Inspect saved access' }),
      );
      await screen.findByRole('button', { name: 'Allow service access' });
      expect(changes).toEqual([
        { enabled: true, expectedCode, expectedRevision: 0, reason: 'Owner review' },
        { enabled: false, expectedCode, expectedRevision: 1, reason: 'Maintenance' },
      ]);
    },
  );
it('never falls back to a publisher without an exact owner role', () => {
  const fetcher = vi.fn();
  vi.stubGlobal('fetch', fetcher);
  workspace('STAGED', true);
  expect(screen.getByRole('alert')).toBeInTheDocument();
  expect(fetcher).not.toHaveBeenCalled();
});
