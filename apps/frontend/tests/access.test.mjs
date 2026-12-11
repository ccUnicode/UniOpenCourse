import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { frontendRoot } from './load-module.mjs';

// Exercise the real route guard with token validation and Next responses isolated.
const compiled = ts.transpileModule(
  readFileSync(`${frontendRoot}/middleware.ts`, 'utf8'),
  {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  },
).outputText;

async function requestRoute(pathname, token) {
  const loadedModule = { exports: {} };
  vm.runInNewContext(compiled, {
    module: loadedModule,
    exports: loadedModule.exports,
    URL,
    require: (name) => {
      if (name === 'next/server')
        return {
          NextResponse: {
            next: () => ({ allowed: true }),
            redirect: (url) => ({ redirect: url.pathname }),
          },
        };
      if (name === '@/lib/jwt')
        return {
          verifyAccessToken: async (value) => {
            if (!['admin-token', 'user-token'].includes(value))
              throw new Error('Invalid or expired token');
            return { role: value === 'admin-token' ? 'ADMIN' : 'USER' };
          },
        };
      throw new Error(`Unexpected import: ${name}`);
    },
  });
  return loadedModule.exports.middleware({
    nextUrl: { pathname },
    url: `http://localhost${pathname}`,
    cookies: { get: () => (token ? { value: token } : undefined) },
  });
}

test('ADMIN and USER share access to the student dashboard', async () => {
  assert.deepEqual(await requestRoute('/dashboard', 'admin-token'), { allowed: true });
  assert.deepEqual(await requestRoute('/dashboard', 'user-token'), { allowed: true });
});

test('guests and expired sessions cannot open the student dashboard', async () => {
  assert.deepEqual(await requestRoute('/dashboard'), { redirect: '/login' });
  assert.deepEqual(await requestRoute('/dashboard', 'expired-token'), {
    redirect: '/login',
  });
});

test('ADMIN can explicitly open management pages', async () => {
  for (const route of ['/admin/cursos', '/admin/usuarios', '/admin/materiales']) {
    assert.deepEqual(await requestRoute(route, 'admin-token'), { allowed: true });
  }
});

test('student sessions never gain access to management pages', async () => {
  for (const route of ['/admin/cursos', '/admin/usuarios', '/admin/materiales']) {
    assert.deepEqual(await requestRoute(route, 'user-token'), {
      redirect: '/admin/login',
    });
  }
});

test('guests and invalid sessions still require admin authentication', async () => {
  assert.deepEqual(await requestRoute('/admin/cursos'), { redirect: '/admin/login' });
  assert.deepEqual(await requestRoute('/admin/cursos', 'invalid-token'), {
    redirect: '/admin/login',
  });
});

test('an authenticated admin leaves the login page for the student view', async () => {
  assert.deepEqual(await requestRoute('/admin/login', 'admin-token'), {
    redirect: '/dashboard',
  });
  assert.deepEqual(await requestRoute('/admin/login'), { allowed: true });
});
