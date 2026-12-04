import { useQuery } from '@tanstack/react-query';

import type { AxisLocalizationState } from '../localization/localizationContracts';
import type { AxisRuntimeConfig } from '../runtime/runtimeConfig';
import {
  loadRegistrationWorkspace,
  type AccountAccessJourney,
} from '../operations/enterprise/registration/registrationClient';

/** Existing Axis route; an entry never accepts a caller-supplied destination. */
export const INVITED_EMPLOYEE_REGISTRATION_ROUTE = '/enterprise-access/register';

export const EMPLOYEE_RECOVERY_ROUTE = '/forgot-password';

/** Keep the admitted Profile title when a release has no exact source for this journey. */
export function employeeAccessEntryTitle(
  journey: AccountAccessJourney,
  label: string,
  format: AxisLocalizationState['format'],
): string {
  const key =
    journey === 'registration'
      ? 'common.authentication.join-enterprise'
      : 'profile.employee-recovery.title';
  return format(`${key}.source`, '') === label ? format(key, label) : label;
}

export interface InvitedEmployeeRegistrationEntry {
  readonly label: string;
}

/**
 * Public sign-in observes Profile's admitted workspace for its entry copy only.
 * A published availability flag grants nothing: current owner discovery may deny.
 * Keep the project public enterprise, retire replaced scopes, and issue no command.
 */
export function usePublicEmployeeAccessEntry({
  runtime,
  profileBaseUrl,
  available,
  enabled,
  scope,
  journey = 'registration',
}: {
  readonly journey?: AccountAccessJourney;
  readonly runtime: AxisRuntimeConfig;
  readonly profileBaseUrl: string | undefined;
  readonly available: boolean;
  readonly enabled: boolean;
  readonly scope: string;
}): InvitedEmployeeRegistrationEntry | undefined {
  const admitted = available && enabled && Boolean(profileBaseUrl);
  const query = useQuery({
    queryKey: [
      'public-employee-access-entry',
      journey,
      runtime.projectCode,
      runtime.enterpriseCode,
      profileBaseUrl,
      scope,
      admitted,
    ],
    enabled: admitted,
    retry: false,
    gcTime: 0,
    staleTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    queryFn: async ({ signal }) => {
      if (!profileBaseUrl) throw new Error('Profile is unavailable');
      const workspace = await loadRegistrationWorkspace(
        runtime,
        profileBaseUrl,
        signal,
        journey,
      );
      return Object.freeze({ label: workspace.presentation.title });
    },
  });
  return admitted && query.isSuccess && !query.isFetching ? query.data : undefined;
}
