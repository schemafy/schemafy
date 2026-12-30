const { test } = require('node:test');
const assert = require('node:assert/strict');
const { of, throwError } = require('rxjs');
const {
  ExecutionContextHost,
} = require('@nestjs/core/helpers/execution-context-host');
const {
  LoggingInterceptor,
} = require('../dist/common/interceptors/logging.interceptor');
const {
  HttpExceptionFilter,
} = require('../dist/common/filters/http-exception.filter');

test('share codes are masked in access logs and backend error details', () => {
  const code = '0123456789abcdef0123456789abcdef';
  const url = `/api/v1.0/share/${code}/schemas/main/snapshots`;
  const request = { method: 'GET', originalUrl: url, url, headers: {} };
  const response = {
    statusCode: 200,
    getHeader() {},
    status: () => ({ json() {} }),
  };
  const host = new ExecutionContextHost([request, response]);
  const interceptor = new LoggingInterceptor();
  const filter = new HttpExceptionFilter({ get: () => 'production' });
  const logs = [];
  const record = (message) => logs.push(message);
  interceptor.logger = filter.logger = { log: record, warn: record };

  const backendError = {
    isAxiosError: true,
    response: { status: 400, data: { instance: `/public${url}` } },
  };
  const run = (result) => interceptor.intercept(host, { handle: () => result });
  run(of({})).subscribe();
  run(throwError(() => backendError)).subscribe({
    error: (error) => filter.catch(error, host),
  });

  assert.equal(logs.length, 3);
  for (const message of logs) {
    assert.ok(!message.includes(code));
    assert.ok(message.includes('/share/[REDACTED]/schemas/main/snapshots'));
  }
  assert.equal(request.url, url);
});

test('access logs preserve backend HTTP error statuses', () => {
  const request = {
    method: 'GET',
    originalUrl: '/api/v1.0/share/test',
    headers: {},
  };
  const host = new ExecutionContextHost([request, {}]);
  const interceptor = new LoggingInterceptor();
  const logs = [];
  interceptor.logger = { warn: (message) => logs.push(message) };

  for (const status of [400, 403, 404, 502]) {
    const error = { isAxiosError: true, response: { status } };
    interceptor
      .intercept(host, { handle: () => throwError(() => error) })
      .subscribe({ error: (caught) => assert.equal(caught, error) });

    assert.ok(logs.shift().includes(` - ${status} - `));
  }
});
