import { expect, test, type Page } from '@playwright/test';
import { mockShare } from './fixtures/share-link';

const selectSchema = async (page: Page, name: string) => {
  await page.getByRole('combobox', { name: 'Schema' }).click();
  await page.getByRole('option', { name }).click();
};

test('비로그인 방문자는 초기 응답 하나로 ERD와 미니맵을 보고 키보드로 스키마를 전환한다', async ({
  page,
}) => {
  const { requests, sockets, credentials } = await mockShare(page);
  await page.setViewportSize({ width: 360, height: 720 });
  await page.goto('/share/demo');
  const header = page.getByRole('banner');
  const select = header.getByRole('combobox', { name: 'Schema' });
  await expect(select).toHaveText('Main');
  await expect(header.getByRole('link', { name: 'Sign In' })).toBeVisible();
  await expect(header.getByText('Get Started')).toHaveCount(0);
  await expect(page.locator('.react-flow__minimap-node')).toHaveCount(2);
  await expect(page.locator('.react-flow__edge')).toHaveCount(1);
  await expect(page.getByText('customer_id')).toBeVisible();
  await expect(page.getByTestId('toolbar-table')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    360,
  );
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await select.press('Enter');
  await expect(page.getByRole('option', { name: 'Main' })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('option', { name: 'Catalog' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByText('products')).toBeVisible();
  await expect(page.locator('.react-flow__minimap-node')).toHaveCount(1);
  await selectSchema(page, 'Archive');
  await expect(page.getByText('This schema has no tables.')).toBeVisible();
  expect(requests.sort()).toEqual(
    [
      'POST /users/refresh',
      'GET /share/demo',
      'GET /share/demo/erd',
      'GET /share/demo/schemas/catalog/snapshots',
      'GET /share/demo/schemas/archive/snapshots',
    ].sort(),
  );
  expect(sockets).toEqual([]);
  expect(credentials).toEqual([]);
});

test('긴 테이블 위에서 휠을 내리면 캔버스 배율을 유지하며 컬럼이 스크롤된다', async ({
  page,
}) => {
  await mockShare(page);
  await page.goto('/share/demo');
  const columns = page.locator('[data-id="customers"] .nowheel');
  const viewport = page.locator('.react-flow__viewport');
  await columns.hover();
  const transform = await viewport.evaluate((el) => el.style.transform);
  await page.mouse.wheel(0, 400);
  await expect
    .poll(() => columns.evaluate((el) => el.scrollTop))
    .toBeGreaterThan(0);
  expect(await viewport.evaluate((el) => el.style.transform)).toBe(transform);
});

test('공개 ERD에서는 BTREE 인덱스에만 정렬 방향을 표시한다', async ({
  page,
}) => {
  await mockShare(page);
  await page.goto('/share/demo');
  await selectSchema(page, 'Catalog');
  const table = page.locator('.react-flow__node');
  await expect(table).toContainText('idx_id (id DESC)');
  await expect(table).toContainText('idx_title (title) USING FULLTEXT');
  await expect(table).toContainText('idx_location (location) USING SPATIAL');
});

for (const login of ['email', 'GitHub']) {
  test(
    login +
      ' 로그인 후 원래 공유 링크를 재검증하고 비멤버는 공개 화면으로 돌아온다',
    async ({ page }) => {
      const { requests, credentials, sockets } = await mockShare(page);
      await page.goto('/share/demo');
      await page.getByRole('link', { name: 'Sign In' }).click();
      if (login === 'GitHub')
        await page
          .getByRole('button', { name: 'Continue with GitHub' })
          .click();
      else {
        await page.locator('input[name=email]').fill('alex@example.test');
        await page.locator('input[name=password]').fill('password123');
        await page.locator('button[type=submit]').click();
      }
      await expect(page.getByRole('link', { name: 'Projects' })).toBeVisible();
      await expect(page).toHaveURL(/\/share\/demo$/);
      await expect(page.getByText('customers')).toBeVisible();
      expect(requests.filter((r) => r === 'GET /share/demo')).toHaveLength(2);
      expect(requests.filter((r) => r.includes('/projects/'))).toEqual([
        'GET /projects/p1',
      ]);
      expect(credentials).toEqual([]);
      expect(sockets).toEqual([]);
    },
  );
}

for (const role of ['VIEWER', 'EDITOR'] as const) {
  test(
    role + ' 멤버는 공개 ERD와 관리 API 호출 없이 프로젝트로 이동한다',
    async ({ page }) => {
      const { requests } = await mockShare(page, role);
      await page.goto('/share/demo');
      await expect(page).toHaveURL(/\/project\/p1$/);
      await expect(
        page.getByText('customers', { exact: true }).first(),
      ).toBeVisible();
      await page.getByRole('button', { name: 'Share', exact: true }).click();
      await expect(
        page.getByText('Share project', { exact: true }),
      ).toBeVisible();
      await expect(page.getByText('Link sharing', { exact: true })).toHaveCount(
        0,
      );
      expect(requests).not.toContain('GET /share/demo/erd');
      expect(requests).not.toContain('GET /projects/p1/share-link');
    },
  );
}

test('ADMIN은 복사 실패 후 재발급 없이 복사하고 OFF 취소·확정 후 동일 링크를 다시 켠다', async ({
  page,
}) => {
  const { patches } = await mockShare(page, 'ADMIN');
  await page.addInitScript(() => {
    let first = true;
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (text: string) => {
          if (first) {
            first = false;
            throw new Error('Permission denied');
          }
          sessionStorage.setItem('copied', text);
        },
      },
    });
  });
  await page.goto('/share/demo');
  await expect(page).toHaveURL(/\/project\/p1$/);
  await page.getByRole('button', { name: 'Share', exact: true }).click();
  const copy = page.getByRole('button', { name: 'Copy link' });
  const toggle = page.getByRole('switch', { name: 'Link sharing' });
  const badge = page.getByText('Public', { exact: true });
  const input = page.getByLabel('Share link', { exact: true });
  await copy.click();
  await expect(page.getByText(/Could not copy the link/)).toBeVisible();
  await expect(badge).toBeVisible();
  await expect(toggle).toBeChecked();
  const url = await input.inputValue();
  expect(new URL(url).pathname).toBe('/share/demo');
  await copy.click();
  await expect(page.getByText('Link copied')).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem('copied'))).toBe(url);
  await toggle.click();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(toggle).toBeChecked();
  expect(patches).toEqual([true]);
  await toggle.click();
  await page.getByRole('button', { name: 'Turn off' }).click();
  await expect(copy).toBeDisabled();
  await expect(badge).toHaveCount(0);
  await toggle.click();
  await expect(badge).toBeVisible();
  await expect(input).toHaveValue(url);
  await expect(copy).toBeEnabled();
  expect(patches).toEqual([true, false, true]);
});

for (const [code, status, message] of [
  ['SHARE_LINK_NOT_FOUND', 404, 'Page not found'],
  ['PROJECT_NOT_FOUND', 404, 'Page not found'],
  ['SHARE_LINK_INVALID_LINK', 400, 'Link sharing is turned off'],
] as const) {
  test(
    code + '이면 멤버도 프로젝트나 ERD를 조회하지 않는다',
    async ({ page }) => {
      const { requests } = await mockShare(page, 'ADMIN');
      await page.route('**/api/v1.0/share/demo', (route) =>
        route.fulfill({ status, json: { code } }),
      );
      await page.goto('/share/demo');
      await expect(page.getByText(message)).toBeVisible();
      expect(requests).not.toContain('GET /projects/p1');
      expect(requests).not.toContain('GET /share/demo/erd');
    },
  );
}

test('열람 중 OFF 후 처음 스키마로 돌아와도 저장된 ERD가 노출되지 않는다', async ({
  page,
}) => {
  await mockShare(page);
  await page.goto('/share/demo');
  await selectSchema(page, 'Catalog');
  await expect(page.getByText('products')).toBeVisible();
  await page.route('**/share/demo/schemas/main/snapshots', (route) =>
    route.fulfill({ status: 400, json: { code: 'SHARE_LINK_INVALID_LINK' } }),
  );
  await selectSchema(page, 'Main');
  await expect(page.getByText('Link sharing is turned off')).toBeVisible();
  await expect(page.locator('.react-flow')).toHaveCount(0);
  await expect(page.getByRole('combobox')).toHaveCount(0);
});

test('전환 중 이전 요청이 늦어져도 마지막 선택을 유지한다', async ({
  page,
}) => {
  await mockShare(page);
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  const catalog = '**/share/demo/schemas/catalog/snapshots';
  await page.route(catalog, async (route) => {
    await pending;
    await route.fallback();
  });
  await page.goto('/share/demo');
  const started = page.waitForRequest(catalog);
  await selectSchema(page, 'Catalog');
  const request = await started;
  const settled = request.response();
  try {
    await selectSchema(page, 'Main');
    await expect(page.getByText('customers')).toBeVisible();
  } finally {
    release();
  }
  await settled;
  await expect(page.getByRole('combobox')).toHaveText('Main');
  await expect(page.getByText('products')).toHaveCount(0);
});

test('삭제된 스키마에서 재시도하면 목록을 갱신하고 빈 프로젝트를 유지한다', async ({
  page,
}) => {
  const { requests } = await mockShare(page);
  await page.goto('/share/demo');
  await expect(page.getByText('customers')).toBeVisible();
  await page.route('**/share/demo/schemas/catalog/snapshots', (route) =>
    route.fulfill({ status: 404, json: { code: 'SCHEMA_NOT_FOUND' } }),
  );
  await page.route('**/share/demo/erd', (route) =>
    route.fulfill({
      json: { schemas: [], initialSchemaId: null, initialSnapshot: null },
    }),
  );
  await selectSchema(page, 'Catalog');
  await expect(
    page.getByText('This schema is no longer available.'),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Retry' }).click();
  await expect(page.getByText('This project has no schemas.')).toBeVisible();
  await expect(page.getByRole('combobox')).toHaveCount(0);
  expect(
    requests.filter((r) => !r.startsWith('GET') && !r.endsWith('/refresh')),
  ).toEqual([]);
});

test('권한 확인 장애는 공개 열람으로 우회하지 않고 재시도한다', async ({
  page,
}) => {
  const { requests } = await mockShare(page, 'outsider');
  await page.route(
    '**/api/v1.0/projects/p1',
    (route) => route.fulfill({ status: 503, json: {} }),
    { times: 1 },
  );
  await page.goto('/share/demo');
  await expect(
    page.getByText('Could not verify access to this project.'),
  ).toBeVisible();
  expect(requests).not.toContain('GET /share/demo/erd');
  await page.getByRole('button', { name: 'Retry' }).click();
  await expect(page.getByText('customers')).toBeVisible();
  await page.reload();
  await expect(page.getByText('customers')).toBeVisible();
  expect(requests.filter((r) => r === 'GET /share/demo/erd')).toHaveLength(2);
});

test('링크 발급 실패 시 공개 표시와 링크가 생기지 않는다', async ({ page }) => {
  await mockShare(page, 'ADMIN');
  await page.route('**/projects/p1/share-link', (route) =>
    route.request().method() === 'PATCH'
      ? route.fulfill({
          status: 503,
          json: { code: 'SERVICE_UNAVAILABLE', category: 'SILENT' },
        })
      : route.fallback(),
  );
  await page.goto('/project/p1');
  await page.getByRole('button', { name: 'Share', exact: true }).click();
  const copy = page.getByRole('button', { name: 'Copy link' });
  const response = page.waitForResponse(
    (r) => r.url().endsWith('/share-link') && r.status() === 503,
  );
  await copy.click();
  await response;
  await expect(
    page.getByText('Could not turn on link sharing. Please try again.'),
  ).toBeVisible();
  await expect(copy).toBeEnabled();
  await expect(page.getByLabel('Share link', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Public', { exact: true })).toHaveCount(0);
});

test('공유 비활성화 실패 시 안내를 한 번 표시하고 공개 상태를 유지한다', async ({
  page,
}) => {
  await mockShare(page, 'ADMIN');
  await page.route('**/projects/p1/share-link', (route) =>
    route.request().method() === 'PATCH'
      ? route.fulfill({
          status: 503,
          json: { code: 'SERVICE_UNAVAILABLE', category: 'USER_FEEDBACK' },
        })
      : route.fulfill({ json: { code: 'demo', isActive: true } }),
  );
  await page.goto('/project/p1');
  await page.getByRole('button', { name: 'Share', exact: true }).click();
  const toggle = page.getByRole('switch', { name: 'Link sharing' });
  await toggle.click();
  await page.getByRole('button', { name: 'Turn off' }).click();
  await expect(
    page.getByText('Could not turn off link sharing. Please try again.'),
  ).toBeVisible();
  await expect(page.locator('[data-sonner-toast]')).toHaveCount(1);
  await expect(toggle).toBeChecked();
  await expect(toggle).toBeEnabled();
  await expect(page.getByText('Public', { exact: true })).toBeVisible();
});

test('세션 복원 장애를 비로그인으로 처리하지 않고 재시도 후 멤버로 이동한다', async ({
  page,
}) => {
  const { requests } = await mockShare(page, 'VIEWER');
  await page.route(
    '**/users/refresh',
    (route) => route.fulfill({ status: 503, json: {} }),
    { times: 1 },
  );
  await page.goto('/share/demo');
  await page.getByRole('button', { name: 'Retry' }).click();
  await expect(page).toHaveURL(/\/project\/p1$/);
  expect(requests).not.toContain('GET /share/demo/erd');
});

test('Share 메뉴를 다시 열면 다른 관리자가 변경한 공개 상태를 반영한다', async ({
  page,
}) => {
  await mockShare(page, 'ADMIN');
  await page.goto('/project/p1');
  const share = page.getByRole('button', { name: 'Share', exact: true });
  const copy = page.getByRole('button', { name: 'Copy link' });
  const badge = page.getByText('Public', { exact: true });
  await share.click();
  await expect(copy).toBeEnabled();
  await page.keyboard.press('Escape');

  let isActive = true;
  await page.route('**/projects/p1/share-link', (route) =>
    route.fulfill({ json: { code: 'demo', isActive } }),
  );
  await share.click();
  await expect(badge).toBeVisible();
  await expect(copy).toBeEnabled();
  await page.keyboard.press('Escape');

  isActive = false;
  await share.click();
  await expect(copy).toBeDisabled();
  await expect(badge).toHaveCount(0);
});
