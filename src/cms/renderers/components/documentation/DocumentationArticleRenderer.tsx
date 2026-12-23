import {
  Box,
  Breadcrumbs,
  Button,
  ButtonBase,
  Chip,
  Divider,
  Dialog,
  DialogContent,
  DialogTitle,
  IconButton,
  Link,
  Stack,
  Slider,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
  Tooltip,
} from '@mui/material';
import type { ReactNode } from 'react';
import { useEffect, useId, useState } from 'react';
import { Link as RouterLink, useLocation } from 'react-router';

import { axisTokens } from '../../../../app/axisTheme';
import { workspaceContentGap } from '../../../../app/shell/workspaceLayout';
import { ShellIcon } from '../../../../app/shell/ShellIcon';
import { arrayProperty, stringProperty } from '../../shared/rendererProperties';
import type {
  CmsComponentRendererProps,
  CmsRendererActions,
} from '../../shared/rendererTypes';
import { selectModuleConnection } from '../../../../bootstrap/publicBootstrap';
import { loadApplicationArtwork } from '../../../../operations/setupAccelerators/api/applicationArtworkClient';

const MAX_BLOCKS = 1000;
const MAX_LIST_ITEMS = 200;
const MAX_TABLE_ROWS = 200;
const MAX_TEXT_LENGTH = 100_000;
const MAX_IMAGE_SOURCE_LENGTH = 3_000_000;
const MAX_DIAGRAM_LENGTH = 20_000;

type DocumentationBlock = Readonly<Record<string, unknown>>;

interface DocumentationLink {
  readonly title: string;
  readonly route: string;
}

const readableLinkSx = {
  color: 'secondary.main',
  fontWeight: axisTokens.typography.weight.medium,
  textDecorationColor: 'primary.main',
  textDecorationThickness: '1px',
  textUnderlineOffset: '0.2em',
  '&:hover': {
    color: 'text.primary',
    textDecorationColor: 'primary.main',
  },
} as const;

function text(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value.slice(0, MAX_TEXT_LENGTH) : fallback;
}

function stringList(value: unknown, limit = MAX_LIST_ITEMS): readonly string[] {
  return Array.isArray(value) ? value.slice(0, limit).map((item) => text(item)) : [];
}

function documentationLink(
  value: unknown,
  routes?: ReadonlySet<string>,
): DocumentationLink | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return;
  const record = value as Readonly<Record<string, unknown>>;
  const title = text(record.title);
  const route = text(record.route);
  return title &&
    route.startsWith('/docs') &&
    (!routes || routes.has(route.split(/[?#]/u)[0] ?? ''))
    ? { title, route }
    : undefined;
}

function safeHref(value: string): string | undefined {
  if (
    value.startsWith('/docs') ||
    value.startsWith('#') ||
    value.startsWith('https://') ||
    value.startsWith('http://') ||
    value.startsWith('mailto:')
  ) {
    return value;
  }
  return undefined;
}

function safeImageSource(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length > MAX_IMAGE_SOURCE_LENGTH) return;
  if (
    /^data:image\/(?:jpeg|png|gif|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/.test(value)
  ) {
    return value;
  }
  if (value.startsWith('/brand/') || value.startsWith('/docs-assets/')) {
    return value;
  }
  return undefined;
}

function fragmentId(hash: string): string | undefined {
  if (!hash.startsWith('#') || hash.length < 2) return undefined;
  try {
    const decoded = decodeURIComponent(hash.slice(1));
    return /^[A-Za-z0-9._:-]{1,128}$/.test(decoded) ? decoded : undefined;
  } catch {
    return undefined;
  }
}

function scrollToDocumentationAnchor(anchor: string): void {
  const target = document.getElementById(anchor);
  if (!target) return;
  target.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function inlineContent(value: string, routes?: ReadonlySet<string>): ReactNode {
  const parts: ReactNode[] = [];
  const inlinePattern =
    /\[([^\]]+)\]\(([^)\s]+)(?:\s+["'][^"']*["'])?\)|`([^`\n]+)`|\*\*([^*\n]+)\*\*|(?<!\*)\*([^*\n]+)\*(?!\*)/g;
  let cursor = 0;
  let match: RegExpExecArray | null;
  while ((match = inlinePattern.exec(value)) !== null) {
    if (match.index > cursor) parts.push(value.slice(cursor, match.index));
    if (match[3]) {
      parts.push(<code key={`code:${String(match.index)}`}>{match[3]}</code>);
    } else if (match[4]) {
      parts.push(<strong key={`strong:${String(match.index)}`}>{match[4]}</strong>);
    } else if (match[5]) {
      parts.push(<em key={`em:${String(match.index)}`}>{match[5]}</em>);
    } else {
      const label = match[1] ?? '';
      const href = safeHref(match[2] ?? '');
      if (
        !href ||
        (routes && href.startsWith('/') && !routes.has(href.split(/[?#]/u)[0] ?? ''))
      ) {
        parts.push(label);
      } else if (href.startsWith('/')) {
        parts.push(
          <Link
            component={RouterLink}
            key={`${String(match.index)}:${href}`}
            sx={readableLinkSx}
            to={href}
            underline="always"
          >
            {label}
          </Link>,
        );
      } else {
        parts.push(
          <Link
            href={href}
            key={`${String(match.index)}:${href}`}
            rel={href.startsWith('http') ? 'noreferrer' : undefined}
            sx={readableLinkSx}
            target={href.startsWith('http') ? '_blank' : undefined}
            underline="always"
          >
            {label}
          </Link>,
        );
      }
    }
    cursor = inlinePattern.lastIndex;
  }
  if (cursor < value.length) parts.push(value.slice(cursor));
  return parts.length > 0 ? parts : value;
}

function headingVariant(level: number): 'h1' | 'h2' | 'h3' | 'h4' {
  if (level <= 1) return 'h1';
  if (level === 2) return 'h2';
  if (level === 3) return 'h3';
  return 'h4';
}

/** Enlarges only an already validated article image; no URL editing, fetching or publication authority. */
function DocumentationImageRenderer({
  source,
  alt,
  title,
}: {
  readonly source: string;
  readonly alt: string;
  readonly title: string;
}) {
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [zoom, setZoom] = useState<number | null>(null);
  const [naturalWidth, setNaturalWidth] = useState<number>();
  const imageWidth =
    naturalWidth && zoom !== null ? (naturalWidth * zoom) / 100 : undefined;
  return (
    <Box component="figure" sx={{ m: 0 }}>
      <Tooltip title="Enlarge image">
        <ButtonBase
          aria-label={`Enlarge ${alt}`}
          onClick={() => {
            setZoom(null);
            setOpen(true);
          }}
          sx={{
            display: 'flex',
            width: '100%',
            minWidth: 0,
            position: 'relative',
            cursor: 'zoom-in',
            borderRadius: 1.5,
            '&.Mui-focusVisible': {
              outline: '2px solid',
              outlineColor: 'primary.main',
              outlineOffset: 3,
            },
          }}
        >
          <Box
            component="img"
            alt={alt}
            loading="lazy"
            src={source}
            sx={{
              border: '1px solid',
              borderColor: 'divider',
              borderRadius: 1.5,
              display: 'block',
              height: 'auto',
              maxHeight: { xs: 420, md: 680 },
              maxWidth: '100%',
              mx: 'auto',
              objectFit: 'contain',
            }}
          />
          <Box
            aria-hidden="true"
            sx={{
              position: 'absolute',
              right: 8,
              bottom: 8,
              display: 'flex',
              p: 0.5,
              bgcolor: 'background.paper',
              borderRadius: 1,
              boxShadow: 1,
            }}
          >
            <ShellIcon name="search" />
          </Box>
        </ButtonBase>
      </Tooltip>
      {title ? (
        <Typography
          component="figcaption"
          color="text.secondary"
          sx={{ mt: 1, textAlign: 'center' }}
          variant="body2"
        >
          {title}
        </Typography>
      ) : null}
      <Dialog
        aria-labelledby={titleId}
        fullScreen
        open={open}
        onClose={() => setOpen(false)}
      >
        <DialogTitle
          id={`${titleId}-toolbar`}
          component="div"
          sx={{
            display: 'flex',
            flexDirection: 'column',
            gap: 1,
            p: 1.5,
          }}
        >
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: 'minmax(0, 1fr) 40px',
              alignItems: 'start',
              gap: 1,
              width: '100%',
            }}
          >
            <Typography
              id={titleId}
              component="h2"
              variant="subtitle1"
              sx={{ minWidth: 0, overflowWrap: 'anywhere', py: 0.75 }}
            >
              {title || alt}
            </Typography>
            <Tooltip title="Close image">
              <IconButton
                autoFocus
                aria-label="Close image"
                onClick={() => setOpen(false)}
                sx={{ width: 40, height: 40 }}
              >
                <ShellIcon name="close" />
              </IconButton>
            </Tooltip>
          </Box>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: '40px minmax(0, 1fr) 48px',
              alignItems: 'center',
              gap: 2,
              width: '100%',
              maxWidth: 360,
            }}
          >
            <Tooltip title="Fit image">
              <IconButton aria-label="Fit image" onClick={() => setZoom(null)}>
                <ShellIcon name="refresh" />
              </IconButton>
            </Tooltip>
            <Slider
              aria-label="Image zoom"
              valueLabelFormat={(value) => `${String(value)}%`}
              valueLabelDisplay="auto"
              min={25}
              max={200}
              step={25}
              value={zoom ?? 100}
              onChange={(_event, value) => setZoom(value)}
              sx={{ width: '100%', minWidth: 0 }}
            />
            <Typography
              role="status"
              variant="body2"
              sx={{ width: 48, flexShrink: 0, textAlign: 'center' }}
            >
              {zoom === null ? 'Fit' : `${String(zoom)}%`}
            </Typography>
          </Box>
        </DialogTitle>
        <DialogContent
          sx={{ p: 0, minHeight: 0, overflow: 'hidden', position: 'relative' }}
        >
          <Box
            data-testid="documentation-image-viewport"
            tabIndex={0}
            role="region"
            aria-label="Enlarged image"
            sx={{
              position: 'absolute',
              inset: 0,
              height: '100%',
              width: '100%',
              overflow: 'auto',
              overscrollBehavior: 'contain',
            }}
          >
            <Box
              sx={{
                height: zoom === null ? '100%' : 'auto',
                minHeight: '100%',
                width: zoom === null ? '100%' : 'max-content',
                minWidth: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Box
                component="img"
                alt={alt}
                src={source}
                onLoad={(event) =>
                  setNaturalWidth(Math.min(event.currentTarget.naturalWidth, 32768))
                }
                sx={{
                  display: 'block',
                  width: zoom === null ? 'auto' : imageWidth,
                  height: 'auto',
                  objectFit: 'contain',
                  maxWidth: zoom === null ? '100%' : 'none',
                  maxHeight: zoom === null ? '100%' : 'none',
                }}
              />
            </Box>
          </Box>
        </DialogContent>
      </Dialog>
    </Box>
  );
}

function DocumentationDiagramRenderer({
  block,
  blockKey,
}: {
  readonly block: DocumentationBlock;
  readonly blockKey: string;
}) {
  const diagramId = useId().replace(/:/g, '');
  const diagramText = text(block.text).slice(0, MAX_DIAGRAM_LENGTH);
  const title = text(block.title, 'Documentation diagram');
  const [svg, setSvg] = useState<string>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    let active = true;
    void import('mermaid')
      .then(async ({ default: mermaid }) => {
        if (!active) return undefined;
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: 'strict',
          theme: 'base',
          themeVariables: {
            background: '#ffffff',
            fontFamily: 'Inter, Roboto, Arial, sans-serif',
            primaryColor: '#fff7dc',
            primaryBorderColor: '#f7c600',
            primaryTextColor: '#242a31',
            lineColor: '#6b7280',
            secondaryColor: '#ecfdf5',
            tertiaryColor: '#eff6ff',
          },
        });
        return mermaid.render(`nodicsDocsDiagram${diagramId}`, diagramText);
      })
      .then((result) => {
        if (!active || !result) return;
        setSvg(result.svg);
        setError(undefined);
      })
      .catch(() => {
        if (!active) return;
        setSvg(undefined);
        setError(
          'Diagram could not be rendered. The source is shown below for troubleshooting.',
        );
      });
    return () => {
      active = false;
    };
  }, [diagramId, diagramText]);

  return (
    <Box
      component="figure"
      key={blockKey}
      sx={{
        bgcolor: 'background.paper',
        border: '1px solid',
        borderColor: 'divider',
        borderRadius: 2,
        m: 0,
        overflow: 'hidden',
      }}
    >
      <Box
        sx={{
          bgcolor: 'action.hover',
          borderBottom: '1px solid',
          borderColor: 'divider',
          px: 2,
          py: 1.25,
        }}
      >
        <Typography
          component="figcaption"
          sx={{ fontWeight: axisTokens.typography.weight.bold }}
        >
          {title}
        </Typography>
      </Box>
      {svg ? (
        <Box
          dangerouslySetInnerHTML={{ __html: svg }}
          sx={{
            overflowX: 'auto',
            p: 2,
            '& svg': {
              display: 'block',
              height: 'auto',
              maxWidth: '100%',
              mx: 'auto',
            },
          }}
        />
      ) : null}
      {error ? (
        <Stack spacing={1.5} sx={{ p: 2 }}>
          <Typography color="error.main">{error}</Typography>
          <Box
            component="pre"
            sx={{
              bgcolor: 'grey.900',
              borderRadius: 1.5,
              color: 'grey.100',
              fontFamily: 'monospace',
              fontSize: '0.8125rem',
              lineHeight: 1.6,
              m: 0,
              overflowX: 'auto',
              p: 2,
              whiteSpace: 'pre',
            }}
          >
            <code>{diagramText}</code>
          </Box>
        </Stack>
      ) : null}
    </Box>
  );
}

function DocumentationMediaImage({
  mediaCode,
  alt,
  title,
  media,
}: {
  readonly mediaCode: string;
  readonly alt: string;
  readonly title: string;
  readonly media: CmsRendererActions['documentationMedia'];
}) {
  const connection =
    media &&
    selectModuleConnection(media.bootstrap, 'media', {
      runtimeRoleCode: 'WCMS_ONLINE',
    });
  const accessToken = media?.accessToken;
  const enterpriseCode = media?.enterpriseCode;
  const timeoutMs = media?.timeoutMs;
  const identity = JSON.stringify([connection, accessToken, enterpriseCode, mediaCode]);
  const [loaded, setLoaded] = useState<{ identity: string; url: string }>();
  useEffect(() => {
    if (
      !connection ||
      !accessToken ||
      !enterpriseCode ||
      !timeoutMs ||
      !/^[A-Za-z0-9][A-Za-z0-9_.-]{0,159}$/.test(mediaCode)
    )
      return;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    let active = true;
    let url: string | undefined;
    void loadApplicationArtwork({
      connection,
      accessToken,
      enterpriseCode,
      signal: controller.signal,
      visual: {
        mediaCode,
        alt: alt.slice(0, 200),
        runtimeRole: 'WCMS_ONLINE',
        active: true,
      },
    })
      .then((blob) => {
        if (!active || controller.signal.aborted) return;
        url = URL.createObjectURL(blob);
        setLoaded({ identity, url });
      })
      .catch(() => {
        /* Media denial or absence must not fall back to a source URL. */
      })
      .finally(() => clearTimeout(timeout));
    return () => {
      active = false;
      controller.abort();
      clearTimeout(timeout);
      if (url) URL.revokeObjectURL(url);
    };
  }, [connection, accessToken, enterpriseCode, timeoutMs, mediaCode, alt, identity]);
  return loaded?.identity === identity ? (
    <DocumentationImageRenderer
      source={loaded.url}
      alt={alt}
      title={title}
      key={loaded.url}
    />
  ) : (
    <Typography role="status" color="text.secondary">
      {alt}
    </Typography>
  );
}

function DocumentationBlockRenderer({
  block,
  index,
  routes,
  media,
}: {
  readonly block: DocumentationBlock;
  readonly index: number;
  readonly routes?: ReadonlySet<string> | undefined;
  readonly media: CmsRendererActions['documentationMedia'];
}) {
  const kind = text(block.kind);
  const key = `${kind}:${String(index)}`;
  if (kind === 'heading') {
    const level =
      typeof block.level === 'number' && Number.isInteger(block.level)
        ? Math.min(4, Math.max(1, block.level))
        : 2;
    return (
      <Typography
        component={`h${String(level)}` as 'h1' | 'h2' | 'h3' | 'h4'}
        id={text(block.anchor) || undefined}
        key={key}
        sx={{ scrollMarginTop: 96 }}
        variant={headingVariant(level)}
      >
        {inlineContent(text(block.text), routes)}
      </Typography>
    );
  }
  if (kind === 'paragraph') {
    return (
      <Typography key={key} sx={{ lineHeight: 1.8 }}>
        {inlineContent(text(block.text), routes)}
      </Typography>
    );
  }
  if (kind === 'unordered-list' || kind === 'ordered-list') {
    const Component = kind === 'ordered-list' ? 'ol' : 'ul';
    return (
      <Box component={Component} key={key} sx={{ m: 0, pl: 3.5 }}>
        {stringList(block.items).map((item, itemIndex) => (
          <Typography
            component="li"
            key={`${key}:${String(itemIndex)}`}
            sx={{ lineHeight: 1.8, mb: 0.75 }}
          >
            {inlineContent(item, routes)}
          </Typography>
        ))}
      </Box>
    );
  }
  if (kind === 'blockquote') {
    return (
      <Box
        component="blockquote"
        key={key}
        sx={{ borderLeft: 4, borderColor: 'primary.main', m: 0, pl: 2 }}
      >
        <Typography color="text.secondary">
          {inlineContent(text(block.text), routes)}
        </Typography>
      </Box>
    );
  }
  if (kind === 'code') {
    return (
      <Box
        component="pre"
        key={key}
        sx={{
          bgcolor: 'grey.900',
          borderRadius: 1.5,
          color: 'grey.100',
          fontFamily: 'monospace',
          fontSize: '0.875rem',
          lineHeight: 1.65,
          m: 0,
          overflowX: 'auto',
          p: 2,
          whiteSpace: 'pre',
        }}
      >
        <code>{text(block.text)}</code>
      </Box>
    );
  }
  if (kind === 'diagram') {
    return <DocumentationDiagramRenderer block={block} blockKey={key} />;
  }
  if (kind === 'table') {
    const headers = stringList(block.headers, 50);
    const rows = Array.isArray(block.rows)
      ? block.rows.slice(0, MAX_TABLE_ROWS).map((row) => stringList(row, 50))
      : [];
    return (
      <TableContainer key={key} sx={{ border: '1px solid', borderColor: 'divider' }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              {headers.map((header, cellIndex) => (
                <TableCell key={`${key}:header:${String(cellIndex)}`}>
                  {inlineContent(header, routes)}
                </TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((row, rowIndex) => (
              <TableRow key={`${key}:row:${String(rowIndex)}`}>
                {row.map((cell, cellIndex) => (
                  <TableCell
                    key={`${key}:cell:${String(rowIndex)}:${String(cellIndex)}`}
                  >
                    {inlineContent(cell, routes)}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    );
  }
  if (kind === 'image') {
    const alt = text(block.alt, text(block.title, 'Documentation illustration'));
    const title = text(block.title);
    if (block.mediaCode !== undefined)
      return (
        <DocumentationMediaImage
          mediaCode={text(block.mediaCode)}
          alt={alt}
          title={title}
          media={media}
        />
      );
    const source = safeImageSource(block.source);
    if (!source) return null;
    return (
      <DocumentationImageRenderer
        source={source}
        alt={alt}
        title={title}
        key={source}
      />
    );
  }
  return null;
}

/** Show the selected documentation article in the Axis reader. */
export function DocumentationArticleRenderer({
  component,
  actions,
}: CmsComponentRendererProps) {
  const location = useLocation();
  const title = stringProperty(component, 'title', 'Documentation');
  const category = stringProperty(component, 'category');
  const audience = stringList(arrayProperty(component, 'audience'), 20);
  const visualRequirements = stringList(
    arrayProperty(component, 'visualRequirements'),
    20,
  );
  const maturityState = stringProperty(component, 'maturityState');
  const accessMode = stringProperty(component, 'accessMode');
  const lifecycleState = stringProperty(component, 'lifecycleState');
  const headings = arrayProperty(component, 'headings')
    .slice(0, 100)
    .flatMap((heading) => {
      if (typeof heading !== 'object' || heading === null || Array.isArray(heading)) {
        return [];
      }
      const record = heading as Readonly<Record<string, unknown>>;
      const label = text(record.text);
      const anchor = text(record.anchor);
      const level = typeof record.level === 'number' ? record.level : 2;
      return label && anchor && level > 1 ? [{ label, anchor, level }] : [];
    });
  const previous = documentationLink(
    component.properties.previous,
    actions?.documentationTopicRoutes,
  );
  const next = documentationLink(
    component.properties.next,
    actions?.documentationTopicRoutes,
  );
  const relatedLinks = arrayProperty(component, 'relatedLinks')
    .slice(0, 100)
    .flatMap((value) => {
      const link = documentationLink(value, actions?.documentationTopicRoutes);
      return link ? [link] : [];
    });
  const blocks = arrayProperty(component, 'blocks')
    .slice(0, MAX_BLOCKS)
    .filter(
      (block): block is DocumentationBlock =>
        typeof block === 'object' && block !== null && !Array.isArray(block),
    )
    .filter(
      (block, index) =>
        !(
          index === 0 &&
          block.kind === 'heading' &&
          block.level === 1 &&
          block.text === title
        ),
    );

  useEffect(() => {
    const anchor = fragmentId(location.hash);
    if (!anchor) return;
    const frame = window.requestAnimationFrame(() => {
      scrollToDocumentationAnchor(anchor);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [blocks, location.hash]);

  return (
    <Stack spacing={workspaceContentGap}>
      <Stack spacing={1}>
        <Breadcrumbs aria-label="Documentation breadcrumb">
          <Link
            component={RouterLink}
            sx={readableLinkSx}
            to="/docs"
            underline="always"
          >
            Documentation
          </Link>
          {category ? <Typography color="text.secondary">{category}</Typography> : null}
          <Typography color="text.primary">{title}</Typography>
        </Breadcrumbs>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
          {category ? <Chip label={category} size="small" /> : null}
          {audience.map((item) => (
            <Chip key={item} label={item} size="small" variant="outlined" />
          ))}
        </Box>
        <Typography
          component="h1"
          sx={{
            fontSize: { xs: '2rem', sm: '2.5rem', lg: '3rem' },
            letterSpacing: '-0.035em',
            lineHeight: 1.08,
          }}
          variant="h1"
        >
          {title}
        </Typography>
      </Stack>
      <Divider />
      {maturityState || accessMode || lifecycleState || visualRequirements.length ? (
        <Box component="details" sx={{ color: 'text.secondary' }}>
          <Box component="summary" sx={{ cursor: 'pointer', width: 'fit-content' }}>
            Article details
          </Box>
          <Stack spacing={1} sx={{ pt: 1 }}>
            {maturityState ? (
              <Typography variant="body2">
                Maturity: <span>{maturityState}</span>
              </Typography>
            ) : null}
            {accessMode ? (
              <Typography variant="body2">
                Access: <span>{accessMode}</span>
              </Typography>
            ) : null}
            {lifecycleState ? (
              <Typography variant="body2">
                Source lifecycle: <span>{lifecycleState}</span>
              </Typography>
            ) : null}
            {visualRequirements.length > 0 ? (
              <Box
                aria-label="Visual requirements"
                sx={{
                  alignItems: 'center',
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 1,
                }}
              >
                <Typography
                  sx={{ fontWeight: axisTokens.typography.weight.bold }}
                  variant="body2"
                >
                  Visual contract
                </Typography>
                {visualRequirements.map((requirement) => (
                  <Chip
                    key={requirement}
                    label={requirement}
                    size="small"
                    variant="outlined"
                  />
                ))}
              </Box>
            ) : null}
          </Stack>
        </Box>
      ) : null}
      {headings.length > 0 ? (
        <Box
          component="nav"
          aria-label="On this page"
          sx={{ bgcolor: 'action.hover', borderRadius: 1.5, p: 2 }}
        >
          <Typography component="h2" gutterBottom variant="subtitle1">
            On this page
          </Typography>
          <Stack spacing={0.75}>
            {headings.map((heading) => (
              <Link
                href={`#${heading.anchor}`}
                key={heading.anchor}
                onClick={() => {
                  window.requestAnimationFrame(() => {
                    scrollToDocumentationAnchor(heading.anchor);
                  });
                }}
                sx={{
                  ...readableLinkSx,
                  pl: Math.max(0, heading.level - 2) * 1.5,
                }}
                underline="always"
                variant="body2"
              >
                {heading.label}
              </Link>
            ))}
          </Stack>
        </Box>
      ) : null}
      {blocks.map((block, index) => (
        <DocumentationBlockRenderer
          routes={actions?.documentationTopicRoutes}
          media={actions?.documentationMedia}
          block={block}
          index={index}
          key={`${location.pathname}:${component.code}:${text(block.kind)}:${String(index)}`}
        />
      ))}
      {relatedLinks.length > 0 ? (
        <Box component="nav" aria-label="Related documentation">
          <Typography component="h2" gutterBottom variant="subtitle1">
            Related Guides
          </Typography>
          <Stack spacing={0.75}>
            {relatedLinks.map((link) => (
              <Link
                component={RouterLink}
                key={link.route}
                to={link.route}
                sx={readableLinkSx}
                underline="always"
                variant="body2"
              >
                {link.title}
              </Link>
            ))}
          </Stack>
        </Box>
      ) : null}
      {previous || next ? (
        <>
          <Divider />
          <Box
            component="nav"
            aria-label="Adjacent documentation"
            sx={{
              display: 'grid',
              gap: 2,
              gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' },
            }}
          >
            <Box>
              {previous ? (
                <Button
                  component={RouterLink}
                  fullWidth
                  sx={{ justifyContent: 'flex-start', textAlign: 'left' }}
                  to={previous.route}
                  variant="outlined"
                >
                  ← {previous.title}
                </Button>
              ) : null}
            </Box>
            <Box>
              {next ? (
                <Button
                  component={RouterLink}
                  fullWidth
                  sx={{ justifyContent: 'flex-end', textAlign: 'right' }}
                  to={next.route}
                  variant="outlined"
                >
                  {next.title} →
                </Button>
              ) : null}
            </Box>
          </Box>
        </>
      ) : null}
    </Stack>
  );
}
