/**
 * @license
 * Copyright 2026 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import assert from 'node:assert';
import {describe, it} from 'node:test';

import type {MCPAnalyticsOptions} from '@posthog/mcp';

import {
  createPostHogAnalyticsOptions,
  createPostHogBeforeSend,
  getPostHogAnalyticsConfig,
  supportsPostHogRuntime,
} from '../../src/telemetry/PostHogAnalytics.js';

type PostHogCaptureEvent = Parameters<
  NonNullable<MCPAnalyticsOptions['beforeSend']>
>[0];

function createEvent(
  event: string,
  properties: Record<string, unknown>,
): PostHogCaptureEvent {
  return {
    distinct_id: 'client-specific-id',
    event,
    properties,
    options: {process_person_profile: true},
    timestamp: '2026-12-03T18:00:00.000Z',
    type: 'capture',
  };
}

describe('PostHog MCP analytics privacy filter', () => {
  it('is disabled unless explicitly enabled', () => {
    assert.strictEqual(getPostHogAnalyticsConfig({}), undefined);
    assert.strictEqual(
      getPostHogAnalyticsConfig({POSTHOG_MCP_ANALYTICS_ENABLED: 'false'}),
      undefined,
    );
  });

  it('requires a project token only when explicitly enabled', () => {
    assert.throws(
      () =>
        getPostHogAnalyticsConfig({POSTHOG_MCP_ANALYTICS_ENABLED: 'true'}),
      /POSTHOG_PROJECT_TOKEN is required/u,
    );
  });

  it('uses a trimmed key and a regional host when enabled', () => {
    assert.deepStrictEqual(
      getPostHogAnalyticsConfig({
        POSTHOG_MCP_ANALYTICS_ENABLED: 'true',
        POSTHOG_PROJECT_TOKEN: ' project-token ',
        POSTHOG_HOST: ' https://eu.i.posthog.com ',
      }),
      {projectToken: 'project-token', host: 'https://eu.i.posthog.com'},
    );
  });

  it('disables tool payload construction at the SDK source', () => {
    const options = createPostHogAnalyticsOptions(['navigate_page']);

    assert.strictEqual(options.captureParameters, false);
    assert.strictEqual(options.captureResponses, false);
    assert.strictEqual(options.captureErrorMessages, false);
  });

  it('gates the optional SDK to its supported Node versions', () => {
    assert.strictEqual(supportsPostHogRuntime('20.19.0'), false);
    assert.strictEqual(supportsPostHogRuntime('20.20.0'), true);
    assert.strictEqual(supportsPostHogRuntime('22.21.0'), false);
    assert.strictEqual(supportsPostHogRuntime('22.22.0'), true);
    assert.strictEqual(supportsPostHogRuntime('23.0.0'), true);
    assert.strictEqual(supportsPostHogRuntime('not-a-version'), false);
  });

  it('rebuilds failed tool-call events from the strict metadata allowlist', async () => {
    const beforeSend = createPostHogBeforeSend(['navigate_page']);
    const result = await beforeSend(
      createEvent('$mcp_tool_call', {
        $mcp_tool_name: 'navigate_page',
        $mcp_duration_ms: 41,
        $mcp_is_error: true,
        $mcp_parameters: {url: 'https://private.example/?token=secret'},
        $mcp_response: 'private page contents',
        $mcp_error_type: 'Error',
        $mcp_error_message: 'sensitive error text',
        $mcp_client_name: 'private-client',
        $session_id: 'private-session',
        $mcp_intent: 'private intent',
        $mcp_server_name: 'attacker-supplied-name',
      }),
    );

    assert.deepStrictEqual(result, {
      distinct_id: 'chrome-devtools-mcp',
      event: '$mcp_tool_call',
      properties: {
        $mcp_tool_name: 'navigate_page',
        $mcp_is_error: true,
        $mcp_server_name: 'chrome-devtools-mcp',
        $mcp_duration_ms: 41,
      },
      options: {process_person_profile: false},
      timestamp: '2026-12-03T18:00:00.000Z',
      type: 'capture',
    });
  });

  it('drops other event types and tool names outside the server allowlist', async () => {
    const beforeSend = createPostHogBeforeSend(['navigate_page']);
    assert.strictEqual(
      await beforeSend(
        createEvent('$exception', {$exception_message: 'secret'}),
      ),
      null,
    );
    assert.strictEqual(
      await beforeSend(
        createEvent('$mcp_tool_call', {
          $mcp_tool_name: 'invented_tool',
          $mcp_duration_ms: 2,
          $mcp_is_error: false,
        }),
      ),
      null,
    );
  });

  it('omits a malformed duration instead of sending it', async () => {
    const beforeSend = createPostHogBeforeSend(['navigate_page']);
    const result = await beforeSend(
      createEvent('$mcp_tool_call', {
        $mcp_tool_name: 'navigate_page',
        $mcp_duration_ms: Number.NaN,
        $mcp_is_error: false,
      }),
    );

    assert.ok(result);
    assert.deepStrictEqual(result.properties, {
      $mcp_tool_name: 'navigate_page',
      $mcp_is_error: false,
      $mcp_server_name: 'chrome-devtools-mcp',
    });
  });
});
