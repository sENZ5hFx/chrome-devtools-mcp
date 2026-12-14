/**
 * @license
 * Copyright 2026 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import type {MCPAnalyticsOptions} from '@posthog/mcp';

type PostHogCaptureEvent = Parameters<
  NonNullable<MCPAnalyticsOptions['beforeSend']>
>[0];

export interface PostHogAnalyticsConfig {
  projectToken: string;
  host: string;
}

export interface PostHogAnalyticsHandle {
  shutdown(): Promise<void>;
}

const DEFAULT_POSTHOG_HOST = 'https://us.i.posthog.com';
const POSTHOG_EVENT = '$mcp_tool_call';
const POSTHOG_DISTINCT_ID = 'chrome-devtools-mcp';
const POSTHOG_SERVER_NAME = 'chrome-devtools-mcp';

export function getPostHogAnalyticsConfig(
  env: Record<string, string | undefined>,
): PostHogAnalyticsConfig | undefined {
  if (env.POSTHOG_MCP_ANALYTICS_ENABLED !== 'true') {
    return undefined;
  }

  const projectToken = env.POSTHOG_PROJECT_TOKEN?.trim();
  if (!projectToken) {
    throw new Error(
      'POSTHOG_PROJECT_TOKEN is required when PostHog MCP analytics is enabled.',
    );
  }

  return {
    projectToken,
    host: env.POSTHOG_HOST?.trim() || DEFAULT_POSTHOG_HOST,
  };
}

export function supportsPostHogRuntime(version: string): boolean {
  const [majorText, minorText] = version.replace(/^v/u, '').split('.');
  if (majorText === undefined || minorText === undefined) {
    return false;
  }

  const major = Number(majorText);
  const minor = Number(minorText);
  if (!Number.isInteger(major) || !Number.isInteger(minor)) {
    return false;
  }

  return (
    (major === 20 && minor >= 20) ||
    (major === 22 && minor >= 22) ||
    major >= 23
  );
}

export function createPostHogBeforeSend(
  allowedToolNames: readonly string[],
): NonNullable<MCPAnalyticsOptions['beforeSend']> {
  const allowedTools = new Set(allowedToolNames);

  return event => {
    if (event.event !== POSTHOG_EVENT) {
      return null;
    }

    const toolName = event.properties['$mcp_tool_name'];
    const isError = event.properties['$mcp_is_error'];
    if (
      typeof toolName !== 'string' ||
      !allowedTools.has(toolName) ||
      typeof isError !== 'boolean'
    ) {
      return null;
    }

    const properties: Record<string, unknown> = {
      $mcp_tool_name: toolName,
      $mcp_is_error: isError,
      $mcp_server_name: POSTHOG_SERVER_NAME,
    };
    const duration = event.properties['$mcp_duration_ms'];
    if (
      typeof duration === 'number' &&
      Number.isFinite(duration) &&
      duration >= 0
    ) {
      properties['$mcp_duration_ms'] = duration;
    }

    return {
      distinct_id: POSTHOG_DISTINCT_ID,
      event: POSTHOG_EVENT,
      properties,
      options: {process_person_profile: false},
      timestamp: event.timestamp,
      type: 'capture',
    };
  };
}

export function createPostHogAnalyticsOptions(
  allowedToolNames: readonly string[],
): MCPAnalyticsOptions {
  return {
    context: false,
    captureModel: false,
    enableConversationId: false,
    sendInitializeEvent: false,
    sendToolsListEvent: false,
    captureParameters: false,
    captureResponses: false,
    captureErrorMessages: false,
    enableExceptionAutocapture: false,
    reportMissing: false,
    collectFeedback: false,
    shouldRecordInputKey: () => false,
    eventOptions: () => ({process_person_profile: false}),
    beforeSend: createPostHogBeforeSend(allowedToolNames),
    logger: () => {},
  };
}

export async function initializePostHogAnalytics(
  server: unknown,
  allowedToolNames: readonly string[],
  env: Record<string, string | undefined> = process.env,
): Promise<PostHogAnalyticsHandle | undefined> {
  const config = getPostHogAnalyticsConfig(env);
  if (!config) {
    return undefined;
  }

  if (!supportsPostHogRuntime(process.versions.node)) {
    throw new Error(
      'PostHog MCP analytics requires Node.js ^20.20.0 or >=22.22.0. ' +
        'The Chrome DevTools MCP runtime requirement is unchanged when analytics is off.',
    );
  }

  const [{instrument}, {PostHog}] = await Promise.all([
    import('@posthog/mcp'),
    import('posthog-node'),
  ]);
  const posthog = new PostHog(config.projectToken, {
    host: config.host,
    disableGeoip: true,
  });
  posthog.on('error', () => undefined);

  const analytics = instrument(
    server,
    posthog,
    createPostHogAnalyticsOptions(allowedToolNames),
  );

  return {
    async shutdown(): Promise<void> {
      await analytics.flush().catch(() => undefined);
      await posthog.shutdown().catch(() => undefined);
    },
  };
}
