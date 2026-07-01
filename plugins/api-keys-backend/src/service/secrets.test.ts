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

import { generateKeyMaterial, hashSecret, verifySecret } from './secrets';

describe('secrets', () => {
  it('generates unique prefixes and secrets', () => {
    const a = generateKeyMaterial();
    const b = generateKeyMaterial();
    expect(a.prefix).not.toEqual(b.prefix);
    expect(a.secret).not.toEqual(b.secret);
    expect(a.prefix.startsWith('ak_')).toBe(true);
  });

  it('hashes with a per-secret random salt', async () => {
    const hashA = await hashSecret('same-secret');
    const hashB = await hashSecret('same-secret');
    // Different salts => different stored hashes for the same secret.
    expect(hashA).not.toEqual(hashB);
    expect(hashA).toMatch(/^[0-9a-f]+:[0-9a-f]+$/);
  });

  it('verifies a correct secret and rejects a wrong one', async () => {
    const secret = 'super-secret-value';
    const hash = await hashSecret(secret);

    await expect(verifySecret(secret, hash)).resolves.toBe(true);
    await expect(verifySecret('wrong', hash)).resolves.toBe(false);
  });

  it('rejects when the stored hash is malformed', async () => {
    await expect(verifySecret('whatever', 'not-a-hash')).resolves.toBe(false);
  });
});
