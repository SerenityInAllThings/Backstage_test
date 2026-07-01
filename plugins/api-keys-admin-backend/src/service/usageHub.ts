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

/** A usage event awaiting an id and persistence. */
export interface PendingUsage {
  apiKeyId: string;
  userEntityRef: string;
  path: string;
  method: string;
  body?: string;
  timestamp: Date;
}

const MAX_BUFFER = 1000;

/**
 * In-process bridge between the global usage middleware (which runs at
 * backend-config time and has no database) and the admin plugin (which owns the
 * database). The middleware emits; the plugin subscribes and persists.
 *
 * Events emitted before a subscriber attaches are buffered (bounded) and
 * flushed on subscribe, so usage during early startup is not lost.
 */
export class UsageHub {
  #subscriber?: (usage: PendingUsage) => void;
  #buffer: PendingUsage[] = [];
  #dropped = 0;

  emit(usage: PendingUsage): void {
    if (this.#subscriber) {
      this.#subscriber(usage);
      return;
    }
    if (this.#buffer.length >= MAX_BUFFER) {
      this.#dropped += 1;
      return;
    }
    this.#buffer.push(usage);
  }

  subscribe(handler: (usage: PendingUsage) => void): () => void {
    this.#subscriber = handler;
    const pending = this.#buffer;
    this.#buffer = [];
    for (const usage of pending) {
      handler(usage);
    }
    return () => {
      if (this.#subscriber === handler) {
        this.#subscriber = undefined;
      }
    };
  }

  /** Number of events dropped because the buffer was full before subscribe. */
  get droppedCount(): number {
    return this.#dropped;
  }
}

/**
 * Shared singleton. Both the middleware and the plugin import this same module,
 * so they communicate through the same instance within a single backend
 * process.
 */
export const usageHub = new UsageHub();
