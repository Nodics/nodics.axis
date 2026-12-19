/**
 * @module axis/test/operations/OwnerReviewPage
 * @owner backoffice
 * @description Prove receiver isolation, human confirmation and no repeat after uncertainty.
 * @layer test
 * @override Preserve original operator generation and the registered owner.
 */
import type { ComponentProps } from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { OwnerReviewPage } from '../../src/operations/ownerReview/OwnerReviewPage';
const invoke = vi.hoisted(() => vi.fn());
vi.mock('../../src/operations/shared/operationalOwnerClient', () => ({
  invokeOperationalOwner: invoke,
}));
vi.mock('../../src/app/help/WorkspaceHelp', () => ({
  WorkspaceHeading: ({ title }: { title: string }) => <h1>{title}</h1>,
}));
type Props = ComponentProps<typeof OwnerReviewPage>;
function view(
  generation = 1,
  duplicate = false,
  publicationRole = 'OPERATIONAL',
  owner = 'order',
  code = 'refund',
) {
  const api = owner === 'commsSchema' ? 'commsApi' : owner;
  const runtimeRoleCode = api === 'commsApi' ? 'PROCESS' : 'COMMERCE';
  const ownerSelector = { runtimeRoleCode, publicationRole };
  const receiver = {
    moduleName: api,
    instanceId: 'instance',
    endpoint: 'https://local.example/order',
    state: 'UP',
    runtimeRole: { code: runtimeRoleCode, publication: publicationRole },
  };
  const props = {
    accessToken: 'session',
    sessionGeneration: generation,
    runtime: { enterpriseCode: 'shop', projectCode: 'project' },
    bootstrap: {
      tenantCode: 'one',
      moduleConnections: { [api]: duplicate ? [receiver, receiver] : [receiver] },
    },
    navigation: {
      moduleName: owner,
      label: 'Refunds',
      featureState: 'ACTIVE',
      availability: 'UP',
      backendWorkspace: {
        ownerSelector,
        renderer: 'axis.workspace.native',
        workspaceCode: owner + '.review.' + code,
        viewCode: code,
      },
    },
  };
  return <OwnerReviewPage {...(props as unknown as Props)} />;
}
afterEach(() => {
  cleanup();
  invoke.mockReset();
});
it('denies an ambiguous receiver or staged refund workspace', () => {
  const tree = render(view(1, true));
  expect(screen.queryByText('Inspect')).toBeNull();
  tree.rerender(view(1, false, 'STAGED'));
  expect(screen.queryByText('Inspect')).toBeNull();
  expect(invoke).not.toHaveBeenCalled();
});
async function review() {
  invoke
    .mockResolvedValueOnce({ details: { Store: 'shop' } })
    .mockResolvedValueOnce({ details: { Store: 'shop' }, preview: 'a'.repeat(64) });
  fireEvent.change(screen.getByRole('textbox', { name: /Store code/ }), {
    target: { value: 'shop' },
  });
  fireEvent.change(screen.getByRole('textbox', { name: /Application code/ }), {
    target: { value: 'app' },
  });
  fireEvent.click(screen.getByText('Inspect'));
  fireEvent.click(await screen.findByText('Review — Allow'));
  return screen.findByText('Confirm change');
}
it('discards an outstanding confirmation when the operator changes', async () => {
  const tree = render(view());
  await review();
  tree.rerender(view(2));
  expect(screen.queryByText('Confirm change')).toBeNull();
  expect(invoke).toHaveBeenCalledTimes(2);
});
it('confirms only the reviewed scope and requires inspection after uncertainty', async () => {
  render(view());
  const confirm = await review();
  invoke.mockRejectedValueOnce(new Error('unconfirmed'));
  fireEvent.click(confirm);
  await screen.findByText(/change is unconfirmed/);
  expect(invoke).toHaveBeenCalledTimes(3);
  expect(invoke).toHaveBeenLastCalledWith(
    expect.objectContaining({
      ownerSelector: { runtimeRoleCode: 'COMMERCE', publicationRole: 'OPERATIONAL' },
    }),
    'order',
    '/administration/review/refund',
    {
      action: 'enable',
      storeCode: 'shop',
      applicationCode: 'app',
      physical: false,
      preview: 'a'.repeat(64),
    },
    'POST',
  );
  expect(screen.queryByText('Confirm change')).toBeNull();
  expect(screen.queryByText('Review — Allow')).toBeNull();
});

it('discovers a choice before reviewing its exact Process channel', async () => {
  render(view(1, false, 'OPERATIONAL', 'commsSchema', 'templates'));
  invoke.mockResolvedValueOnce({
    details: { Available: '1' },
    choices: [{ value: 'A/IN_APP', label: 'Outcome' }],
  });
  fireEvent.click(screen.getByText('Inspect'));
  fireEvent.mouseDown(await screen.findByRole('combobox'));
  fireEvent.click(await screen.findByRole('option', { name: 'Outcome' }));
  invoke.mockResolvedValueOnce({ details: { Status: 'Inactive' } });
  fireEvent.click(screen.getByText('Inspect'));
  await screen.findByText('Inactive');
  expect(invoke.mock.calls[1]?.slice(1, 4)).toEqual([
    'commsApi',
    '/administration/review/templates',
    { action: 'inspect', selection: 'A/IN_APP' },
  ]);
});

it('sends only the selected Store, promise and owner-supplied return choices', async () => {
  render(view(1, false, 'OPERATIONAL', 'fulfillmentCore', 'delivery'));
  const choice = { value: 'COLLECT', label: 'Collect' };
  fireEvent.change(screen.getByRole('textbox', { name: /Store code/ }), {
    target: { value: 'shop' },
  });
  invoke.mockResolvedValue({ details: { Store: 'shop' }, choices: [choice] });
  fireEvent.click(screen.getByText('Inspect'));
  fireEvent.click(await screen.findByRole('checkbox', { name: 'Collect' }));
  fireEvent.change(screen.getByRole('textbox', { name: /Delivery promise/ }), {
    target: { value: 'Tomorrow' },
  });
  fireEvent.click(screen.getByText('Inspect'));
  fireEvent.click(await screen.findByText(/Review — Save terms/));
  expect(invoke.mock.calls[2]?.[3]).toEqual({
    action: 'enable',
    storeCode: 'shop',
    promise: 'Tomorrow',
    returns: ['COLLECT'],
  });
});
