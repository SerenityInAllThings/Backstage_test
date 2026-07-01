/*
 * Copyright 2024 The Backstage Authors
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import { LoggerService } from '@backstage/backend-plugin-api';
import express, { Request, RequestHandler } from 'express';
import { ApiKeyTokenVerifier } from './tokenVerifier';
import { usageHub } from './usageHub';

const REDACT_KEY_FRAGMENTS = [
  'password',
  'secret',
  'token',
  'apikey',
  'api_key',
  'authorization',
  'credential',
];

function redactValue(value: unknown, depth = 0): unknown {
  if (depth > 6 || value === null || typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map(v => redactValue(v, depth + 1));
  }
  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    const lower = key.toLowerCase();
    out[key] = REDACT_KEY_FRAGMENTS.some(f => lower.includes(f))
      ? '[redacted]'
      : redactValue(val, depth + 1);
  }
  return out;
}

function serializeBody(body: unknown, maxBytes: number): string | undefined {
  if (body === undefined || body === null) {
    return undefined;
  }
  if (typeof body === 'object' && Object.keys(body).length === 0) {
    return undefined;
  }
  let serialized: string;
  try {
    const redacted = redactValue(body);
    serialized =
      typeof redacted === 'string' ? redacted : JSON.stringify(redacted);
  } catch {
    return undefined;
  }
  if (serialized.length > maxBytes) {
    return `${serialized.slice(0, maxBytes)}…[truncated]`;
  }
  return serialized;
}

function getBearerToken(req: Request): string | undefined {
  const header = req.headers.authorization;
  const match =
    typeof header === 'string' ? header.match(/^Bearer[ ]+(\S+)$/i) : null;
  return match?.[1];
}

/** Options for {@link createApiKeyUsageMiddleware}. */
export interface UsageMiddlewareOptions {
  /** Shared signing secret (`apiKeys.token.signingSecret`). */
  signingSecret?: string;
  logger: LoggerService;
  /** Maximum number of body bytes captured per record. Defaults to 4096. */
  maxBodyBytes?: number;
}

/**
 * Express middleware that records usage of API-key-derived tokens. It only acts
 * on requests carrying a valid api-key token (verified via the shared secret);
 * all other traffic passes straight through untouched.
 *
 * Install this as the very first layer of the root HTTP router (before all
 * plugin routers) so it observes every `/api/*` request.
 */
export function createApiKeyUsageMiddleware(
  options: UsageMiddlewareOptions,
): RequestHandler {
  const { signingSecret, logger, maxBodyBytes = 4096 } = options;

  if (!signingSecret) {
    logger.warn(
      'API key usage middleware disabled: apiKeys.token.signingSecret is not configured',
    );
    return (_req, _res, next) => next();
  }

  const verifier = new ApiKeyTokenVerifier(signingSecret);
  // Only used for api-key requests; a generous limit relative to maxBodyBytes.
  const jsonParser = express.json({
    limit: Math.max(maxBodyBytes * 2, 16384),
  });

  return (req, res, next) => {
    const token = getBearerToken(req);
    if (!token) {
      next();
      return;
    }

    verifier
      .verify(token)
      .then(result => {
        if (!result) {
          next();
          return;
        }
        // Parse the body for our own programmatic clients only. body-parser
        // marks the request so the downstream plugin parser won't re-read it.
        jsonParser(req, res, () => {
          try {
            usageHub.emit({
              apiKeyId: result.apiKeyId,
              userEntityRef: result.subject,
              path: (req.originalUrl || req.url || '').split('?')[0],
              method: req.method,
              body: serializeBody(req.body, maxBodyBytes),
              timestamp: new Date(),
            });
          } catch (error) {
            logger.warn(`Failed to record API key usage: ${error}`);
          }
          next();
        });
      })
      .catch(() => next());
  };
}
