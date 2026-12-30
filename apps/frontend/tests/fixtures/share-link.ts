import type { Page } from '@playwright/test';

const user = { id: 'me', name: 'Alex', email: 'alex@example.test' };
const schemas = ['Main', 'Catalog', 'Archive'].map((name) => ({
  id: name.toLowerCase(),
  name,
  projectId: 'p1',
  charset: 'utf8mb4',
  collation: 'utf8mb4_general_ci',
}));

function table(id: string, x: number, schemaId = 'main') {
  return {
    table: { id, name: id, schemaId, extra: { position: { x, y: 0 } } },
    columns: (id === 'orders' ? ['id', 'customer_id'] : ['id']).map((name) => ({
      id: name,
      name,
      dataType: 'BIGINT',
      typeArguments: {},
    })),
    constraints: [],
    indexes: [],
    relationships:
      id === 'orders'
        ? [
            {
              relationship: {
                id: 'customer_orders',
                fkTableId: id,
                pkTableId: 'customers',
                name: '',
                kind: 'NON_IDENTIFYING',
                cardinality: 'ONE_TO_MANY',
                extra: {},
              },
              columns: [{ fkColumnId: 'customer_id', pkColumnId: 'id' }],
            },
          ]
        : [],
  };
}

const productColumns = [
  { name: 'id', dataType: 'BIGINT', type: 'BTREE', sortDirection: 'DESC' },
  { name: 'title', dataType: 'TEXT', type: 'FULLTEXT', sortDirection: 'ASC' },
  {
    name: 'location',
    dataType: 'POINT',
    type: 'SPATIAL',
    sortDirection: 'ASC',
  },
];

const snapshots = {
  main: {
    customers: {
      ...table('customers', 0),
      columns: Array.from({ length: 20 }, (_, i) => ({
        id: i === 0 ? 'id' : `column_${i}`,
        name: i === 0 ? 'id' : `column_${i}`,
        dataType: 'BIGINT',
        typeArguments: {},
      })),
    },
    orders: table('orders', 440),
  },
  catalog: {
    products: {
      ...table('products', 0, 'catalog'),
      columns: productColumns.map(({ name, dataType }) => ({
        id: name,
        name,
        dataType,
        typeArguments: {},
      })),
      indexes: productColumns.map(({ name, type, sortDirection }) => ({
        index: { id: type, name: `idx_${name}`, tableId: 'products', type },
        columns: [
          { id: name, indexId: type, columnId: name, seqNo: 1, sortDirection },
        ],
      })),
    },
  },
  archive: {},
};

const snapshot = (id: keyof typeof snapshots) => ({
  currentRevision: 1,
  snapshots: snapshots[id],
});

type Visitor = 'guest' | 'outsider' | 'ADMIN' | 'EDITOR' | 'VIEWER';

export async function mockShare(page: Page, visitor: Visitor = 'guest') {
  const requests: string[] = [];
  const patches: boolean[] = [];
  const sockets: string[] = [];
  const credentials: string[] = [];
  const headers = {
    authorization: 'Bearer test',
    'access-control-expose-headers': 'Authorization',
  };
  let link: { code: string | null; isActive: boolean } = {
    code: null,
    isActive: false,
  };
  page.on('websocket', (socket) => {
    if (socket.url().includes('/ws/collaboration')) sockets.push(socket.url());
  });
  await page.route('**/api/v1.0/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.split('/api/v1.0')[1];
    const send = (json: unknown, status = 200) =>
      route.fulfill({ json, status });
    requests.push(request.method() + ' ' + path);
    if (path.startsWith('/share/') && request.headers().authorization)
      credentials.push(path);
    if (path === '/users/refresh')
      return visitor === 'guest'
        ? send({}, 401)
        : route.fulfill({ json: {}, headers });
    if (path === '/users/login' || path === '/oauth/github/authorize') {
      visitor = 'outsider';
      if (path === '/users/login')
        return route.fulfill({ json: user, headers });
      const callback = new URL('/oauth/callback', page.url());
      return route.fulfill({
        contentType: 'text/html',
        body: `<script>location.replace('${callback.href}')</script>`,
      });
    }
    if (path === '/users') return send(user);
    if (path === '/share/demo')
      return send({
        projectId: 'p1',
        projectName: 'Storefront',
        description: null,
      });
    if (path === '/share/demo/erd')
      return send({
        schemas,
        initialSchemaId: 'main',
        initialSnapshot: snapshot('main'),
      });
    for (const id of ['main', 'catalog', 'archive'] as const) {
      if (path === '/share/demo/schemas/' + id + '/snapshots')
        return send(snapshot(id));
    }
    if (path === '/projects/p1') {
      if (visitor === 'outsider' || visitor === 'guest')
        return send({ code: 'PROJECT_ACCESS_DENIED' }, 403);
      return send({
        id: 'p1',
        name: 'Storefront',
        workspaceId: 'w1',
        dbVendorId: 1,
        currentUserRole: visitor,
      });
    }
    if (path === '/projects/p1/share-link') {
      if (request.method() === 'PATCH') {
        const { isActive } = request.postDataJSON();
        patches.push(isActive);
        link = { code: 'demo', isActive };
      }
      return send(link);
    }
    if (path.endsWith('/schemas')) return send([schemas[0]]);
    if (path.endsWith('/snapshots')) return send(snapshot('main'));
    if (path.includes('/memos')) return send([]);
    if (path.endsWith('/members'))
      return send({
        content: [
          {
            userId: user.id,
            userName: user.name,
            userEmail: user.email,
            role: visitor,
            projectId: 'p1',
          },
        ],
        totalElements: 1,
        totalPages: 1,
      });
    return send({ content: [], totalElements: 0, totalPages: 0 });
  });
  return { requests, patches, sockets, credentials };
}
