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

import { useCallback, useEffect, useState } from 'react';
import {
  Content,
  Header,
  InfoCard,
  Page,
  Progress,
  Table,
  TableColumn,
  WarningPanel,
} from '@backstage/core-components';
import { useApi, fetchApiRef } from '@backstage/frontend-plugin-api';
import { Alert, Button, Flex, Text, TextField } from '@backstage/ui';
import { ApiKeyMetadata } from '@internal/plugin-api-keys-common';
import { checkAccess, createKey, listKeys, revokeKey } from '../../api';

function formatDate(value?: string): string {
  return value ? new Date(value).toLocaleString() : '—';
}

function copyToClipboard(value: string): void {
  window.navigator.clipboard?.writeText(value);
}

type CreatedCredential = { prefix: string; secret: string };

export const ApiKeysPage = () => {
  const { fetch } = useApi(fetchApiRef);

  const [access, setAccess] = useState<boolean | undefined>(undefined);
  const [keys, setKeys] = useState<ApiKeyMetadata[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | undefined>();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<CreatedCredential | undefined>();
  const [showRevoked, setShowRevoked] = useState(false);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(undefined);
    try {
      const allowed = await checkAccess(fetch);
      setAccess(allowed);
      if (allowed) {
        const result = await listKeys(fetch, showRevoked);
        setKeys(result.items);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [fetch, showRevoked]);

  useEffect(() => {
    reload();
  }, [reload]);

  const onCreate = useCallback(async () => {
    if (!name.trim()) {
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      const result = await createKey(fetch, name.trim());
      setCreated({ prefix: result.apiKey.prefix, secret: result.secret });
      setName('');
      await reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }, [fetch, name, reload]);

  const onRevoke = useCallback(
    async (id: string) => {
      setBusy(true);
      setError(undefined);
      try {
        await revokeKey(fetch, id);
        await reload();
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      } finally {
        setBusy(false);
      }
    },
    [fetch, reload],
  );

  const columns: TableColumn<ApiKeyMetadata>[] = [
    { title: 'Name', field: 'name' },
    { title: 'API key', field: 'prefix' },
    {
      title: 'Status',
      field: 'revokedAt',
      render: row => (row.revokedAt ? 'Revoked' : 'Active'),
    },
    {
      title: 'Created',
      field: 'createdAt',
      render: row => formatDate(row.createdAt),
    },
    {
      title: 'Last used',
      field: 'lastUsedAt',
      render: row => formatDate(row.lastUsedAt),
    },
    {
      title: 'Actions',
      sorting: false,
      render: row =>
        row.revokedAt ? null : (
          <Button
            variant="secondary"
            size="small"
            destructive
            isPending={busy}
            onPress={() => onRevoke(row.id)}
          >
            Revoke
          </Button>
        ),
    },
  ];

  let body: JSX.Element;
  if (loading && access === undefined) {
    body = <Progress />;
  } else if (access === false) {
    body = (
      <WarningPanel
        severity="info"
        title="You don't have access to API keys"
        message="Ask an administrator to add you to a group that is allowed to manage API keys."
      />
    );
  } else {
    body = (
      <Flex direction="column" gap="4">
        {error && <Alert status="danger" title="Error" description={error} />}
        {created && (
          <Alert
            status="warning"
            title="Copy your credentials now — the secret is shown only once"
            description={
              <Flex direction="column" gap="1">
                <Text>
                  API key: <code>{created.prefix}</code>
                </Text>
                <Text>
                  Secret: <code>{created.secret}</code>
                </Text>
              </Flex>
            }
            customActions={
              <Flex gap="2">
                <Button
                  size="small"
                  variant="secondary"
                  onPress={() => copyToClipboard(created.prefix)}
                >
                  Copy key
                </Button>
                <Button
                  size="small"
                  variant="secondary"
                  onPress={() => copyToClipboard(created.secret)}
                >
                  Copy secret
                </Button>
              </Flex>
            }
          />
        )}
        <InfoCard title="Create a new key">
          <Flex align="end" gap="2">
            <TextField
              label="Name"
              placeholder="e.g. CI pipeline"
              value={name}
              onChange={setName}
            />
            <Button
              variant="primary"
              isPending={busy}
              isDisabled={!name.trim()}
              onPress={onCreate}
            >
              Create key
            </Button>
          </Flex>
        </InfoCard>
        <Flex gap="2">
          <Button
            variant="tertiary"
            size="small"
            onPress={() => setShowRevoked(value => !value)}
          >
            {showRevoked ? 'Hide revoked keys' : 'Show revoked keys'}
          </Button>
        </Flex>
        <Table<ApiKeyMetadata>
          title={
            showRevoked ? 'Your API keys (incl. revoked)' : 'Your API keys'
          }
          options={{ paging: false, search: false, padding: 'dense' }}
          columns={columns}
          data={keys}
          emptyContent={<div>You have no API keys.</div>}
        />
      </Flex>
    );
  }

  return (
    <Page themeId="tool">
      <Header
        title="API Keys"
        subtitle="Create and manage keys for programmatic access"
      />
      <Content>{body}</Content>
    </Page>
  );
};
