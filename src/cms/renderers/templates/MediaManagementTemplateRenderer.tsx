import type { ReactNode } from 'react';

import type { CmsPageContract } from '../../cmsContract';

export interface MediaManagementTemplateSlots {
  readonly workspace: ReactNode;
}

interface MediaManagementTemplateRendererProps {
  readonly page: CmsPageContract;
  readonly slots: MediaManagementTemplateSlots;
}

/** Lay out the Media workspace using the resolved template slots. */
export function MediaManagementTemplateRenderer({
  slots,
}: MediaManagementTemplateRendererProps) {
  return <>{slots.workspace}</>;
}
