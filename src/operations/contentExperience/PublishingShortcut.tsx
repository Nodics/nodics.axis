import { Button, type ButtonProps } from '@mui/material';
import { Link as RouterLink } from 'react-router';
import type { AxisAuthenticatedBootstrap } from '../../bootstrap/publicBootstrap';
import { publishingDestination } from './publicationInspectionNavigation';

/** Keep unavailable actions out of the link and keyboard navigation trees. */
export function PublishingShortcut({
  bootstrap,
  to,
  ...props
}: Pick<ButtonProps, 'size' | 'variant' | 'children'> & {
  readonly bootstrap: AxisAuthenticatedBootstrap;
  readonly to: string;
}) {
  return publishingDestination(bootstrap, to) ? (
    <Button component={RouterLink} to={to} {...props} />
  ) : (
    <Button disabled {...props} />
  );
}
