import assert from 'node:assert/strict';

// Read-only smoke check against running backends; never submits a login or application.
const bases = [process.env.JOB_BOARD_API_URL ?? 'http://localhost:4000', process.env.HRMS_API_URL ?? 'http://localhost:5000'];
async function get(base, path, status = 200) {
  const response = await fetch(new URL(path, base), { signal: AbortSignal.timeout(15_000) });
  assert.equal(response.status, status, `${base}${path}`);
  return response;
}
for (const [index, base] of bases.entries()) {
  const spec = await (await get(base, '/docs-json')).json();
  assert.ok(spec.openapi.startsWith('3.'), 'OpenAPI version');
  assert.ok(spec.paths['/health'].get, 'Health is documented');
  assert.ok(!spec.paths['/auth/login'].post.security?.length, 'Login needs no bearer token');
  assert.ok(spec.paths['/auth/me'].get.security.some(item => item.bearer), 'Current account requires bearer');
  const login = spec.components.schemas.LoginBody;
  assert.ok(login.properties.email && login.properties.password, 'Login fields are expanded');
  assert.ok(login.required.includes('email') && login.required.includes('password'), 'Login required fields');
  assert.match(await (await get(base, '/docs/')).text(), /swagger-ui/, 'Interactive docs load');
  await get(base, '/auth/me', 401);
  if (index === 0) {
    assert.ok(spec.paths['/chat'].post, 'Chat documented');
    assert.ok(spec.paths['/chat/topics'].get, 'Chat topics documented');
    assert.ok(spec.components.schemas.ChatBody.properties.history, 'Chat history documented');
    assert.ok(!spec.components.schemas.ChatBody.required.includes('history'), 'History is optional');
    assert.ok(spec.paths['/jobs/{id}/apply'].post.requestBody.content['multipart/form-data'], 'Applicant upload documented');
    assert.ok(spec.paths['/integration/v1/webhooks/hrms'].post.security.some(item => item.webhookSignature), 'Webhook HMAC documented');
  } else {
    assert.ok(spec.paths['/integration/v1/company'].get.security.some(item => item.integrationKey), 'Integration uses API key');
    assert.ok(spec.paths['/integration/v1/applications'].post.requestBody.content['multipart/form-data'], 'Integration upload documented');
    assert.ok(spec.components.schemas.UpdateJobBody.properties.title, 'Mapped update schema inherits fields');
    assert.ok(!spec.components.schemas.UpdateJobBody.required?.length, 'Update fields are optional');
    assert.ok(spec.paths['/jobs'].get.parameters.some(item => item.name === 'page'), 'Inherited pagination documented');
    assert.ok(spec.paths['/holidays'].get, 'External holiday proxy documented');
    await get(base, '/integration/v1/company', 401);
  }
  assert.deepEqual(await (await get(base, '/health')).json(), { status: 'ok' });
  console.log(`${spec.info.title}: ${Object.values(spec.paths).reduce((sum, path) => sum + Object.keys(path).length, 0)} documented operations; smoke checks passed.`);
}
