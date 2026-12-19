import { useEffect, useMemo, useState } from 'react';
import { Box } from '@mui/material';
import type { ApplicationVisual } from '../operations/setupAccelerators/api/applicationVisual';
import { loadApplicationArtwork } from '../operations/setupAccelerators/api/applicationArtworkClient';
import {
  selectModuleConnection,
  type AxisAuthenticatedBootstrap,
} from '../bootstrap/publicBootstrap';

export interface ApplicationArtworkContext {
  readonly bootstrap: AxisAuthenticatedBootstrap;
  readonly accessToken: string;
  readonly enterpriseCode: string;
  readonly timeoutMs: number;
}

/** Fixed-size owner-media preview; missing data never installs or publishes an application. */
export function ApplicationArtwork({
  visual,
  large = false,
  media,
}: {
  readonly visual?: ApplicationVisual | undefined;
  readonly large?: boolean;
  readonly media?: ApplicationArtworkContext | undefined;
}) {
  const connection =
    media &&
    visual &&
    selectModuleConnection(media.bootstrap, 'media', {
      runtimeRoleCode: visual.runtimeRole,
    });
  const accessToken = media?.accessToken;
  const enterpriseCode = media?.enterpriseCode;
  const timeoutMs = media?.timeoutMs;
  const mediaCode = visual?.mediaCode;
  const runtimeRole = visual?.runtimeRole;
  const alt = visual?.alt;
  const applicationActive = visual?.active === true;
  // Opaque identity retires a revoked URL even if the previous employee returns.
  const request = useMemo(() => {
    if (
      !applicationActive ||
      !connection ||
      !accessToken ||
      !enterpriseCode ||
      !timeoutMs ||
      !mediaCode ||
      !runtimeRole ||
      !alt
    )
      return;
    return {
      source: Symbol('application artwork'),
      connection,
      visual: { mediaCode, runtimeRole, alt, active: applicationActive },
      accessToken,
      enterpriseCode,
      timeoutMs,
    };
  }, [
    connection,
    mediaCode,
    runtimeRole,
    accessToken,
    enterpriseCode,
    applicationActive,
    timeoutMs,
    alt,
  ]);
  const [loaded, setLoaded] = useState<{ source: symbol; url: string }>();
  const [failedSource, setFailedSource] = useState<string>();
  useEffect(() => {
    if (!request) return;
    const { source, timeoutMs, connection, visual, accessToken, enterpriseCode } =
      request;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    let active = true;
    let objectUrl: string | undefined;
    void loadApplicationArtwork({
      connection,
      visual,
      accessToken,
      enterpriseCode,
      signal: controller.signal,
    })
      .then((blob) => {
        if (!active || controller.signal.aborted) return;
        objectUrl = URL.createObjectURL(blob);
        setLoaded({ source, url: objectUrl });
      })
      .catch(() => {
        /* Optional artwork remains a neutral placeholder. */
      })
      .finally(() => clearTimeout(timeout));
    return () => {
      active = false;
      controller.abort();
      clearTimeout(timeout);
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [request]);
  const imageUrl = loaded && loaded.source === request?.source ? loaded.url : undefined;
  const showImage = visual && imageUrl && failedSource !== imageUrl;
  return (
    <Box
      sx={{
        width: large ? '100%' : { xs: 88, sm: 120 },
        height: large ? 168 : { xs: 66, sm: 80 },
        flexShrink: 0,
        position: 'relative',
        overflow: 'hidden',
        borderRadius: '6px',
        bgcolor: 'action.hover',
        display: 'grid',
        placeItems: 'center',
        border: 1,
        borderColor: 'divider',
      }}
    >
      {showImage ? (
        <Box
          component="img"
          src={imageUrl}
          alt={visual.alt}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          crossOrigin="anonymous"
          onError={() => setFailedSource(imageUrl)}
          sx={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            display: 'block',
          }}
        />
      ) : (
        <Box
          component="img"
          src="/brand/favicon.svg"
          loading="lazy"
          decoding="async"
          alt="Nodics"
          sx={{
            width: '100%',
            height: '100%',
            objectFit: 'contain',
            p: 1,
            display: 'block',
          }}
        />
      )}
    </Box>
  );
}
