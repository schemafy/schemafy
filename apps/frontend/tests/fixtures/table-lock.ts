import { randomUUID } from 'node:crypto';
import { expect, test as base, type Page } from '@playwright/test';

// Run against the local API (SMTP disabled), BFF and Redis.
const api = 'http://localhost:4000/api/v1.0';

async function register(page: Page, name: string) {
  const email = `canvas-${randomUUID()}@example.com`;
  const response = await page.request.post(
    'http://localhost:8080/public/api/v1.0/users/signup',
    {
      data: { email, name, password: 'Canvas123!' },
    },
  );
  await expect(response).toBeOK();
  const headers = { Authorization: response.headers().authorization };
  return { email, headers };
}

export async function openCanvas(page: Page, projectId: string) {
  const ready = new Promise<string>((resolve) => {
    page.on('websocket', (ws) => {
      if (!ws.url().includes('/ws/collaboration')) return;
      ws.on('framereceived', ({ payload }) => {
        const message = JSON.parse(payload.toString());
        if (message.type === 'SESSION_READY') resolve(message.sessionId);
      });
    });
  });
  await page.goto(`/project/${projectId}`);
  await expect(page.locator('.react-flow__node').first()).toBeVisible();
  return ready;
}

export const test = base.extend<{
  diagram: {
    projectId: string;
    user: string;
    orders: string;
    invite: (editor: Page) => Promise<void>;
    connect: () => Promise<string>;
  };
}>({
  diagram: async ({ page }, runTest) => {
    const { headers } = await register(page, 'Alice');
    async function post(path: string, data: object) {
      const res = await page.request.post(api + path, {
        headers: { ...headers, 'X-Client-Op-Id': randomUUID() },
        data,
      });
      await expect(res).toBeOK();
      return res.json();
    }
    const workspace = await post('/workspaces', { name: 'Canvas tests' });
    try {
      const { id: projectId } = await post(
        `/workspaces/${workspace.id}/projects`,
        { name: 'Diagram', dbVendorId: 1 },
      );
      const { data: schema } = await post('/schemas', {
        projectId,
        name: 'demo',
      });
      const table = async (name: string, x: number, y: number) =>
        (
          await post('/tables', {
            schemaId: schema.id,
            name,
            charset: '',
            collation: '',
            extra: { position: { x, y } },
          })
        ).data.id;
      const user = await table('User', 380, 150);
      const orders = await table('Orders', 855, 255);
      await runTest({
        projectId,
        user,
        orders,
        async invite(editor) {
          const bob = await register(editor, 'Bob');
          const invitation = await post(`/projects/${projectId}/invitations`, {
            email: bob.email,
            role: 'EDITOR',
          });
          await expect(
            await editor.request.patch(
              `${api}/projects/invitations/${invitation.id}/accept`,
              { headers: bob.headers },
            ),
          ).toBeOK();
        },
        async connect() {
          const { data: column } = await post('/columns', {
            tableId: user,
            name: 'id',
            dataType: 'INT',
            autoIncrement: false,
            charset: '',
            collation: '',
          });
          await post('/constraints', {
            tableId: user,
            name: 'pk_user',
            kind: 'PRIMARY_KEY',
            columns: [{ columnId: column.id, seqNo: 0 }],
          });
          const { data } = await post('/relationships', {
            pkTableId: user,
            fkTableId: orders,
            kind: 'IDENTIFYING',
            cardinality: 'ONE_TO_MANY',
          });
          return data.id;
        },
      });
    } finally {
      await expect(
        await page.request.delete(`${api}/workspaces/${workspace.id}`, {
          headers,
        }),
      ).toBeOK();
    }
  },
});
