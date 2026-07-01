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

import { useEffect, useState } from 'react';
import {
  Content,
  ContentHeader,
  Header,
  Page,
  Progress,
  Table,
  TableColumn,
  WarningPanel,
} from '@backstage/core-components';
import { useApi, fetchApiRef } from '@backstage/frontend-plugin-api';
import { Alert, Flex } from '@backstage/ui';
import {
  ApiKeyUsageRecord,
  ApiKeyUserSummary,
} from '@internal/plugin-api-keys-common';
import { checkAccess, listUsage, listUsers } from '../../api';

const USAGE_PAGE_SIZE = 200;

function formatDate(value?: string): string {
  return value ? new Date(value).toLocaleString() : '—';
}

const usageColumns: TableColumn<ApiKeyUsageRecord>[] = [
  {
    title: 'Time',
    field: 'timestamp',
    defaultSort: 'desc',
    render: row => formatDate(row.timestamp),
  },
  { title: 'User', field: 'userEntityRef' },
  { title: 'Method', field: 'method' },
  { title: 'Path', field: 'path' },
  { title: 'Key', field: 'apiKeyId' },
  {
    title: 'Body',
    field: 'body',
    sorting: false,
    render: row =>
      row.body ? (
        <code style={{ wordBreak: 'break-all' }}>{row.body}</code>
      ) : (
        '—'
      ),
  },
];

const userColumns: TableColumn<ApiKeyUserSummary>[] = [
  { title: 'User', field: 'userEntityRef' },
  { title: 'Active keys', field: 'activeKeyCount', type: 'numeric' },
  {
    title: 'Last used',
    field: 'lastUsedAt',
    render: row => formatDate(row.lastUsedAt),
  },
  {
    title: 'Last endpoint',
    field: 'lastUsedEndpoint',
    render: row => row.lastUsedEndpoint ?? '—',
  },
];

export const AdminPage = () => {
  const { fetch } = useApi(fetchApiRef);

  const [access, setAccess] = useState<boolean | undefined>(undefined);
  const [usage, setUsage] = useState<ApiKeyUsageRecord[]>([]);
  const [users, setUsers] = useState<ApiKeyUserSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | undefined>();

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(undefined);
      try {
        const allowed = await checkAccess(fetch);
        if (cancelled) return;
        setAccess(allowed);
        if (allowed) {
          const [usageResult, usersResult] = await Promise.all([
            listUsage(fetch, { limit: USAGE_PAGE_SIZE, offset: 0 }),
            listUsers(fetch),
          ]);
          if (cancelled) return;
          setUsage(usageResult.items);
          setUsers(usersResult.items);
        }
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : String(e));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [fetch]);

  let body: JSX.Element;
  if (loading && access === undefined) {
    body = <Progress />;
  } else if (access === false) {
    body = (
      <WarningPanel
        severity="info"
        title="You don't have access to API key administration"
        message="Ask an administrator to add you to a group that is allowed to access this page."
      />
    );
  } else {
    body = (
      <Flex direction="column" gap="4">
        {error && <Alert status="danger" title="Error" description={error} />}
        <ContentHeader title="API key usage" />
        <Table<ApiKeyUsageRecord>
          title={`Usage (latest ${USAGE_PAGE_SIZE})`}
          options={{
            paging: true,
            pageSize: 20,
            search: true,
            padding: 'dense',
          }}
          columns={usageColumns}
          data={usage}
          emptyContent={<div>No API key usage recorded yet.</div>}
        />
        <Table<ApiKeyUserSummary>
          title="Users with API keys"
          options={{
            paging: true,
            pageSize: 10,
            search: true,
            padding: 'dense',
          }}
          columns={userColumns}
          data={users}
          emptyContent={<div>No users have created API keys yet.</div>}
        />
      </Flex>
    );
  }

  return (
    <Page themeId="tool">
      <Header
        title="API Key Administration"
        subtitle="Usage of API keys across the platform"
      />
      <Content>{body}</Content>
    </Page>
  );
};
