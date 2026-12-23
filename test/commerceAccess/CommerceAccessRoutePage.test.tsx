/** @owner store, product, digitalCore · Tests receiver selection, withdrawal and uncertain outcomes with stubbed transport. */
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { createAxisQueryClient } from '../../src/app/axisQueryClient';
import type {
  AxisAuthenticatedBootstrap,
  AxisNavigationItem,
} from '../../src/bootstrap/publicBootstrap';
import { CommerceAccessRoutePage } from '../../src/operations/commerceAccess/CommerceAccessRoutePage';
import { runtime } from '../enterprise/registrationFixtures';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
function workspace(name: 'store' | 'product' | 'digitalCore', ambiguous = false) {
  const publication = name === 'product' ? 'STAGED' : 'OPERATIONAL';
  const selected = {
    moduleName: name,
    instanceId: 'selected',
    endpoint: 'https://chosen.test/' + name,
    state: 'UP' as const,
    environment: 'demo',
    runtimeRole: { code: 'OWNER', publication },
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
    environments: ['demo'],
    documentationSources: [],
    tenantCode: 'one',
    moduleConnections: {
      [name]: [
        {
          ...selected,
          endpoint: 'https://other.test',
          runtimeRole: { code: ambiguous ? 'OWNER' : 'PEER', publication },
        },
        selected,
      ],
    },
  };
  const navigation: AxisNavigationItem = {
    id: 'access',
    label: 'Business access',
    route: '/commerce/access',
    moduleName: name,
    order: 1,
    category: 'commerce',
    icon: 'commerce',
    availability: 'UP',
    featureState: 'ACTIVE',
    backendWorkspace: {
      title: 'Business access',
      contractVersion: 1,
      renderer: 'axis.workspace.native',
      workspaceCode: name + '.ownerAccess',
      viewCode: 'administration',
      ownerSelector: { runtimeRoleCode: 'OWNER', publicationRole: publication },
      tabs: [],
    },
  };
  render(
    <QueryClientProvider client={createAxisQueryClient()}>
      <CommerceAccessRoutePage
        accessToken="operator"
        sessionGeneration={3}
        bootstrap={bootstrap}
        runtime={runtime}
        navigation={navigation}
      />
    </QueryClientProvider>,
  );
}
it('requires one exact owner', () => {
  workspace('store', true);
  expect(screen.queryByText('Check current access')).toBeNull();
});
it.each([
  ['store', '/store-access/cart/shop', 'owner'],
  ['product', '/direct-catalogue', 'catalogueA'],
  ['digitalCore', '/redemption-enrollment', 'STORE_REQUIRED'],
] as const)(
  'enrolls and withdraws %s with the observed owner revision',
  async (name, path, selection) => {
    const expectedCode = 'operation-' + 'a'.repeat(64);
    const writes: unknown[] = [];
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi.fn((url: URL, init: RequestInit) => {
        expect(url.origin).toBe('https://chosen.test');
        expect(url.pathname).toBe('/' + name + '/v0' + path);
        expect(new Headers(init.headers).get('Authorization')).toBe('Bearer operator');
        expect(new Headers(init.headers).get('x-enterprise-code')).toBe(
          runtime.enterpriseCode,
        );
        if (init.method === 'POST') {
          if (typeof init.body !== 'string') throw Error('Expected JSON');
          writes.push(JSON.parse(init.body));
        }
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: {
                canChange: true,
                expectedCode,
                enterpriseCode: name === 'store' ? 'owner' : runtime.enterpriseCode,
                enabled: writes.length === 1,
                selection: writes.length ? selection : null,
                revision: writes.length,
              },
            }),
          ),
        );
      }),
    );
    workspace(name);
    if (name === 'store') await user.type(screen.getByLabelText('Store code'), 'shop');
    await user.click(screen.getByText('Check current access'));
    await screen.findByText('Enable access');
    if (name === 'product')
      await user.type(screen.getByLabelText('Staged catalogue code'), selection);
    if (name === 'digitalCore') {
      await user.click(screen.getByRole('combobox'));
      await user.click(
        screen.getByRole('option', { name: 'Require an eligible Store' }),
      );
    }
    await user.type(screen.getByLabelText('Reason for change'), 'Start');
    await user.click(screen.getByText('Enable access'));
    await screen.findByText('Withdraw access');
    await user.type(screen.getByLabelText('Reason for change'), 'Stop');
    await user.click(screen.getByText('Withdraw access'));
    await screen.findByText('Enable access');
    expect(writes).toEqual([
      { expectedCode, selection, enabled: true, expectedRevision: 0, reason: 'Start' },
      { expectedCode, selection, enabled: false, expectedRevision: 1, reason: 'Stop' },
    ]);
  },
);

it('lets a merchant pause and resume a Store activity without appointing a caller', async () => {
  const expectedCode = 'operation-' + 'b'.repeat(64);
  const user = userEvent.setup();
  const writes: unknown[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn((_url: URL, init: RequestInit) => {
      if (typeof init.body === 'string') writes.push(JSON.parse(init.body));
      return Promise.resolve(
        new Response(
          JSON.stringify({
            data: {
              canChange: true,
              participation: true,
              expectedCode,
              enterpriseCode: runtime.enterpriseCode,
              enabled: writes.length !== 1,
              selection: runtime.enterpriseCode,
              revision: writes.length,
            },
          }),
        ),
      );
    }),
  );
  workspace('store');
  await user.type(screen.getByLabelText('Store code'), 'shop');
  await user.click(screen.getByText('Check current access'));
  for (const enabled of [false, true]) {
    const button = await screen.findByText(
      enabled ? 'Resume activity' : 'Pause activity',
    );
    expect(screen.queryByText('Withdraw access')).toBeNull();
    expect(screen.queryByText('Enable access')).toBeNull();
    await user.type(screen.getByLabelText('Reason for change'), 'Reviewed');
    await user.click(button);
    await waitFor(() =>
      expect(writes.at(-1)).toEqual({
        enabled,
        selection: runtime.enterpriseCode,
        reason: 'Reviewed',
        expectedRevision: enabled ? 1 : 0,
        expectedCode,
      }),
    );
  }
  await screen.findByText('Pause activity');
});
