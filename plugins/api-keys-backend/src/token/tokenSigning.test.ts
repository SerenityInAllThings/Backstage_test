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
  generateSalt,
  generateSecret,
  hashSecret,
  isApiKeyToken,
  mintExchangeToken,
  parseApiKeySubject,
  verifyExchangeToken,
  verifySecret,
} from './tokenSigning';

const SECRET = 'a-shared-signing-secret';

describe('secret hashing', () => {
  it('verifies a correct secret and rejects an incorrect one', () => {
    const secret = generateSecret();
    const salt = generateSalt();
    const hash = hashSecret(secret, salt);

    expect(verifySecret(secret, salt, hash)).toBe(true);
    expect(verifySecret('wrong', salt, hash)).toBe(false);
  });
});

describe('exchange tokens', () => {
  it('mints a token that verifies and carries the owner subject', async () => {
    const { token, expiresAt } = await mintExchangeToken({
      owner: 'user:default/jane',
      secret: SECRET,
    });

    expect(isApiKeyToken(token)).toBe(true);
    expect(expiresAt.getTime()).toBeGreaterThan(Date.now());

    const { subject } = await verifyExchangeToken(token, SECRET);
    expect(subject).toBe('api-key:user:default/jane');
    expect(parseApiKeySubject(subject)).toBe('user:default/jane');
  });

  it('rejects a token signed with a different secret', async () => {
    const { token } = await mintExchangeToken({
      owner: 'user:default/jane',
      secret: SECRET,
    });
    await expect(verifyExchangeToken(token, 'other-secret')).rejects.toThrow();
  });

  it('does not treat a regular token as an api-key token', () => {
    expect(isApiKeyToken('header.payload.sig')).toBe(false);
  });

  it('parseApiKeySubject ignores subjects from other handlers', () => {
    expect(parseApiKeySubject('plugin:catalog')).toBeUndefined();
  });
});
