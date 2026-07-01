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
  mockServices,
  ServiceFactoryTester,
} from '@backstage/backend-test-utils';
import { PluginTokenHandler } from '@backstage/backend-defaults/auth';
import { apiKeysTokenHandlerDecorator } from './apiKeysTokenHandlerDecorator';
import { mintExchangeToken } from '../token/tokenSigning';

const SECRET = 'shared-decorator-secret';

const innerVerify = jest.fn();
const inner: PluginTokenHandler = {
  verifyToken: innerVerify,
  issueToken: jest.fn(),
};

async function getDecorator(secret?: string) {
  const tester = ServiceFactoryTester.from(apiKeysTokenHandlerDecorator, {
    dependencies: [
      mockServices.logger.factory(),
      mockServices.rootConfig.factory({
        data: secret ? { apiKeys: { tokenSigning: { secret } } } : {},
      }),
    ],
  });
  const decorate = await tester.getSubject();
  return decorate(inner);
}

describe('apiKeysTokenHandlerDecorator', () => {
  beforeEach(() => jest.clearAllMocks());

  it('verifies an exchanged token into a service subject for the owner', async () => {
    const wrapped = await getDecorator(SECRET);
    const { token } = await mintExchangeToken({
      owner: 'user:default/jane',
      secret: SECRET,
    });

    await expect(wrapped.verifyToken(token)).resolves.toEqual({
      subject: 'api-key:user:default/jane',
    });
    expect(innerVerify).not.toHaveBeenCalled();
  });

  it('delegates non-api-key tokens to the wrapped handler', async () => {
    const wrapped = await getDecorator(SECRET);
    innerVerify.mockResolvedValue({ subject: 'plugin:catalog' });

    await expect(wrapped.verifyToken('some.other.token')).resolves.toEqual({
      subject: 'plugin:catalog',
    });
    expect(innerVerify).toHaveBeenCalledWith('some.other.token');
  });

  it('rejects an exchanged token signed with the wrong secret', async () => {
    const wrapped = await getDecorator(SECRET);
    const { token } = await mintExchangeToken({
      owner: 'user:default/jane',
      secret: 'a-different-secret',
    });

    await expect(wrapped.verifyToken(token)).resolves.toBeUndefined();
    expect(innerVerify).not.toHaveBeenCalled();
  });

  it('delegates everything when no secret is configured', async () => {
    const wrapped = await getDecorator(undefined);
    const { token } = await mintExchangeToken({
      owner: 'user:default/jane',
      secret: SECRET,
    });
    innerVerify.mockResolvedValue(undefined);

    await expect(wrapped.verifyToken(token)).resolves.toBeUndefined();
    expect(innerVerify).toHaveBeenCalledWith(token);
  });
});
