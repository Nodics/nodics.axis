import { describe, expect, it, vi } from 'vitest';

import {
  initiateAxisInitialization,
  loadAxisInitializationStatus,
  AxisInitializationUnavailableError,
} from '../../src/initialization/axisInitializationClient';

const status = {
  code: 'SUC_BOF_00017',
  data: {
    baselineCode: 'axis',
    releaseCode: 'axis:axisBaseline',
    releaseVersion: '0.0.0',
    releaseStatus: 'CURRENT',
    readiness: 'PUBLICATION_PENDING',
    publication: {
      code: 'cmsBaseline_axis_1_0_0',
      state: 'PENDING_APPROVAL',
      revision: 2,
      workflowRef: 'workflow-1',
    },
    review: {
      title: 'Publish Axis',
      summary: 'Review Axis.',
      sourceRole: 'WCMS_STAGED',
      targetRole: 'WCMS_ONLINE',
      siteCode: 'axisCmsSite',
      catalogCode: 'axisContentCatalog',
      impactMessage: 'Axis becomes Online.',
      rollbackMessage: 'Restore the previous release when available.',
      releaseChecksum: 'checksum-1',
      publicationCode: 'cmsBaseline_axis_1_0_0',
      workflowRef: 'workflow-1',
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
      ],
      postPublicationCapabilities: [
        { title: 'Open Axis', description: 'Use the managed workspace.' },
      ],
    },
  },
};

describe('Axis initialization client', () => {
  it('does not present a failed command as progress or resubmit it', async () => {
    const transport = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(JSON.stringify({ ...status, success: false })));
    await expect(
      initiateAxisInitialization('http://platform.local', 'token', 1000, transport),
    ).rejects.toThrow('could not be confirmed');
    expect(transport).toHaveBeenCalledTimes(1);
  });

  it('classifies only transient status reads for automatic recovery', async () => {
    for (const statusCode of [408, 429, 502, 503, 504]) {
      const transport = vi
        .fn<typeof fetch>()
        .mockImplementation(() =>
          Promise.resolve(new Response(null, { status: statusCode })),
        );
      await expect(
        loadAxisInitializationStatus('http://platform.local', 'token', 1000, transport),
      ).rejects.toBeInstanceOf(AxisInitializationUnavailableError);
      await expect(
        initiateAxisInitialization('http://platform.local', 'token', 1000, transport),
      ).rejects.not.toBeInstanceOf(AxisInitializationUnavailableError);
    }
    for (const statusCode of [400, 401, 403, 409]) {
      const transport = vi
        .fn<typeof fetch>()
        .mockResolvedValue(new Response(null, { status: statusCode }));
      await expect(
        loadAxisInitializationStatus('http://platform.local', 'token', 1000, transport),
      ).rejects.not.toBeInstanceOf(AxisInitializationUnavailableError);
    }
  });
  it('reads readiness only from the secured Platform endpoint', async () => {
    const fetchImplementation = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(JSON.stringify(status), { status: 200 }));
    const result = await loadAxisInitializationStatus(
      'http://platform.local',
      'employee-token',
      1_000,
      fetchImplementation,
    );
    expect(result.readiness).toBe('PUBLICATION_PENDING');
    expect(result.review?.releaseChecksum).toBe('checksum-1');
    expect(result.review?.entities[0]?.added).toBe(10);
    const [url, init] = fetchImplementation.mock.calls[0] ?? [];
    expect(
      url instanceof URL ? url.href : typeof url === 'string' ? url : url?.url,
    ).toBe('http://platform.local/nodics/backoffice/v0/axis/initialization');
    expect(init).toMatchObject({ method: 'GET', credentials: 'omit' });
    expect(new Headers(init?.headers).get('Authorization')).toBe(
      'Bearer employee-token',
    );
  });

  it.each([2, 3])(
    'keeps Process diagnostics only for the exact pending revision (%i)',
    async (revision) => {
      const publication = status.data.publication;
      const approvalDiagnostic = {
        source: 'PUBLICATION_APPROVAL',
        owner: 'PROCESS',
        status: 'TASK_REFERENCE_MISSING',
        message: 'Task missing.',
        suggestedAction: 'Reconcile approval.',
        publicationRevision: revision,
        publicationCode: publication.code,
        workflowRef: publication.workflowRef,
      };
      const body = {
        data: { ...status.data, publication: { ...publication, approvalDiagnostic } },
      };
      const transport = vi
        .fn<typeof fetch>()
        .mockResolvedValue(new Response(JSON.stringify(body)));
      const result = await loadAxisInitializationStatus(
        'http://platform.local',
        'token',
        1000,
        transport,
      );
      if (revision === publication.revision)
        expect(result.publication?.approvalDiagnostic?.status).toBe(
          'TASK_REFERENCE_MISSING',
        );
      else expect(result.publication?.approvalDiagnostic).toBeUndefined();
    },
  );

  it('initiates through Platform without accepting a release, runtime, or approval choice', async () => {
    const fetchImplementation = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(JSON.stringify(status), { status: 200 }));
    await initiateAxisInitialization(
      'http://platform.local',
      'employee-token',
      1_000,
      fetchImplementation,
    );
    const [url, init] = fetchImplementation.mock.calls[0] ?? [];
    expect(
      url instanceof URL ? url.href : typeof url === 'string' ? url : url?.url,
    ).toBe('http://platform.local/nodics/backoffice/v0/axis/initialization/initiate');
    expect(typeof init?.body).toBe('string');
    expect(JSON.parse(typeof init?.body === 'string' ? init.body : '{}')).toEqual({
      reason: 'Initialize the Axis CMS baseline',
    });
  });

  it('accepts an import-in-progress readiness state from the backend', async () => {
    const fetchImplementation = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          ...status,
          data: { ...status.data, readiness: 'IMPORTING', releaseStatus: 'RUNNING' },
        }),
        { status: 200 },
      ),
    );
    await expect(
      loadAxisInitializationStatus(
        'http://platform.local',
        'employee-token',
        1_000,
        fetchImplementation,
      ),
    ).resolves.toMatchObject({ readiness: 'IMPORTING', releaseStatus: 'RUNNING' });
  });

  it('retains owner diagnostics while giving the operator a safe next action', async () => {
    const fetchImplementation = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          code: 'ERR_BOF_00085',
          message: 'Axis initialization target failed for baseline axis',
        }),
        { status: 409 },
      ),
    );
    await expect(
      initiateAxisInitialization(
        'http://platform.local',
        'employee-token',
        1_000,
        fetchImplementation,
      ),
    ).rejects.toMatchObject({
      message:
        'The setup result could not be confirmed. Refresh the status and follow any approval requirements shown before trying again.',
      cause: {
        message:
          'Axis initialization returned HTTP 409: Axis initialization target failed for baseline axis',
      },
    });
  });

  it('fails closed on an unknown readiness state', async () => {
    const fetchImplementation = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          ...status,
          data: { ...status.data, readiness: 'AUTO_APPROVED' },
        }),
        { status: 200 },
      ),
    );
    await expect(
      loadAxisInitializationStatus(
        'http://platform.local',
        'employee-token',
        1_000,
        fetchImplementation,
      ),
    ).rejects.toThrow('incompatible');
  });
});
