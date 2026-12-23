import { expect, type Locator, type Page, type Route } from '@playwright/test';
import { openCanvas, test } from './fixtures/table-lock';

const table = (page: Page, name: string) =>
  page.getByText(name, { exact: true });
const left = (node: Locator) =>
  node.evaluate((el) => el.getBoundingClientRect().left);

async function drag(node: Locator, dx: number, hold = false) {
  const { mouse } = node.page();
  await node.hover();
  const box = await node.boundingBox();
  if (!box) throw Error('Missing drag target');
  await mouse.down();
  await mouse.move(box.x + box.width / 2 + dx, box.y + box.height / 2, {
    steps: 5,
  });
  if (!hold) await mouse.up();
}

async function selectControlPoint(page: Page) {
  const line = page.locator('.react-flow__edge-path');
  const point = await line.evaluate((path: SVGPathElement) => {
    const { x, y } = path
      .getPointAtLength(40)
      .matrixTransform(path.getScreenCTM()!);
    return { x, y };
  });
  await page.mouse.click(point.x, point.y);
  return page.locator('.schemafy-edge-control').first();
}

async function holdSnapshot(page: Page) {
  let capture: (route: Route) => void;
  const request = new Promise<Route>((resolve) => {
    capture = resolve;
  });
  await page.route('**/tables/snapshots?*', (route) => capture(route), {
    times: 1,
  });
  return { request };
}

async function holdFirstSave(page: Page) {
  let capture: (route: Route) => void;
  const first = new Promise<Route>((resolve) => {
    capture = resolve;
  });
  const saves: string[] = [];
  await page.route('**/extra', (route) => {
    saves.push(route.request().url().split('/').at(-2)!);
    if (saves.length === 1) capture(route);
    else return route.continue();
  });
  return { first, saves };
}

test('다른 편집자의 이동은 잠금 해제 후에만 저장된다', async ({
  page,
  browser,
  diagram,
}) => {
  const bob = await browser.newPage();
  try {
    await diagram.invite(bob);
    const aliceId = await openCanvas(page, diagram.projectId);
    const bobId = await openCanvas(bob, diagram.projectId);
    expect(aliceId).not.toEqual(bobId);
    const user = table(bob, 'User');
    const badge = bob.getByRole('img', {
      name: 'Table position locked by Alice',
    });
    const saves: string[] = [];
    bob.on('request', (req) => {
      if (req.method() === 'PATCH' && req.url().endsWith('/extra'))
        saves.push(req.headers()['x-session-id']);
    });
    const initial = await left(user);
    const aliceTable = table(page, 'User');
    await drag(aliceTable, 80, true);
    await expect(badge).toBeVisible();
    // The initial lock preview can still contain the origin. Move again outside the 50 ms preview interval.
    await page.waitForTimeout(60);
    const box = await aliceTable.boundingBox();
    if (!box) throw Error('Missing table');
    await page.mouse.move(box.x + 60, box.y + box.height / 2);
    await expect.poll(() => left(user)).toBeGreaterThan(initial);
    await drag(user, -70);
    const { request } = await holdSnapshot(bob);
    const refreshed = bob.waitForResponse('**/tables/snapshots?*');
    await page.mouse.up();
    await expect(badge).toBeHidden();
    const snapshot = await request;
    const dropped = await left(aliceTable);
    expect(await left(user)).toEqual(dropped);
    await snapshot.continue();
    await refreshed;
    await expect.poll(() => left(user)).toEqual(await left(aliceTable));
    expect(saves).toEqual([]);
    const saved = bob.waitForResponse('**/tables/' + diagram.user + '/extra');
    await drag(user, 80);
    expect((await saved).ok()).toBeTruthy();
    expect(saves).toEqual([bobId]);
    const final = await left(user);
    await bob.reload();
    await expect.poll(() => left(user)).toEqual(final);
  } finally {
    await bob.close();
  }
});

test('테이블 → 관계선 → 같은 테이블 이동을 순서대로 저장하고 한 단계씩 Undo/Redo한다', async ({
  page,
  diagram,
}) => {
  const relationship = await diagram.connect();
  await openCanvas(page, diagram.projectId);
  const user = table(page, 'User');
  const line = page.locator('.react-flow__edge-path');
  const state = async () => [await left(user), await line.getAttribute('d')];
  const { first, saves } = await holdFirstSave(page);
  const initial = await state();
  await drag(user, 60);
  const pending = await first;
  const moved = await state();
  expect(moved[0]).not.toEqual(initial[0]);
  await drag(await selectControlPoint(page), 45);
  const adjusted = await state();
  expect(adjusted[1]).not.toEqual(moved[1]);
  await drag(user, -85);
  const final = await state();
  expect(final[0]).not.toEqual(adjusted[0]);
  expect(saves).toEqual([diagram.user]);
  await pending.continue();
  await expect
    .poll(() => saves)
    .toEqual([diagram.user, relationship, diagram.user]);
  const undo = page.locator('button:has(.lucide-undo-2)');
  await expect(undo).toBeEnabled();
  await expect.poll(state).toEqual(final);
  for (const previous of [adjusted, moved, initial]) {
    await undo.click();
    await expect.poll(state).toEqual(previous);
  }
  await expect(undo).toBeDisabled();
  for (const next of [moved, adjusted, final]) {
    await page.keyboard.press('Control+Shift+z');
    await expect.poll(state).toEqual(next);
  }
});

test('첫 저장 결과가 도착해도 드래그 중인 관계선 제어점의 위치를 유지한다', async ({
  page,
  diagram,
}) => {
  const relationship = await diagram.connect();
  await openCanvas(page, diagram.projectId);
  const { first, saves } = await holdFirstSave(page);
  const handle = await selectControlPoint(page);
  await drag(handle, 45);
  const pending = await first;
  const line = page.locator('.react-flow__edge-path');
  const previous = await line.getAttribute('d');
  await drag(handle, -70, true);
  const current = await line.getAttribute('d');
  expect(current).not.toEqual(previous);

  const refresh = page.waitForResponse('**/tables/snapshots?*');
  await pending.continue();
  await (await refresh).finished();
  expect(await line.getAttribute('d')).toEqual(current);
  await page.mouse.up();

  await expect.poll(() => saves).toEqual([relationship, relationship]);
  await expect(page.locator('button:has(.lucide-undo-2)')).toBeEnabled();
  await page.reload();
  await expect(line).toHaveAttribute('d', current!);
});

test('저장 충돌 시 같은 테이블의 후속 이동만 버리고 다른 테이블은 저장한다', async ({
  page,
  diagram,
}) => {
  await openCanvas(page, diagram.projectId);
  const user = table(page, 'User');
  const orders = table(page, 'Orders');
  const start = await left(user);
  const orderStart = await left(orders);
  const { first, saves } = await holdFirstSave(page);
  await drag(user, 60);
  const pending = await first;
  const before = await left(user);
  await drag(user, 60);
  expect(await left(user)).toBeGreaterThan(before);
  await drag(orders, 60);
  const end = await left(orders);
  expect(end).toBeGreaterThan(orderStart);
  const saved = page.waitForResponse('**/tables/' + diagram.orders + '/extra');
  await pending.fulfill({
    status: 409,
    json: { code: 'CANVAS_EDIT_LOCK_NOT_OWNER', category: 'USER_FEEDBACK' },
  });
  expect((await saved).ok()).toBeTruthy();
  await expect.poll(() => left(user)).toEqual(start);
  expect(saves).toEqual([diagram.user, diagram.orders]);
  await page.reload();
  await expect.poll(() => left(user)).toEqual(start);
  await expect.poll(() => left(orders)).toEqual(end);
});

test('이동 저장 후 스냅샷을 기다리는 동안 테이블을 생성할 수 있다', async ({
  page,
  diagram,
}) => {
  await openCanvas(page, diagram.projectId);
  const { request } = await holdSnapshot(page);
  await drag(table(page, 'User'), 60);
  const snapshot = await request;
  try {
    const created = page.waitForResponse(
      (response) =>
        response.request().method() === 'POST' &&
        response.url().endsWith('/tables'),
    );
    await page.keyboard.press('e');
    await page
      .locator('.react-flow__pane')
      .click({ position: { x: 600, y: 480 } });
    expect((await created).ok()).toBeTruthy();
  } finally {
    await snapshot.continue();
  }
});

test('드래그 중인 테이블을 다른 편집자가 삭제하면 Undo가 다시 활성화된다', async ({
  page,
  diagram,
  browser,
}) => {
  const bob = await browser.newPage();
  try {
    await diagram.invite(bob);
    await openCanvas(page, diagram.projectId);
    await openCanvas(bob, diagram.projectId);
    const undo = page.locator('button:has(.lucide-undo-2)');
    await drag(table(page, 'Orders'), 50);
    await expect(undo).toBeEnabled();
    const user = table(page, 'User');
    await drag(user, 50, true);
    await expect(
      bob.getByRole('img', { name: 'Table position locked by Alice' }),
    ).toBeVisible();
    await bob
      .locator('.react-flow__node', { has: table(bob, 'User') })
      .getByTitle('Delete Table')
      .click();
    await expect(user).toHaveCount(0);
    await page.mouse.move(550, 180);
    await page.mouse.up();
    await expect(undo).toBeEnabled();
  } finally {
    await bob.close();
  }
});

test('테이블 생성 중에도 대기하던 다음 이동을 저장한다', async ({
  page,
  diagram,
}) => {
  await openCanvas(page, diagram.projectId);
  const { request } = await holdSnapshot(page);
  await drag(table(page, 'User'), 60);
  const snapshot = await request;
  const orders = table(page, 'Orders');
  await drag(orders, 60);
  const dropped = await left(orders);
  const create = new Promise<Route>((resolve) => {
    void page.route('**/tables', (route) => {
      if (route.request().method() === 'POST') resolve(route);
      else return route.continue();
    });
  });
  await page.keyboard.press('e');
  await page
    .locator('.react-flow__pane')
    .click({ position: { x: 600, y: 480 } });
  const pending = await create;
  const refreshed = page.waitForResponse('**/tables/snapshots?*');
  await snapshot.continue();
  await (await refreshed).finished();
  await pending.continue();
  await expect(page.locator('button:has(.lucide-undo-2)')).toBeEnabled();
  await page.reload();
  await expect.poll(() => left(orders)).toEqual(dropped);
});

test('관계선 잠금 해제 후 스냅샷을 기다리는 동안 최종 경로를 유지한다', async ({
  page,
  browser,
  diagram,
}) => {
  await diagram.connect();
  const bob = await browser.newPage();
  try {
    await diagram.invite(bob);
    await openCanvas(page, diagram.projectId);
    await openCanvas(bob, diagram.projectId);
    const line = bob.locator('.react-flow__edge-path');
    const initial = await line.getAttribute('d');
    const { request } = await holdSnapshot(bob);
    await drag(await selectControlPoint(page), 45, true);
    await expect(bob.locator('.schemafy-edge-control')).toHaveCount(0);
    await page.mouse.up();
    const snapshot = await request;
    await expect(bob.locator('.schemafy-edge-control').first()).toBeAttached();
    const dropped = await page
      .locator('.react-flow__edge-path')
      .getAttribute('d');
    expect(dropped).not.toEqual(initial);
    expect(await line.getAttribute('d')).toEqual(dropped);
    await snapshot.continue();
  } finally {
    await bob.close();
  }
});

test.describe('터치', () => {
  test.use({ hasTouch: true });
  test('두 손가락으로 확대하면 테이블 드래그를 취소한다', async ({
    page,
    diagram,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'CDP touch input');
    await openCanvas(page, diagram.projectId);
    await drag(table(page, 'Orders'), 40);
    const undo = page.locator('button:has(.lucide-undo-2)');
    await expect(undo).toBeEnabled();
    const user = table(page, 'User');
    const box = (await user.boundingBox())!;
    const start = await left(user);
    const cdp = await page.context().newCDPSession(page);
    const touch = (
      type: 'touchStart' | 'touchMove' | 'touchEnd',
      ...offsets: number[]
    ) =>
      cdp.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: offsets.map((dx, id) => ({
          id,
          x: box.x + dx,
          y: box.y + 8,
        })),
      });
    await touch('touchStart', 5);
    await touch('touchMove', 30);
    await touch('touchMove', 65);
    await expect(undo).toBeDisabled();
    await touch('touchStart', 65, 150);
    await touch('touchMove', 70, 170);
    await touch('touchEnd');
    await expect(undo).toBeEnabled();
    await expect.poll(() => left(user)).toEqual(start);
  });
});
