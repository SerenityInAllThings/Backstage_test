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
  LoggerService,
  SchedulerService,
  SchedulerServiceTaskScheduleDefinition,
} from '@backstage/backend-plugin-api';
import { HumanDuration, durationToMilliseconds } from '@backstage/types';
import { UsageStore } from '../database/UsageStore';

/**
 * Periodically deletes usage records older than the configured TTL so storage
 * stays bounded over time.
 */
export class UsageCleaner {
  constructor(
    private readonly scheduler: SchedulerService,
    private readonly logger: LoggerService,
    private readonly store: UsageStore,
    private readonly ttl: HumanDuration,
    private readonly frequency: HumanDuration,
  ) {}

  async schedule(): Promise<void> {
    const definition: SchedulerServiceTaskScheduleDefinition = {
      frequency: this.frequency,
      timeout: { minutes: 10 },
      initialDelay: { minutes: 1 },
      scope: 'global',
    };
    const runner = this.scheduler.createScheduledTaskRunner(definition);
    await runner.run({
      id: 'api-key-usage-cleanup',
      fn: async () => {
        await this.cleanup();
      },
    });
  }

  /** Deletes records older than the TTL. Returns the number deleted. */
  async cleanup(): Promise<number> {
    const cutoff = new Date(Date.now() - durationToMilliseconds(this.ttl));
    try {
      const deleted = await this.store.deleteOlderThan(cutoff);
      this.logger.info(
        `API key usage cleanup removed ${deleted} record(s) older than ${cutoff.toISOString()}`,
      );
      return deleted;
    } catch (error) {
      this.logger.error(`API key usage cleanup failed: ${error}`);
      throw error;
    }
  }
}
