import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { AxisInitializationWorkspace } from '../../src/initialization/AxisInitializationWorkspace';
import { BundledLoginPage } from '../../src/initialization/BundledLoginPage';

describe('bundled Axis initialization experience', () => {
  it('renders neutral read-only connecting copy until the baseline status is actually known', async () => {
    const actions = {
      onApprove: vi.fn(),
      onInitiate: vi.fn(),
      onRefresh: vi.fn(),
      onLogout: vi.fn(),
    };
    const view = render(
      <AxisInitializationWorkspace
        approvalEligibility={{
          eligible: true,
          message: 'Process confirmed eligibility',
        }}
        {...actions}
        busy={false}
        reconnecting
        statusUnavailable
        error="Setup services are still connecting. Status will refresh automatically."
      />,
    );
    expect(
      screen.getByRole('heading', { level: 1, name: 'Connecting to your workspace' }),
    ).toBeVisible();
    expect(
      screen.getByText('Checking the availability of your managed workspace.'),
    ).toBeVisible();
    expect(screen.getByRole('status')).toHaveTextContent(
      'Status will refresh automatically.',
    );
    expect(screen.queryByText('First-run setup')).not.toBeInTheDocument();
    expect(
      screen.queryByText(/baseline is approved and Online/),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Initialize and submit' }),
    ).not.toBeInTheDocument();
    expect(actions.onInitiate).not.toHaveBeenCalled();
    expect(actions.onApprove).not.toHaveBeenCalled();
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: 'Refresh status' }));
    expect(actions.onRefresh).toHaveBeenCalledOnce();
    view.rerender(
      <AxisInitializationWorkspace
        approvalEligibility={{
          eligible: true,
          message: 'Process confirmed eligibility',
        }}
        {...actions}
        busy
        statusUnavailable
      />,
    );
    expect(
      screen.getByRole('heading', { level: 1, name: 'Checking your workspace' }),
    ).toBeVisible();
    expect(screen.queryByText('First-run setup')).not.toBeInTheDocument();
    view.rerender(
      <AxisInitializationWorkspace
        approvalEligibility={{
          eligible: true,
          message: 'Process confirmed eligibility',
        }}
        {...actions}
        busy={false}
        status={{
          baselineCode: 'axis',
          allowedActions: ['INITIALIZE'] as const,
          releaseCode: 'axis:axisBaseline',
          releaseVersion: '0.0.0',
          releaseStatus: 'NOT_INSTALLED',
          readiness: 'NOT_IMPORTED',
        }}
      />,
    );
    expect(
      screen.getByRole('heading', { level: 1, name: 'Initialize Axis' }),
    ).toBeVisible();
    expect(screen.getByText('First-run setup')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Initialize and submit' })).toBeEnabled();
    expect(actions.onInitiate).not.toHaveBeenCalled();
  });

  it('opens existing workflow recovery only while owner status is available', async () => {
    const onReviewWorkflow = vi.fn();
    const props = {
      busy: false,
      onApprove: vi.fn(),
      onInitiate: vi.fn(),
      onRefresh: vi.fn(),
      onLogout: vi.fn(),
      onReviewWorkflow,
      status: {
        baselineCode: 'axis',
        allowedActions: ['INITIALIZE'] as const,
        releaseCode: 'axis:axisBaseline',
        releaseVersion: '0.0.0',
        releaseStatus: 'CURRENT',
        readiness: 'PUBLICATION_PENDING',
        publication: {
          code: 'publication',
          state: 'PENDING_APPROVAL',
          revision: 2,
          workflowRef: 'existing-workflow',
        },
      },
    } as const;
    const view = render(
      <AxisInitializationWorkspace
        approvalEligibility={{
          eligible: true,
          message: 'Process confirmed eligibility',
        }}
        {...props}
      />,
    );
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: 'Review setup workflow' }));
    expect(onReviewWorkflow).toHaveBeenCalledOnce();
    view.rerender(
      <AxisInitializationWorkspace
        approvalEligibility={{
          eligible: true,
          message: 'Process confirmed eligibility',
        }}
        {...props}
        statusUnavailable
      />,
    );
    expect(
      screen.getByRole('button', { name: 'Review setup workflow' }),
    ).toBeDisabled();
    view.rerender(
      <AxisInitializationWorkspace
        approvalEligibility={{
          eligible: true,
          message: 'Process confirmed eligibility',
        }}
        {...props}
        onReviewWorkflow={undefined}
      />,
    );
    expect(screen.queryByRole('button', { name: 'Review setup workflow' })).toBeNull();
  });
  it('requires a fresh valid owner status before resuming a failed setup', () => {
    const actions = {
      onApprove: vi.fn(),
      onInitiate: vi.fn(),
      onRefresh: vi.fn(),
      onLogout: vi.fn(),
    };
    const status = {
      baselineCode: 'axis',
      allowedActions: ['INITIALIZE'] as const,
      releaseCode: 'axis:axisBaseline',
      releaseVersion: '0.0.0',
      releaseStatus: 'CURRENT',
      readiness: 'FAILED',
    } as const;
    const view = render(
      <AxisInitializationWorkspace
        approvalEligibility={{
          eligible: true,
          message: 'Process confirmed eligibility',
        }}
        {...actions}
        busy={false}
        status={status}
        statusUnavailable
      />,
    );
    expect(screen.queryByRole('button', { name: 'Resume setup' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Refresh status' })).toBeEnabled();
    view.rerender(
      <AxisInitializationWorkspace
        approvalEligibility={{
          eligible: true,
          message: 'Process confirmed eligibility',
        }}
        {...actions}
        busy={false}
        status={{ ...status, releaseStatus: 'INVALID_RELEASE' }}
      />,
    );
    expect(screen.queryByRole('button', { name: 'Resume setup' })).toBeNull();
    view.rerender(
      <AxisInitializationWorkspace
        approvalEligibility={{
          eligible: true,
          message: 'Process confirmed eligibility',
        }}
        {...actions}
        busy={false}
        status={status}
      />,
    );
    expect(screen.getByRole('button', { name: 'Resume setup' })).toBeEnabled();
    expect(actions.onInitiate).not.toHaveBeenCalled();
  });

  it('does not resubmit an existing pending publication even when readiness reports failure', () => {
    render(
      <AxisInitializationWorkspace
        approvalEligibility={{
          eligible: true,
          message: 'Process confirmed eligibility',
        }}
        busy={false}
        onApprove={vi.fn()}
        onInitiate={vi.fn()}
        onRefresh={vi.fn()}
        onLogout={vi.fn()}
        status={{
          baselineCode: 'axis',
          allowedActions: ['INITIALIZE'] as const,
          releaseCode: 'axis:axisBaseline',
          releaseVersion: '0.0.0',
          releaseStatus: 'CURRENT',
          readiness: 'FAILED',
          publication: {
            code: 'existing',
            state: 'PENDING_APPROVAL',
            revision: 2,
            workflowRef: 'original-task',
          },
        }}
      />,
    );
    expect(screen.queryByRole('button', { name: 'Resume setup' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Refresh status' })).toBeEnabled();
  });
  it('does not expose module selection during initialization, including while busy', () => {
    const props = {
      onApprove: vi.fn(),
      onInitiate: vi.fn(),
      onLogout: vi.fn(),
      onRefresh: vi.fn(),
    };
    const view = render(
      <AxisInitializationWorkspace
        approvalEligibility={{
          eligible: true,
          message: 'Process confirmed eligibility',
        }}
        {...props}
        busy={false}
      />,
    );
    expect(
      screen.queryByRole('button', { name: 'Prepare required modules' }),
    ).toBeNull();
    expect(screen.getByRole('button', { name: 'Refresh status' })).toBeEnabled();
    view.rerender(
      <AxisInitializationWorkspace
        approvalEligibility={{
          eligible: true,
          message: 'Process confirmed eligibility',
        }}
        {...props}
        busy
      />,
    );
    expect(
      screen.queryByRole('button', { name: 'Prepare required modules' }),
    ).toBeNull();
  });
  it('authenticates through the supplied existing Profile action without storing credentials', async () => {
    const user = userEvent.setup();
    const onLogin = vi.fn();
    render(<BundledLoginPage onLogin={onLogin} />);
    await user.type(screen.getByLabelText(/Login ID/), 'admin');
    await user.type(screen.getByLabelText(/Password/), 'secret');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(onLogin).toHaveBeenCalledWith('admin', 'secret');
    expect(window.localStorage).toHaveLength(0);
  });

  it('offers initiation only before submission and exposes refresh while approval is pending', async () => {
    const user = userEvent.setup();
    const onInitiate = vi.fn();
    const onRefresh = vi.fn();
    const onApprove = vi.fn();
    const base = {
      baselineCode: 'axis',
      allowedActions: ['INITIALIZE'] as const,
      releaseCode: 'axis:axisBaseline',
      releaseVersion: '0.0.0',
      releaseStatus: 'CURRENT',
    } as const;
    const view = render(
      <AxisInitializationWorkspace
        approvalEligibility={{
          eligible: true,
          message: 'Process confirmed eligibility',
        }}
        busy={false}
        onApprove={onApprove}
        onInitiate={onInitiate}
        onLogout={vi.fn()}
        onRefresh={onRefresh}
        status={{ ...base, readiness: 'IMPORTED' }}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Submit for review' }));
    expect(onInitiate).toHaveBeenCalledOnce();
    view.rerender(
      <AxisInitializationWorkspace
        approvalEligibility={{
          eligible: true,
          message: 'Process confirmed eligibility',
        }}
        busy={false}
        onApprove={onApprove}
        onInitiate={onInitiate}
        onLogout={vi.fn()}
        onRefresh={onRefresh}
        status={{
          ...base,
          readiness: 'PUBLICATION_PENDING',
          publication: {
            code: 'publication',
            state: 'PENDING_APPROVAL',
            revision: 2,
            workflowRef: 'axis-approval-1',
          },
          review: {
            title: 'Publish the managed Nodics Axis workspace',
            summary: 'Review this immutable release before approval.',
            sourceRole: 'WCMS_STAGED',
            targetRole: 'WCMS_ONLINE',
            siteCode: 'axisCmsSite',
            catalogCode: 'axisContentCatalog',
            impactMessage: 'Axis will load its managed Online experience.',
            rollbackMessage:
              'The previous Online release can be restored when one exists.',
            releaseChecksum: 'axis-release-checksum',
            publicationCode: 'publication',
            workflowRef: 'axis-approval-1',
            requestedBy: 'admin',
            requestedAt: '2026-08-14T11:00:00.000Z',
            tenant: 'default',
            validation: { status: 'PASSED', warnings: [] },
            entities: [
              {
                type: 'page',
                label: 'Pages',
                total: 10,
                added: 10,
                updated: 0,
                unchanged: 0,
                removed: 0,
              },
              {
                type: 'component',
                label: 'Components',
                total: 28,
                added: 28,
                updated: 0,
                unchanged: 0,
                removed: 0,
              },
            ],
            postPublicationCapabilities: [
              {
                title: 'Open the full Axis workspace',
                description: 'Use authorized business modules.',
              },
              {
                title: 'Preview and publish later versions',
                description: 'Keep changes safely in Staged.',
              },
            ],
          },
        }}
      />,
    );
    expect(screen.queryByRole('button', { name: 'Initialize and submit' })).toBeNull();
    expect(screen.getByText(/governed Process approval/)).toBeVisible();
    expect(screen.getByText('38 records')).toBeVisible();
    const publicationSummary = screen.getByRole('button', {
      name: 'Expand publication review summary',
    });
    expect(publicationSummary).toHaveAttribute('aria-expanded', 'false');
    await user.click(publicationSummary);
    expect(screen.getByText(/After approval:/)).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Refresh status' }));
    expect(onRefresh).toHaveBeenCalledOnce();
    await user.click(
      screen.getByRole('button', { name: 'Review publication details' }),
    );
    expect(
      screen.getByRole('dialog', { name: 'Publish the managed Nodics Axis workspace' }),
    ).toBeVisible();
    await user.tab();
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
    expect(
      screen.getByRole('heading', { name: 'What you are approving' }),
    ).toBeVisible();
    expect(
      screen.getByText(/Immutable release checksum: axis-release-checksum/),
    ).toBeVisible();
    expect(screen.getByText('Workflow')).toBeVisible();
    expect(screen.getByText('axis-approval-1')).toBeVisible();
    expect(screen.getByText(/Submitted by admin/)).toBeVisible();
    expect(screen.getByText('Pages: 10')).toBeVisible();
    expect(
      screen.getByRole('heading', { name: 'What happens after approval' }),
    ).toBeVisible();
    expect(screen.getByRole('heading', { name: 'What you can do next' })).toBeVisible();
    expect(screen.getByText('Open the full Axis workspace')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Approve and publish' }));
    expect(onApprove).toHaveBeenCalledOnce();
  });

  it.each(['WORKFLOW_DEFINITION_MISSING', 'TASK_REFERENCE_MISSING'])(
    'offers explicit request recovery for %s',
    async (missing) => {
      const props = {
        busy: false,
        onApprove: vi.fn(),
        onInitiate: vi.fn(),
        onRefresh: vi.fn(),
        onLogout: vi.fn(),
      };
      const pending = (status: string) => ({
        baselineCode: 'axis',
        allowedActions: ['INITIALIZE'] as const,
        releaseCode: 'axis:axisBaseline',
        releaseVersion: '0.0.1',
        releaseStatus: 'CURRENT',
        readiness: 'PUBLICATION_PENDING' as const,
        publication: {
          code: 'axis-publication',
          state: 'PENDING_APPROVAL',
          revision: 3,
          workflowRef: 'axis-review',
          approvalDiagnostic: {
            status,
            message: status,
            suggestedAction: 'Check Process.',
          },
        },
      });
      const view = render(
        <AxisInitializationWorkspace
          approvalEligibility={{
            eligible: true,
            message: 'Process confirmed eligibility',
          }}
          {...props}
          status={pending(missing)}
        />,
      );
      expect(screen.getByText(new RegExp(missing))).toBeVisible();
      expect(screen.getByText(/Check Process/)).toBeVisible();
      expect(props.onInitiate).not.toHaveBeenCalled();
      const action =
        missing === 'WORKFLOW_DEFINITION_MISSING'
          ? 'Continue approval setup'
          : 'Retry approval request';
      if (missing === 'WORKFLOW_DEFINITION_MISSING')
        expect(
          screen.getByText(/must authorize the required workflow setup/),
        ).toBeVisible();
      await userEvent.setup().click(screen.getByRole('button', { name: action }));
      expect(props.onInitiate).toHaveBeenCalledOnce();
      expect(props.onApprove).not.toHaveBeenCalled();
      view.rerender(
        <AxisInitializationWorkspace
          approvalEligibility={{
            eligible: true,
            message: 'Process confirmed eligibility',
          }}
          {...props}
          status={pending('WAITING_REVIEWER')}
        />,
      );
      expect(
        screen.queryByRole('button', { name: 'Retry approval request' }),
      ).toBeNull();
    },
  );

  it('renders first-run setup as expandable guidance cards', async () => {
    const user = userEvent.setup();
    render(
      <AxisInitializationWorkspace
        approvalEligibility={{
          eligible: true,
          message: 'Process confirmed eligibility',
        }}
        busy={false}
        onApprove={vi.fn()}
        onInitiate={vi.fn()}
        onLogout={vi.fn()}
        onRefresh={vi.fn()}
        status={{
          baselineCode: 'axis',
          allowedActions: ['INITIALIZE'] as const,
          releaseCode: 'axis:axisBaseline',
          releaseVersion: '0.0.0',
          releaseStatus: 'NOT_INSTALLED',
          readiness: 'NOT_IMPORTED',
        }}
      />,
    );

    expect(screen.getByText('First-run setup')).toBeVisible();
    expect(screen.getByText('5 steps')).toBeVisible();
    expect(screen.queryByText('Temporary recovery login')).toBeNull();
    expect(
      screen.queryByText(/Use the temporary recovery login only until/),
    ).toBeNull();

    const firstRunSetup = screen.getByRole('button', {
      name: 'Expand First-run setup',
    });
    expect(firstRunSetup).toHaveAttribute('aria-expanded', 'false');
    await user.click(firstRunSetup);

    expect(screen.getByText('Temporary recovery login')).toBeVisible();
    expect(firstRunSetup).toHaveAttribute('aria-expanded', 'true');

    const bootstrapStep = screen.getByRole('button', {
      name: 'Expand setup step 1 Bootstrap access',
    });
    expect(bootstrapStep).toHaveAttribute('aria-expanded', 'false');

    await user.click(bootstrapStep);

    expect(
      screen.getByText(/Use the temporary recovery login only until/),
    ).toBeVisible();
    expect(bootstrapStep).toHaveAttribute('aria-expanded', 'true');

    await user.click(bootstrapStep);

    expect(
      screen.queryByText(/Use the temporary recovery login only until/),
    ).toBeNull();
    expect(bootstrapStep).toHaveAttribute('aria-expanded', 'false');
  });

  it('shows import progress without offering duplicate initialization', () => {
    render(
      <AxisInitializationWorkspace
        approvalEligibility={{
          eligible: true,
          message: 'Process confirmed eligibility',
        }}
        busy={false}
        onApprove={vi.fn()}
        onInitiate={vi.fn()}
        onLogout={vi.fn()}
        onRefresh={vi.fn()}
        status={{
          baselineCode: 'axis',
          allowedActions: ['INITIALIZE'] as const,
          releaseCode: 'axis:axisBaseline',
          releaseVersion: '0.0.0',
          releaseStatus: 'RUNNING',
          readiness: 'IMPORTING',
        }}
      />,
    );
    expect(screen.getByText('Import in progress')).toBeVisible();
    expect(screen.getByText(/importing the baseline into Staged/)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Initialize and submit' })).toBeNull();
  });

  it('fails closed when the authoritative review is missing or does not match the workflow', () => {
    render(
      <AxisInitializationWorkspace
        approvalEligibility={{
          eligible: true,
          message: 'Process confirmed eligibility',
        }}
        busy={false}
        onApprove={vi.fn()}
        onInitiate={vi.fn()}
        onLogout={vi.fn()}
        onRefresh={vi.fn()}
        status={{
          baselineCode: 'axis',
          allowedActions: ['INITIALIZE'] as const,
          releaseCode: 'axis:axisBaseline',
          releaseVersion: '0.0.0',
          releaseStatus: 'CURRENT',
          readiness: 'PUBLICATION_PENDING',
          publication: {
            code: 'publication',
            state: 'PENDING_APPROVAL',
            revision: 2,
            workflowRef: 'workflow-1',
          },
        }}
      />,
    );
    expect(screen.getByText(/Approval is unavailable/)).toBeVisible();
    expect(
      screen.queryByRole('button', { name: 'Review publication details' }),
    ).toBeNull();
  });
});

it('keeps inspection available while revoked or absent actor rights disable every mutation', async () => {
  const actions = {
    onInitiate: vi.fn(),
    onApprove: vi.fn(),
    onRefresh: vi.fn(),
    onLogout: vi.fn(),
  };
  const baseline = {
    baselineCode: 'axis',
    releaseCode: 'axis:axisBaseline',
    releaseVersion: '1.0.0',
    releaseStatus: 'CURRENT',
  };
  const view = render(
    <AxisInitializationWorkspace
      {...actions}
      busy={false}
      status={{ ...baseline, readiness: 'NOT_IMPORTED' }}
    />,
  );
  expect(screen.queryByRole('button', { name: 'Initialize and submit' })).toBeNull();
  const pending = {
    ...baseline,
    readiness: 'PUBLICATION_PENDING' as const,
    publication: {
      code: 'exact',
      revision: 2,
      state: 'PENDING_APPROVAL',
      workflowRef: 'review',
    },
    review: {
      title: 'Exact review',
      summary: 'Frozen baseline',
      sourceRole: 'STAGED',
      targetRole: 'ONLINE',
      siteCode: 'axis',
      catalogCode: 'axis',
      impactMessage: 'Activate this reviewed version',
      rollbackMessage: 'Restore previous version',
      releaseChecksum: 'hash',
      publicationCode: 'exact',
      workflowRef: 'review',
      validation: { status: 'PASSED', warnings: [] },
      entities: [],
      postPublicationCapabilities: [],
    },
  };
  view.rerender(
    <AxisInitializationWorkspace
      {...actions}
      busy={false}
      status={pending}
      approvalEligibility={{ eligible: true, message: 'Process confirmed' }}
    />,
  );
  await userEvent
    .setup()
    .click(screen.getByRole('button', { name: 'Review publication details' }));
  expect(screen.getByRole('button', { name: 'Approve and publish' })).toBeEnabled();
  view.rerender(
    <AxisInitializationWorkspace
      {...actions}
      busy={false}
      status={pending}
      approvalEligibility={{
        eligible: false,
        message: 'Your current role cannot approve this task',
      }}
    />,
  );
  expect(screen.getByRole('button', { name: 'Approve and publish' })).toBeDisabled();
  expect(screen.getByRole('status')).toHaveTextContent(
    'Your current role cannot approve',
  );
  await userEvent.setup().keyboard('{Enter}');
  expect(actions.onApprove).not.toHaveBeenCalled();
  expect(screen.getByText(/Immutable release checksum: hash/)).toBeVisible();
});
