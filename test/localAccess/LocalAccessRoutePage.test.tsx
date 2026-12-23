/** @owner loyaltyWallet, wasteCore · Tests receiver selection, withdrawal and uncertain outcomes with stubbed transport. */
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { createAxisQueryClient } from '../../src/app/axisQueryClient';
import type {
  AxisAuthenticatedBootstrap,
  AxisNavigationItem,
} from '../../src/bootstrap/publicBootstrap';
import { LocalAccessRoutePage } from '../../src/operations/localAccess/LocalAccessRoutePage';
import { runtime } from '../enterprise/registrationFixtures';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
function workspace(
  view: 'wallet' | 'carbon' | 'material' | 'reviews' | 'feedback' | 'delivery',
  ambiguous = false,
) {
  const name =
    view === 'reviews' || view === 'feedback'
      ? 'engagementApi'
      : view === 'delivery'
        ? 'commsApi'
        : view === 'wallet'
          ? 'loyaltyApi'
          : 'wasteApi';
  const owner =
    view === 'reviews'
      ? 'customerReview'
      : view === 'feedback'
        ? 'customerFeedback'
        : view === 'delivery'
          ? 'commsSchema'
          : view === 'wallet'
            ? 'loyaltyWallet'
            : 'wasteCore';
  const publication = 'OPERATIONAL';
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
    moduleName: owner,
    order: 1,
    category: 'commerce',
    icon: 'commerce',
    availability: 'UP',
    featureState: 'ACTIVE',
    backendWorkspace: {
      title: 'Business access',
      contractVersion: 1,
      renderer: 'axis.workspace.native',
      workspaceCode: owner + '.localAccess',
      viewCode: view,
      ownerSelector: { runtimeRoleCode: 'OWNER', publicationRole: publication },
      tabs: [],
    },
  };
  render(
    <QueryClientProvider client={createAxisQueryClient()}>
      <LocalAccessRoutePage
        accessToken="operator"
        sessionGeneration={3}
        bootstrap={bootstrap}
        runtime={runtime}
        navigation={navigation}
      />
    </QueryClientProvider>,
  );
}
it('refuses ambiguous Local receivers', () => {
  workspace('carbon', true);
  expect(screen.queryByText('Check current access')).toBeNull();
});
it.each(['carbon', 'material', 'wallet', 'reviews', 'feedback', 'delivery'] as const)(
  'checks, enables and withdraws %s access without creating business data',
  async (kind) => {
    const user = userEvent.setup();
    const wallet = kind === 'wallet';
    const expectedCode = 'operation-' + 'a'.repeat(64);
    let revision = 0;
    const audience = kind === 'reviews' || kind === 'feedback';
    const selection =
      wallet || audience ? null : kind === 'delivery' ? 'bot.reference' : 'qualified';
    const path = audience
      ? '/engagementApi/v0/administration/' + kind + '/public'
      : kind === 'delivery'
        ? '/commsApi/v0/administration/delivery/telegram'
        : wallet
          ? '/loyaltyApi/v0/admin/test-credit-access/provision/retail/rewards/points'
          : '/wasteApi/v0/waste/simulation-access/' + kind + '/simulate';
    vi.stubGlobal(
      'fetch',
      vi.fn((url: URL, init: RequestInit) => {
        expect(url.origin).toBe('https://chosen.test');
        expect(url.pathname).toBe(path);
        expect(new Headers(init.headers).get('Authorization')).toBe('Bearer operator');
        if (init.method === 'POST') {
          if (typeof init.body !== 'string') throw Error('Expected JSON');
          expect(JSON.parse(init.body)).toEqual({
            reason: 'Reviewed',
            enabled: !revision,
            expectedCode,
            expectedRevision: revision,
            ...(selection ? { selection } : {}),
          });
          revision++;
        }
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: {
                canChange: true,
                enabled: revision === 1,
                revision,
                enterpriseCode: wallet ? 'retail' : runtime.enterpriseCode,
                selection: kind === 'delivery' && !revision ? null : selection,
                ...(kind === 'delivery' && {
                  delivery: {
                    inherited: revision === 0,
                    transport:
                      revision === 0
                        ? 'UNSELECTED'
                        : revision === 1
                          ? 'SELECTED'
                          : 'DISABLED',
                  },
                }),
                expectedCode,
              },
            }),
          ),
        );
      }),
    );
    workspace(kind);
    if (wallet) {
      await user.type(screen.getByLabelText('Receiving Enterprise'), 'retail');
      await user.type(screen.getByLabelText('Program code'), 'rewards');
      await user.type(screen.getByLabelText('Reward type'), 'points');
    }
    await user.click(screen.getByText('Check current access'));
    if (kind === 'delivery')
      await user.type(
        await screen.findByLabelText('Credential reference'),
        'bot.reference',
      );
    for (const label of ['Enable access', 'Withdraw access']) {
      await user.type(await screen.findByLabelText('Reason for change'), 'Reviewed');
      await user.click(await screen.findByText(label));
    }
    await screen.findByText('Enable access');
    expect(revision).toBe(2);
  },
);

it('shows receiver status without granting controls to a reader', async () => {
  const user = userEvent.setup();
  const read = vi.fn().mockResolvedValue(
    new Response(
      JSON.stringify({
        data: {
          enterpriseCode: runtime.enterpriseCode,
          expectedCode: 'operation-' + 'c'.repeat(64),
          enabled: false,
          revision: 0,
          selection: null,
          delivery: { inherited: true, transport: 'DISABLED' },
          canChange: false,
        },
      }),
    ),
  );
  vi.stubGlobal('fetch', read);
  workspace('delivery');
  await user.click(screen.getByText('Check current access'));
  await screen.findByText(/Inherited from deployment.*Delivery disabled/);
  expect(screen.queryByLabelText('Credential reference')).toBeNull();
  expect(screen.queryByLabelText('Reason for change')).toBeNull();
  expect(screen.queryByText('Enable access')).toBeNull();
  expect(read).toHaveBeenCalledTimes(1);
});

it.each(['reviews', 'feedback'] as const)(
  'limits %s actions to the Enterprise when the owner returns participation',
  async (kind) => {
    const user = userEvent.setup();
    const read = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            enterpriseCode: runtime.enterpriseCode,
            canChange: true,
            participation: true,
            enabled: true,
            expectedCode: 'operation-' + 'a'.repeat(64),
            revision: 0,
            selection: null,
          },
        }),
      ),
    );
    vi.stubGlobal('fetch', read);
    workspace(kind);
    await user.click(screen.getByText('Check current access'));
    await screen.findByText('Pause for this Enterprise');
    expect(screen.queryByText('Withdraw access')).toBeNull();
    read.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            enterpriseCode: runtime.enterpriseCode,
            canChange: false,
            participation: true,
            enabled: false,
            expectedCode: 'operation-' + 'b'.repeat(64),
            revision: 0,
            selection: null,
          },
        }),
      ),
    );
    await user.click(screen.getByText('Check current access'));
    await screen.findByText(/while shared access is off/);
    expect(screen.queryByText('Resume for this Enterprise')).toBeNull();
    expect(screen.queryByText('Enable access')).toBeNull();
  },
);

it.each(['carbon', 'material'] as const)(
  'reads %s qualifications without editor fields',
  async (kind) => {
    const user = userEvent.setup();
    const read = vi.fn().mockImplementation(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            data: {
              enterpriseCode: runtime.enterpriseCode,
              canChange: false,
              enabled: false,
              selection: 'qualified',
            },
          }),
        ),
      ),
    );
    vi.stubGlobal('fetch', read);
    workspace(kind);
    await user.click(screen.getByText('Check current access'));
    await screen.findByText(/Qualification qualified/);
    await user.click(screen.getByLabelText('Operation'));
    await user.click(
      await screen.findByRole('option', { name: 'Use simulated evidence' }),
    );
    expect(screen.queryByText(/Qualification qualified/)).toBeNull();
    await user.click(screen.getByText('Check current access'));
    await screen.findByText(/Qualification qualified/);
    expect(screen.queryByLabelText('Reason for change')).toBeNull();
    expect(screen.queryByText('Enable access')).toBeNull();
    expect(read).toHaveBeenCalledTimes(2);
  },
);

it.each(['Telegram', 'Employee email'])(
  'shows inherited %s selection without recording a decision',
  async (channel) => {
    const user = userEvent.setup();
    const telegram = channel === 'Telegram';
    const read = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          data: {
            enterpriseCode: runtime.enterpriseCode,
            expectedCode: 'operation-' + 'c'.repeat(64),
            enabled: false,
            revision: 0,
            selection: telegram ? 'reviewedSlot' : 'employeeMail',
            canChange: true,
            delivery: { inherited: true, transport: 'SELECTED' },
          },
        }),
      ),
    );
    vi.stubGlobal('fetch', read);
    workspace('delivery');
    if (!telegram) {
      await user.click(screen.getByRole('combobox', { name: 'Operation' }));
      await user.click(await screen.findByRole('option', { name: channel }));
    }
    await user.click(screen.getByText('Check current access'));
    await screen.findByText(/Inherited from deployment.*Provider selected/);
    if (telegram) expect(screen.getByDisplayValue('reviewedSlot')).toBeTruthy();
    else expect(screen.queryByLabelText('Credential reference')).toBeNull();
    expect(screen.getByText('Record approval').hasAttribute('disabled')).toBe(true);
    expect(read).toHaveBeenCalledTimes(1);
  },
);
