import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { createAxisQueryClient } from '../../src/app/axisQueryClient';
import type {
  AxisAuthenticatedBootstrap,
  AxisNavigationItem,
} from '../../src/bootstrap/publicBootstrap';
import { StoreRolloutRoutePage } from '../../src/operations/storeRollout/StoreRolloutRoutePage';
import {
  readRollout,
  type StoreSelection,
} from '../../src/operations/storeRollout/storeRolloutClient';
import { runtime } from '../enterprise/registrationFixtures';

const selector = {
  runtimeRoleCode: 'MERCHANT',
  publicationRole: 'OPERATIONAL',
} as const;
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
        moduleName: 'publish',
        instanceId: 'wrong',
        endpoint: 'https://wrong.test/publish',
        environment: 'fixture',
        state: 'UP',
        runtimeRole: { code: 'OTHER', publication: 'OPERATIONAL' },
      },
      {
        moduleName: 'publish',
        instanceId: 'right',
        endpoint: 'https://selected.test/publish',
        environment: 'fixture',
        state: 'UP',
        runtimeRole: { code: 'MERCHANT', publication: 'OPERATIONAL' },
      },
    ],
  },
};
const nav: AxisNavigationItem = {
  id: 'rollout',
  label: 'Store rollout',
  route: '/publishing/store-rollouts',
  moduleName: 'publish',
  order: 1,
  category: 'publishing',
  icon: 'commerce',
  availability: 'UP',
  featureState: 'ACTIVE',
  backendWorkspace: {
    title: 'Store rollout',
    contractVersion: 1,
    renderer: 'axis.workspace.native',
    workspaceCode: 'publish.storeRollout',
    viewCode: 'administration',
    ownerSelector: selector,
    tabs: [],
  },
};
const owner = {
  ownerModule: 'pricing',
  displayName: 'Prices',
  rootCodesRequired: true,
};
const selected: StoreSelection = {
  storeCode: 'north',
  enterpriseCode: 'merchant-north',
  status: 'ACTIVE',
  rootCodes: ['book-a'],
};
function snapshot(
  revision: number,
  status: 'DRAFT' | 'ACTIVE',
  stores: StoreSelection[],
) {
  return {
    tenant: 'primary',
    ownerModule: 'pricing',
    code: 'publicationDeliveryPolicy:pricing',
    revision,
    status,
    stores,
  };
}
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
function workspace(navigation = nav) {
  return render(
    <QueryClientProvider client={createAxisQueryClient()}>
      <StoreRolloutRoutePage
        accessToken="employee-token"
        sessionGeneration={3}
        bootstrap={bootstrap}
        runtime={runtime}
        navigation={navigation}
      />
    </QueryClientProvider>,
  );
}
function api(initial: ReturnType<typeof snapshot> | null = null) {
  let saved = initial,
    interrupted = false;
  const commands: { path: string; body: Record<string, unknown> }[] = [];
  const fetcher = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : input),
      path = url.pathname;
    expect(url.origin).toBe('https://selected.test');
    expect(new Headers(init?.headers).get('authorization')).toBe(
      'Bearer employee-token',
    );
    expect(new Headers(init?.headers).get('x-enterprise-code')).toBe(
      runtime.enterpriseCode,
    );
    let result: unknown;
    if (init?.method === 'POST') {
      if (typeof init.body !== 'string') throw Error('Expected a JSON body');
      const body = JSON.parse(init.body) as Record<string, unknown> & {
        stores?: StoreSelection[];
      };
      commands.push({ path, body });
      saved = snapshot(
        saved ? saved.revision + 1 : 0,
        path.endsWith('/draft') ? 'DRAFT' : 'ACTIVE',
        body.stores ?? saved?.stores ?? [],
      );
      if (interrupted) {
        interrupted = false;
        throw Error('Interrupted');
      }
      result = saved;
    } else if (path.endsWith('/delivery-policies')) result = [owner];
    else if (path.endsWith('/stores'))
      result = {
        pageNumber: 1,
        hasMore: false,
        stores: [
          { code: 'north', enterpriseCode: 'merchant-north', name: 'North Store' },
        ],
      };
    else result = saved;
    return Promise.resolve(
      new Response(JSON.stringify({ code: 'SUC_PUB_00000', result }), {
        status: 200,
      }),
    );
  });
  vi.stubGlobal('fetch', fetcher);
  return {
    commands,
    fetcher,
    interrupt: () => {
      interrupted = true;
    },
  };
}
async function chooseOwner(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('combobox', { name: 'Publication area' }));
  await user.click(await screen.findByRole('option', { name: 'Prices' }));
}
async function submit(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(screen.getByRole('button', { name: 'Review rollout' }));
  await user.click(screen.getByRole('button', { name }));
}
it('creates, corrects and approves the first draft, updates exact roots and revokes the original Store scope', async () => {
  const user = userEvent.setup(),
    { commands } = api();
  workspace();
  await chooseOwner(user);
  await waitFor(() =>
    expect(screen.getByRole('combobox', { name: 'Add a Store' })).toBeEnabled(),
  );
  await user.click(screen.getByRole('combobox', { name: 'Add a Store' }));
  await user.click(await screen.findByRole('option', { name: /North Store/ }));
  const label = 'Publication record codes (one per line)';
  await user.type(screen.getByRole('textbox', { name: label }), 'book-a');
  await submit(user, 'Save draft');
  await screen.findByText(/Draft awaiting approval.*Revision 0/);
  expect(commands[0]).toEqual({
    path: '/publish/v0/delivery-policies/pricing/draft',
    body: { stores: [selected] },
  });
  await user.type(screen.getByRole('textbox', { name: label }), '{Enter}book-b');
  await submit(user, 'Save corrected draft');
  await screen.findByText(/Draft awaiting approval.*Revision 1/);
  const corrected = { ...selected, rootCodes: ['book-a', 'book-b'] };
  expect(commands[1]?.body).toEqual({ expectedRevision: 0, stores: [corrected] });
  await submit(user, 'Approve rollout');
  await screen.findByText(/Active rollout.*Revision 2/);
  expect(commands[2]?.body).toEqual({ expectedRevision: 1, confirmed: true });
  await user.clear(screen.getByRole('textbox', { name: label }));
  await user.type(screen.getByRole('textbox', { name: label }), 'book-c');
  await submit(user, 'Confirm rollout changes');
  await screen.findByText(/Active rollout.*Revision 3/);
  await user.click(screen.getByRole('button', { name: 'Revoke Store access' }));
  await submit(user, 'Confirm rollout changes');
  await screen.findByText(/Active rollout.*Revision 4/);
  expect(commands[4]?.body).toEqual({
    expectedRevision: 3,
    confirmed: true,
    stores: [{ ...selected, status: 'REVOKED', rootCodes: ['book-c'] }],
  });
  expect(screen.queryByRole('button', { name: 'Revoke Store access' })).toBeNull();
});
it('requires a fresh inspection after a lost response and sends the reviewed command once', async () => {
  const user = userEvent.setup(),
    fixture = api(snapshot(4, 'DRAFT', [selected]));
  fixture.interrupt();
  workspace();
  await chooseOwner(user);
  await screen.findByText(/Draft awaiting approval.*Revision 4/);
  await submit(user, 'Approve rollout');
  await user.click(
    await screen.findByRole('button', { name: 'Inspect saved rollout' }),
  );
  await screen.findByText(/Active rollout.*Revision 5/);
  expect(fixture.commands).toHaveLength(1);
});
it('does not expose controls through unavailable navigation and refuses a cross-tenant read', async () => {
  const { fetcher } = api();
  workspace({ ...nav, featureState: 'HIDDEN' });
  expect(fetcher).not.toHaveBeenCalled();
  await expect(
    readRollout(
      {
        bootstrap: { ...bootstrap, tenantCode: 'foreign' },
        accessToken: 'employee-token',
        enterpriseCode: runtime.enterpriseCode,
        timeoutMs: 5000,
        ownerSelector: selector,
      },
      owner,
    ),
  ).resolves.toBe(null);
  fetcher.mockImplementationOnce(() =>
    Promise.resolve(
      new Response(JSON.stringify({ result: snapshot(0, 'DRAFT', [selected]) })),
    ),
  );
  await expect(
    readRollout(
      {
        bootstrap: { ...bootstrap, tenantCode: 'foreign' },
        accessToken: 'employee-token',
        enterpriseCode: runtime.enterpriseCode,
        timeoutMs: 5000,
        ownerSelector: selector,
      },
      owner,
    ),
  ).rejects.toThrow();
});
