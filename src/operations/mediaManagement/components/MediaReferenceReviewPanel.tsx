import { useRef, useState } from 'react';
import { Alert, Button, Stack, TextField, Typography } from '@mui/material';
import type { AxisModuleConnection } from '../../../bootstrap/publicBootstrap';
import type { MediaStoragePolicyClientConfiguration } from '../api/mediaStoragePolicyClient';
import {
  commitMediaReferenceReview,
  readMediaReferenceReview,
  type MediaReferenceReview,
} from '../api/mediaImageIntakeClient';

/** One signed decision per review. Reopen the use after approval or an uncertain response. */
export function MediaReferenceReviewPanel(props: {
  connection: AxisModuleConnection;
  configuration: MediaStoragePolicyClientConfiguration;
  referenceCode: string;
  onChanged: () => void;
}) {
  const [review, setReview] = useState<MediaReferenceReview>();
  const [rights, setRights] = useState({
    sourceSystem: '',
    assetOwner: '',
    licenseType: '',
  });
  const [state, setState] = useState<
    'ready' | 'busy' | 'failed' | 'uncertain' | 'approved' | 'activated'
  >('ready');
  const pending = useRef(false);
  const act = async () => {
    if (pending.current) return;
    pending.current = true;
    setState('busy');
    try {
      if (!review) {
        setReview(
          await readMediaReferenceReview(
            props.connection,
            props.configuration,
            props.referenceCode,
          ),
        );
        setState('ready');
        return;
      }
      await commitMediaReferenceReview(
        props.connection,
        props.configuration,
        review,
        rights,
      );
      setReview(undefined);
      setState(review.decision === 'approve' ? 'approved' : 'activated');
      props.onChanged();
    } catch {
      setReview(undefined);
      setState(review ? 'uncertain' : 'failed');
    } finally {
      pending.current = false;
    }
  };
  const approve = review?.decision === 'approve';
  return (
    <Stack spacing={1.5}>
      <Typography variant="h6">Image use</Typography>
      {state === 'failed' && (
        <Alert severity="warning">
          This use is unavailable for review. Check your access and the current image.
        </Alert>
      )}
      {state === 'uncertain' && (
        <Alert severity="warning">
          Decision unconfirmed. Check the current use before trying again.
        </Alert>
      )}
      {state === 'approved' && (
        <Alert severity="success">
          Approved for this use only. Review again to activate it.
        </Alert>
      )}
      {state === 'activated' && <Alert severity="success">This use is active.</Alert>}
      {review && (
        <>
          <Typography sx={{ overflowWrap: 'anywhere' }}>
            Image {review.mediaCode} · Version {review.versionId} · {review.ownerModule}{' '}
            / {review.ownerSchema} / {review.targetCode}
          </Typography>
          <Typography variant="caption" sx={{ overflowWrap: 'anywhere' }}>
            SHA-256 {review.checksum}
          </Typography>
          {approve ? (
            <>
              <Typography>
                Confirm you have permission for this specific use. Approval leaves it
                inactive.
              </Typography>
              {(
                [
                  ['assetOwner', 'Rights holder'],
                  ['sourceSystem', 'Source'],
                  ['licenseType', 'Licence'],
                ] as const
              ).map(([key, label]) => (
                <TextField
                  key={key}
                  label={label}
                  value={rights[key]}
                  required
                  disabled={state === 'busy'}
                  onChange={(event) =>
                    setRights({ ...rights, [key]: event.target.value })
                  }
                />
              ))}
            </>
          ) : (
            <Typography>
              Activate the approved image only for the target shown above.
            </Typography>
          )}
        </>
      )}
      {state !== 'activated' && (
        <Button
          variant="outlined"
          onClick={() => void act()}
          disabled={
            state === 'busy' ||
            (approve &&
              Object.values(rights).some(
                (value) => !value.trim() || value.length > 160,
              ))
          }
        >
          {!review
            ? 'Review image use'
            : approve
              ? 'Approve this use'
              : 'Activate this use'}
        </Button>
      )}
    </Stack>
  );
}
