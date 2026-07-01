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
  Alert,
  Button,
  Dialog,
  DialogBody,
  DialogFooter,
  DialogHeader,
  Flex,
  Text,
  TextField,
} from '@backstage/ui';
import { ResponseError } from '@backstage/errors';
import { CreatedApiKey } from '../../api';

/** Surfaces the server-provided message rather than the generic HTTP status. */
function getErrorMessage(error: unknown): string {
  if (error instanceof ResponseError) {
    return error.body?.error?.message || error.cause?.message || error.message;
  }
  return error instanceof Error ? error.message : String(error);
}

export interface CreateKeyDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Called when a key is successfully created, so the parent can refresh. */
  onCreated: () => void;
  createKey: (name: string) => Promise<CreatedApiKey>;
}

export function CreateKeyDialog(props: CreateKeyDialogProps) {
  const { open, onOpenChange, onCreated, createKey } = props;
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const [created, setCreated] = useState<CreatedApiKey | undefined>();

  // Reset all transient state whenever the dialog is closed.
  useEffect(() => {
    if (!open) {
      setName('');
      setBusy(false);
      setError(undefined);
      setCreated(undefined);
    }
  }, [open]);

  const handleCreate = async () => {
    setBusy(true);
    setError(undefined);
    try {
      const result = await createKey(name.trim());
      setCreated(result);
      onCreated();
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const copy = (value: string) => window.navigator.clipboard?.writeText(value);

  return (
    <Dialog isOpen={open} onOpenChange={onOpenChange} width={520}>
      {created ? (
        <>
          <DialogHeader>API key created</DialogHeader>
          <DialogBody>
            <Flex direction="column" gap="4">
              <Text>
                Copy your key id and secret now. For your security, the secret
                will not be shown again.
              </Text>
              <Flex direction="column" gap="2">
                <TextField label="Key ID" value={created.keyId} isReadOnly />
                <Button
                  variant="secondary"
                  size="small"
                  onPress={() => copy(created.keyId)}
                >
                  Copy key ID
                </Button>
              </Flex>
              <Flex direction="column" gap="2">
                <TextField label="Secret" value={created.secret} isReadOnly />
                <Button
                  variant="secondary"
                  size="small"
                  onPress={() => copy(created.secret)}
                >
                  Copy secret
                </Button>
              </Flex>
            </Flex>
          </DialogBody>
          <DialogFooter>
            <Button variant="primary" onPress={() => onOpenChange(false)}>
              Done
            </Button>
          </DialogFooter>
        </>
      ) : (
        <>
          <DialogHeader>Create a new API key</DialogHeader>
          <DialogBody>
            <Flex direction="column" gap="4">
              {error && (
                <Alert
                  status="danger"
                  title="Couldn't create the API key"
                  description={error}
                />
              )}
              <TextField
                label="Name"
                placeholder="e.g. CI pipeline"
                value={name}
                onChange={setName}
                description="A label to help you recognise this key later."
              />
            </Flex>
          </DialogBody>
          <DialogFooter>
            <Button
              variant="secondary"
              onPress={() => onOpenChange(false)}
              isDisabled={busy}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              onPress={handleCreate}
              isPending={busy}
              isDisabled={!name.trim()}
            >
              Create
            </Button>
          </DialogFooter>
        </>
      )}
    </Dialog>
  );
}
