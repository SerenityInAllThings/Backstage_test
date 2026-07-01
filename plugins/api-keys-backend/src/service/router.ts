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

import express, { Request } from 'express';
import Router from 'express-promise-router';
import {
  AuthService,
  BackstageCredentials,
  BackstageServicePrincipal,
  BackstageUserPrincipal,
  HttpAuthService,
  LoggerService,
  RootConfigService,
  UserInfoService,
} from '@backstage/backend-plugin-api';
import { CatalogService } from '@backstage/plugin-catalog-node';
import { RELATION_MEMBER_OF } from '@backstage/catalog-model';
import {
  AuthenticationError,
  ConflictError,
  InputError,
  NotAllowedError,
  NotFoundError,
  ServiceUnavailableError,
} from '@backstage/errors';
import { randomUUID } from 'node:crypto';
import { ApiKeyRecord, ApiKeysStore } from '../database';
import {
  DEFAULT_TOKEN_EXPIRY,
  generateSalt,
  generateSecret,
  hashSecret,
  mintExchangeToken,
  parseApiKeySubject,
  verifySecret,
} from '../token/tokenSigning';

const DEFAULT_MAX_KEYS = 3;
const MAX_NAME_LENGTH = 255;

/**
 * Dependencies of the api-keys router.
 *
 * @public
 */
export interface RouterOptions {
  logger: LoggerService;
  config: RootConfigService;
  httpAuth: HttpAuthService;
  userInfo: UserInfoService;
  auth: AuthService;
  catalog: CatalogService;
  store: ApiKeysStore;
}

/** The caller of an endpoint, resolved from either a user or API key token. */
interface Caller {
  credentials: BackstageCredentials;
  ownerRef: string;
  isUser: boolean;
}

export async function createRouter(
  options: RouterOptions,
): Promise<express.Router> {
  const { logger, config, httpAuth, userInfo, auth, catalog, store } = options;

  const maxKeys =
    config.getOptionalNumber('apiKeys.maxKeysPerUser') ?? DEFAULT_MAX_KEYS;
  const allowedGroups = config.getOptionalStringArray('apiKeys.allowedGroups');
  const signingSecret = config.getOptionalString('apiKeys.tokenSigning.secret');
  const tokenExpiry =
    config.getOptionalString('apiKeys.tokenSigning.expiry') ??
    DEFAULT_TOKEN_EXPIRY;

  const router = Router();
  router.use(express.json());

  // Resolve the calling user, accepting either a normal user token or one of
  // our own exchanged API key tokens (which authenticate as a service principal
  // whose subject encodes the owning user).
  const resolveCaller = async (req: Request): Promise<Caller> => {
    const credentials = await httpAuth.credentials(req, {
      allow: ['user', 'service'],
    });
    const principal = credentials.principal as
      | BackstageUserPrincipal
      | BackstageServicePrincipal;

    if (principal.type === 'user') {
      return { credentials, ownerRef: principal.userEntityRef, isUser: true };
    }

    const ownerRef = parseApiKeySubject(principal.subject);
    if (!ownerRef) {
      throw new NotAllowedError(
        'This endpoint requires a user token or an API key token',
      );
    }
    return { credentials, ownerRef, isUser: false };
  };

  // The ownership entity refs (the user plus the groups they belong to) used
  // for the allowed-group check.
  const resolveOwnershipRefs = async (caller: Caller): Promise<string[]> => {
    if (caller.isUser) {
      const info = await userInfo.getUserInfo(caller.credentials);
      return info.ownershipEntityRefs;
    }
    // API key callers can't go through UserInfoService (it requires a user
    // principal), so read the owner's group memberships from the catalog.
    const entity = await catalog.getEntityByRef(caller.ownerRef, {
      credentials: await auth.getOwnServiceCredentials(),
    });
    const groupRefs = (entity?.relations ?? [])
      .filter(relation => relation.type === RELATION_MEMBER_OF)
      .map(relation => relation.targetRef);
    return [caller.ownerRef, ...groupRefs];
  };

  router.get('/keys', async (req, res) => {
    const { ownerRef } = await resolveCaller(req);
    const keys = await store.listActiveForUser(ownerRef);
    res.json({ items: keys.map(toDto) });
  });

  router.post('/keys', async (req, res) => {
    const { ownerRef } = await resolveCaller(req);
    const name = req.body?.name;
    if (typeof name !== 'string' || !name.trim()) {
      throw new InputError('A non-empty "name" is required');
    }
    if (name.length > MAX_NAME_LENGTH) {
      throw new InputError(
        `"name" must be at most ${MAX_NAME_LENGTH} characters`,
      );
    }

    const activeCount = await store.countActiveForUser(ownerRef);
    if (activeCount >= maxKeys) {
      throw new ConflictError(
        `You already have the maximum of ${maxKeys} active API keys. Revoke one before creating another.`,
      );
    }

    const keyId = randomUUID();
    const secret = generateSecret();
    const salt = generateSalt();
    const record = await store.create({
      owner: ownerRef,
      name: name.trim(),
      keyId,
      secretHash: hashSecret(secret, salt),
      salt,
    });

    logger.info(`Created API key ${keyId} for ${ownerRef}`);

    // The key id and secret are returned as separate fields, and the secret is
    // only ever returned here, at creation time.
    res.status(201).json({ ...toDto(record), keyId: record.id, secret });
  });

  router.post('/keys/:id/revoke', async (req, res) => {
    const { ownerRef } = await resolveCaller(req);
    const revoked = await store.revoke({ id: req.params.id, owner: ownerRef });
    if (!revoked) {
      throw new NotFoundError(`No active API key with id ${req.params.id}`);
    }
    logger.info(`Revoked API key ${req.params.id} for ${ownerRef}`);
    res.status(204).end();
  });

  router.post('/token', async (req, res) => {
    if (!signingSecret) {
      throw new ServiceUnavailableError(
        'API key token exchange is not configured',
      );
    }

    const { keyId, secret } = req.body ?? {};
    if (typeof keyId !== 'string' || typeof secret !== 'string') {
      throw new AuthenticationError('Invalid API key');
    }

    const record = await store.findByKeyId(keyId);
    // Reject unknown, revoked or mismatched keys with the same opaque error so
    // callers can't distinguish the cause.
    if (
      !record ||
      record.revokedAt !== null ||
      !verifySecret(secret, record.salt, record.secretHash)
    ) {
      throw new AuthenticationError('Invalid API key');
    }

    await store.markUsed(record.id);
    const { token, expiresAt } = await mintExchangeToken({
      owner: record.owner,
      secret: signingSecret,
      expiry: tokenExpiry,
    });

    res.json({ token, expiresAt: expiresAt.toISOString() });
  });

  router.get('/access', async (req, res) => {
    const caller = await resolveCaller(req);
    if (!allowedGroups || allowedGroups.length === 0) {
      res.json({ allowed: true });
      return;
    }
    const ownershipRefs = await resolveOwnershipRefs(caller);
    const allowed = ownershipRefs.some(ref => allowedGroups.includes(ref));
    res.json({ allowed });
  });

  return router;
}

function toDto(record: ApiKeyRecord) {
  return {
    id: record.id,
    name: record.name,
    createdAt: record.createdAt.toISOString(),
    lastUsedAt: record.lastUsedAt ? record.lastUsedAt.toISOString() : null,
  };
}
