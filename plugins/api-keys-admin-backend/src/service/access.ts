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

import {
  AuthService,
  BackstageCredentials,
  BackstageServicePrincipal,
  BackstageUserPrincipal,
  UserInfoService,
} from '@backstage/backend-plugin-api';
import {
  parseEntityRef,
  RELATION_MEMBER_OF,
  stringifyEntityRef,
} from '@backstage/catalog-model';
import { CatalogService } from '@backstage/plugin-catalog-node';

/** Credentials from either a signed-in user or an exchanged api-key token. */
export type UserOrServiceCredentials = BackstageCredentials<
  BackstageUserPrincipal | BackstageServicePrincipal
>;

function normalizeGroupRef(ref: string): string {
  try {
    return stringifyEntityRef(
      parseEntityRef(ref, {
        defaultKind: 'group',
        defaultNamespace: 'default',
      }),
    ).toLowerCase();
  } catch {
    return ref.toLowerCase();
  }
}

async function resolveOwnedRefs(options: {
  credentials: UserOrServiceCredentials;
  userInfo: UserInfoService;
  catalog: CatalogService;
  auth: AuthService;
}): Promise<string[]> {
  const { credentials, userInfo, catalog, auth } = options;

  if (credentials.principal.type === 'user') {
    const info = await userInfo.getUserInfo(credentials);
    return info.ownershipEntityRefs;
  }

  const userRef = credentials.principal.subject;
  try {
    const entity = await catalog.getEntityByRef(userRef, {
      credentials: await auth.getOwnServiceCredentials(),
    });
    const groups =
      entity?.relations
        ?.filter(relation => relation.type === RELATION_MEMBER_OF)
        .map(relation => relation.targetRef) ?? [];
    return [userRef, ...groups];
  } catch {
    return [userRef];
  }
}

/**
 * Returns whether the caller may access the admin page. When `accessGroups` is
 * empty the page is open to everyone; otherwise the caller (a signed-in user or
 * an exchanged api-key token) must be a member of one of the configured groups.
 */
export async function checkGroupAccess(options: {
  credentials: UserOrServiceCredentials;
  userInfo: UserInfoService;
  catalog: CatalogService;
  auth: AuthService;
  accessGroups: string[];
}): Promise<boolean> {
  const { accessGroups } = options;
  if (!accessGroups || accessGroups.length === 0) {
    return true;
  }
  const allowed = new Set(accessGroups.map(normalizeGroupRef));
  const owned = await resolveOwnedRefs(options);
  return owned.some(ref => allowed.has(ref.toLowerCase()));
}
