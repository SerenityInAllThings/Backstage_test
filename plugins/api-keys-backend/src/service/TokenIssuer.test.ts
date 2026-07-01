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

import { TokenIssuer } from './TokenIssuer';

describe('TokenIssuer', () => {
  const secret = 'a-test-signing-secret';

  it('issues a token that round-trips through verify', async () => {
    const issuer = new TokenIssuer(secret, { hours: 1 });
    const { token, expiresAt } = await issuer.issue({
      userEntityRef: 'user:default/alice',
      apiKeyId: 'key-123',
    });

    expect(typeof token).toBe('string');
    expect(expiresAt.getTime()).toBeGreaterThan(Date.now());

    const result = await issuer.verify(token);
    expect(result).toEqual({
      subject: 'user:default/alice',
      apiKeyId: 'key-123',
    });
  });

  it('rejects a token signed with a different secret', async () => {
    const issuer = new TokenIssuer(secret);
    const other = new TokenIssuer('different-secret');
    const { token } = await issuer.issue({
      userEntityRef: 'user:default/alice',
      apiKeyId: 'key-123',
    });

    await expect(other.verify(token)).resolves.toBeUndefined();
  });

  it('rejects a garbage token', async () => {
    const issuer = new TokenIssuer(secret);
    await expect(issuer.verify('not-a-jwt')).resolves.toBeUndefined();
  });

  it('rejects an expired token', async () => {
    jest.useFakeTimers();
    try {
      jest.setSystemTime(new Date('2020-01-01T00:00:00Z'));
      const issuer = new TokenIssuer(secret, { hours: 1 });
      const { token } = await issuer.issue({
        userEntityRef: 'user:default/alice',
        apiKeyId: 'key-123',
      });

      jest.setSystemTime(new Date('2020-01-01T02:00:00Z'));
      await expect(issuer.verify(token)).resolves.toBeUndefined();
    } finally {
      jest.useRealTimers();
    }
  });
});
