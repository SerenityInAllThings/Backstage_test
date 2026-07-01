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

import { SidebarItem } from '@backstage/core-components';
import { useApi, fetchApiRef } from '@backstage/frontend-plugin-api';
import { RiShieldKeyholeLine } from '@remixicon/react';
import useAsync from 'react-use/esm/useAsync';
import { checkAccess } from '../../api';
import { adminRoutePath } from '../../routes';

/**
 * Sidebar item for the API key admin page. Hidden until the access check
 * resolves and stays hidden for users who are not allowed to access the page.
 */
export const AdminSidebarItem = () => {
  const { fetch } = useApi(fetchApiRef);
  const { value: hasAccess } = useAsync(() => checkAccess(fetch), [fetch]);

  if (!hasAccess) {
    return null;
  }

  return (
    <SidebarItem
      icon={() => <RiShieldKeyholeLine />}
      to={adminRoutePath}
      text="API Key Admin"
    />
  );
};
