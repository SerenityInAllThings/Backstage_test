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

import { useCallback, useMemo, useState } from 'react';
import { Content, Header, Page } from '@backstage/core-components';
import { useApi } from '@backstage/core-plugin-api';
import {
  Button,
  Cell,
  CellText,
  ColumnConfig,
  Flex,
  Table,
  Text,
  useTable,
} from '@backstage/ui';
import { Navigate } from 'react-router-dom';
import useAsync from 'react-use/lib/useAsync';
import { ApiKey, apiKeysApiRef } from '../../api';
import { useApiKeysAccess } from '../useApiKeysAccess';
import { CreateKeyDialog } from '../CreateKeyDialog/CreateKeyDialog';

const formatDate = (value: string | null) =>
  value ? new Date(value).toLocaleString() : 'Never';

function ApiKeysContent() {
  const api = useApi(apiKeysApiRef);
  const [refreshToken, setRefreshToken] = useState(0);
  const [dialogOpen, setDialogOpen] = useState(false);

  const refresh = useCallback(() => setRefreshToken(t => t + 1), []);

  const { value, loading, error } = useAsync(
    () => api.listKeys(),
    [api, refreshToken],
  );
  const data = useMemo(() => value ?? [], [value]);

  const handleRevoke = useCallback(
    async (key: ApiKey) => {
      // eslint-disable-next-line no-alert
      const confirmed = window.confirm(
        `Revoke API key "${key.name}"? This cannot be undone.`,
      );
      if (!confirmed) {
        return;
      }
      await api.revokeKey(key.id);
      refresh();
    },
    [api, refresh],
  );

  const columns: ColumnConfig<ApiKey>[] = useMemo(
    () => [
      {
        id: 'name',
        label: 'Name',
        isRowHeader: true,
        cell: key => <CellText title={key.name} />,
      },
      {
        id: 'createdAt',
        label: 'Created',
        cell: key => <CellText title={formatDate(key.createdAt)} />,
      },
      {
        id: 'lastUsedAt',
        label: 'Last used',
        cell: key => <CellText title={formatDate(key.lastUsedAt)} />,
      },
      {
        id: 'actions',
        label: 'Actions',
        cell: key => (
          <Cell>
            <Button
              variant="tertiary"
              size="small"
              destructive
              onPress={() => handleRevoke(key)}
            >
              Revoke
            </Button>
          </Cell>
        ),
      },
    ],
    [handleRevoke],
  );

  const { tableProps } = useTable<ApiKey>({
    mode: 'complete',
    data,
    paginationOptions: { type: 'none' },
  });

  return (
    <Flex direction="column" gap="4">
      <Flex justify="end">
        <Button variant="primary" onPress={() => setDialogOpen(true)}>
          Create key
        </Button>
      </Flex>

      <Table
        columnConfig={columns}
        {...tableProps}
        isPending={loading}
        error={error}
        emptyState={
          <Text>
            You don't have any API keys yet. Create one to authenticate
            programmatically.
          </Text>
        }
      />

      <CreateKeyDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        onCreated={refresh}
        createKey={name => api.createKey(name)}
      />
    </Flex>
  );
}

export function ApiKeysPage() {
  const { allowed, loading } = useApiKeysAccess();

  // Send users who aren't allowed to manage API keys back to the home page.
  if (!loading && allowed === false) {
    return <Navigate to="/" replace />;
  }

  return (
    <Page themeId="tool">
      <Header
        title="API Keys"
        subtitle="Manage personal keys for programmatic access"
      />
      <Content>
        {loading ? <Text>Loading…</Text> : allowed && <ApiKeysContent />}
      </Content>
    </Page>
  );
}
