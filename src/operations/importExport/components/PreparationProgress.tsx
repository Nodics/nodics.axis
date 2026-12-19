import { Box, Typography } from '@mui/material';
import type {
  DataReleaseExecution,
  PreparationStepStatus,
} from '../api/dataReleaseContracts';
import { useAxisLocalization } from '../../../localization/AxisLocalizationContext';

/** Displays only the ordered owner projection. A running intent can still have an unknown outcome. */
export function PreparationProgress({
  execution,
}: {
  readonly execution: DataReleaseExecution;
}) {
  const { format } = useAxisLocalization();
  const labels: Record<PreparationStepStatus, string> = {
    COMPLETED: format('backoffice.ui.preparation-completed', 'Completed'),
    SKIPPED: format('backoffice.ui.preparation-kept', 'Already current'),
    PENDING: format('backoffice.ui.preparation-waiting', 'Not started'),
    RUNNING:
      execution.status === 'UNCERTAIN'
        ? format('backoffice.ui.preparation-unconfirmed', 'Outcome unconfirmed')
        : format('backoffice.ui.preparation-awaiting', 'Awaiting confirmation'),
  };
  return (
    <Box component="ol" sx={{ my: 1, pl: 3, overflowWrap: 'anywhere' }}>
      {execution.releaseCodes.map((code, index) => {
        const state = execution.stepStates?.[index];
        return (
          <li key={code}>
            <Typography variant="body2">
              {code} · {execution.expectedReleases[code]}
              {state ? ' · ' + labels[state] : ''}
            </Typography>
          </li>
        );
      })}
    </Box>
  );
}
