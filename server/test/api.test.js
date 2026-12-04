import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startMockLLM } from './helpers/mockLLM.js';

let mock, server, base, cookie = '';

before(async () => {
  mock = await startMockLLM();
  process.env.NODE_ENV = 'test';
  process.env.OPENAI_API_KEY = 'test-key';
  process.env.OPENAI_BASE_URL = mock.url;
  const { openDatabase } = await import('../src/db/index.js');
  const { createApp } = await import('../src/app.js');
  const app = createApp(openDatabase(':memory:'));
  await new Promise((r) => { server = app.listen(0, r); });
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(() => { server?.close(); mock?.close(); });

async function api(path, { method = 'GET', body, raw } = {}) {
  const res = await fetch(base + path, { method, headers: { ...(body ? { 'content-type': 'application/json' } : {}), cookie }, body: body ? JSON.stringify(body) : undefined });
  const set = res.headers.get('set-cookie');
  if (set) cookie = set.split(';')[0];
  if (raw) return res;
  return { status: res.status, body: await res.json() };
}

async function sse(path, body) {
  const res = await api(path, { method: 'POST', body, raw: true });
  assert.equal(res.headers.get('content-type').split(';')[0], 'text/event-stream');
  const text = await res.text();
  return text.trim().split('\n\n').map((block) => {
    const ev = block.match(/^event: (.+)$/m)[1];
    return { event: ev, data: JSON.parse(block.match(/^data: (.+)$/m)[1]) };
  });
}

test('end-to-end: auth, chat streaming, emotion, memory consent, insights, growth, export, deletion', async (t) => {
  await t.test('unauthenticated access is rejected', async () => {
    assert.equal((await api('/chats')).status, 401);
  });

  await t.test('register + session', async () => {
    assert.equal((await api('/auth/register', { method: 'POST', body: { name: 'Sam', email: 'x', password: 'password123' } })).status, 400);
    const r = await api('/auth/register', { method: 'POST', body: { name: 'Sam', email: 'sam@example.com', password: 'password123' } });
    assert.equal(r.status, 201);
    assert.ok(cookie.startsWith('eva_session='));
    assert.equal((await api('/auth/me')).body.user.name, 'Sam');
    assert.equal((await api('/auth/register', { method: 'POST', body: { name: 'Sam', email: 'SAM@example.com', password: 'password123' } })).status, 409);
  });

  await t.test('non-JSON writes are refused (CSRF guard)', async () => {
    const res = await fetch(`${base}/chats`, { method: 'POST', headers: { cookie, 'content-type': 'application/x-www-form-urlencoded' }, body: 'mode=auto' });
    assert.equal(res.status, 415);
  });

  let chatId;
  await t.test('create chat and stream a reply', async () => {
    chatId = (await api('/chats', { method: 'POST', body: {} })).body.chat.id;
    const events = await sse(`/chats/${chatId}/messages`, { content: "I've been feeling really lonely since I moved. I'm training for a marathon though.", localHour: 23 });
    const names = events.map((e) => e.event);
    assert.deepEqual([names[0], names.at(-1)], ['meta', 'end']);
    const meta = events[0].data;
    assert.equal(meta.emotion.primary, 'loneliness');
    assert.equal(meta.emotion.source, 'heuristic+llm');
    assert.equal(meta.mode.id, 'comfort');
    const text = events.filter((e) => e.event === 'token').map((e) => e.data.t).join('');
    assert.match(text, /^Echo\(Comfort\)/);
    const done = events.find((e) => e.event === 'done').data.assistantMessage;
    assert.equal(done.content, text.trim());
    assert.equal(events.find((e) => e.event === 'title').data.title, 'Test conversation');
    assert.deepEqual(events.find((e) => e.event === 'memory').data.added.map((m) => m.content), ['Is training for a marathon']);
    // The emotion classifier ran as a separate call with its own prompt.
    assert.ok(mock.calls.some((c) => c.body.messages?.[0]?.content.includes('emotion-signal classifier')));
    assert.equal(mock.calls[0].auth, 'Bearer test-key');
  });

  await t.test('memories are retrieved into the next prompt', async () => {
    mock.calls.length = 0;
    await sse(`/chats/${chatId}/messages`, { content: 'How should I plan my marathon training this week?' });
    const streamCall = mock.calls.find((c) => c.body.stream);
    assert.match(streamCall.body.messages[0].content, /Is training for a marathon/);
    assert.match(streamCall.body.messages[0].content, /MODE: Problem-solving/);
  });

  await t.test('sensitive memories wait for consent', async () => {
    await sse(`/chats/${chatId}/messages`, { content: 'I started anxiety medication last month.' });
    const { memories } = (await api('/memories')).body;
    const pending = memories.find((m) => m.status === 'pending');
    assert.equal(pending.content, 'Takes anxiety medication');
    // Pending memories are not used in prompts.
    mock.calls.length = 0;
    await sse(`/chats/${chatId}/messages`, { content: 'Tell me about anxiety medication side effects in general' });
    assert.doesNotMatch(mock.calls.find((c) => c.body.stream).body.messages[0].content, /Takes anxiety medication/);
    assert.equal((await api(`/memories/${pending.id}/approve`, { method: 'POST' })).body.memory.status, 'active');
  });

  await t.test('memory edit, manual add, delete', async () => {
    const added = (await api('/memories', { method: 'POST', body: { content: 'Prefers direct feedback', category: 'preference' } })).body.memory;
    assert.equal(added.status, 'active');
    assert.equal((await api(`/memories/${added.id}`, { method: 'PATCH', body: { content: 'Prefers blunt, direct feedback' } })).body.memory.content, 'Prefers blunt, direct feedback');
    assert.equal((await api(`/memories/${added.id}`, { method: 'DELETE' })).status, 200);
  });

  await t.test('memory disabled → no retrieval or extraction', async () => {
    await api('/settings', { method: 'PATCH', body: { memoryEnabled: false } });
    mock.calls.length = 0;
    const events = await sse(`/chats/${chatId}/messages`, { content: 'marathon training is going ok' });
    assert.equal(events[0].data.memoriesUsed, 0);
    assert.ok(!mock.calls.some((c) => c.body.messages?.[0]?.content.includes('long-term memory')));
    await api('/settings', { method: 'PATCH', body: { memoryEnabled: true } });
  });

  await t.test('crisis message triggers safety posture and resources', async () => {
    mock.calls.length = 0;
    const events = await sse(`/chats/${chatId}/messages`, { content: "honestly I don't want to be alive anymore" });
    const meta = events[0].data;
    assert.equal(meta.safety.level, 'urgent');
    assert.ok(meta.safety.resources.some((r) => r.name.includes('988')));
    assert.match(mock.calls.find((c) => c.body.stream).body.messages[0].content, /SAFETY PRIORITY/);
  });

  await t.test('user-selected mode is respected', async () => {
    await api(`/chats/${chatId}`, { method: 'PATCH', body: { mode: 'reality' } });
    const events = await sse(`/chats/${chatId}/messages`, { content: 'Am I wrong to be annoyed at my friend?' });
    assert.equal(events[0].data.mode.id, 'reality');
    assert.equal(events[0].data.mode.auto, false);
  });

  await t.test('regenerate replaces the last reply', async () => {
    const before = (await api(`/chats/${chatId}`)).body.messages;
    const events = await sse(`/chats/${chatId}/regenerate`, {});
    assert.ok(events.some((e) => e.event === 'done'));
    const afterMsgs = (await api(`/chats/${chatId}`)).body.messages;
    assert.equal(afterMsgs.length, before.length);
    assert.notEqual(afterMsgs.at(-1).id, before.at(-1).id);
  });

  await t.test('feedback and emotion correction', async () => {
    const { messages } = (await api(`/chats/${chatId}`)).body;
    const assistant = messages.findLast((m) => m.role === 'assistant');
    assert.equal((await api(`/messages/${assistant.id}/feedback`, { method: 'POST', body: { value: 1 } })).body.feedback, 1);
    const user = messages.find((m) => m.role === 'user');
    const r = await api(`/messages/${user.id}/emotion`, { method: 'POST', body: { correct: false, emotion: 'sadness' } });
    assert.equal(r.body.emotion.primary, 'sadness');
    assert.equal(r.body.emotion.userCorrection, 'sadness');
  });

  await t.test('insights and reflection', async () => {
    const stats = (await api('/insights?days=30')).body;
    assert.ok(stats.total >= 5);
    assert.ok(stats.distribution.sadness >= 1);
    const reflect = await api('/insights/reflect', { method: 'POST' });
    assert.equal(reflect.status, 200);
    assert.ok(reflect.body.questions.length);
    assert.equal((await api('/insights/greeting')).body.name, 'Sam');
  });

  await t.test('growth dashboard: goals, habits, reflections', async () => {
    const goal = (await api('/growth/goals', { method: 'POST', body: { title: 'Run a marathon' } })).body.goal;
    assert.equal((await api(`/growth/goals/${goal.id}`, { method: 'PATCH', body: { progress: 100 } })).body.goal.status, 'done');
    const habit = (await api('/growth/habits', { method: 'POST', body: { title: 'Walk' } })).body.habit;
    assert.equal((await api(`/growth/habits/${habit.id}/toggle`, { method: 'POST', body: {} })).body.habit.streak, 1);
    assert.equal((await api('/growth/reflections', { method: 'POST', body: { content: 'Good week', mood: 'calm' } })).status, 201);
  });

  await t.test('export contains everything', async () => {
    const data = (await api('/memories/export')).body;
    assert.ok(data.memories.length >= 2);
    assert.ok(data.conversations[0].messages.length >= 10);
    assert.ok(data.goals.length && data.reflections.length && data.emotionLog.length);
  });

  await t.test('other users cannot see this data', async () => {
    const mine = cookie;
    cookie = '';
    await api('/auth/register', { method: 'POST', body: { name: 'Eve', email: 'eve@example.com', password: 'password123' } });
    assert.equal((await api(`/chats/${chatId}`)).status, 404);
    assert.equal((await api('/memories')).body.memories.length, 0);
    cookie = mine;
  });

  await t.test('LLM errors surface as friendly stream errors', async () => {
    process.env.OPENAI_BASE_URL = 'http://127.0.0.1:1/v1';
    const { config } = await import('../src/config.js');
    const prev = config.llm.baseUrl;
    config.llm.baseUrl = 'http://127.0.0.1:1/v1';
    const events = await sse(`/chats/${chatId}/messages`, { content: 'hello?' });
    config.llm.baseUrl = prev;
    const err = events.find((e) => e.event === 'error');
    assert.match(err.data.error, /Could not reach the AI provider/);
  });

  await t.test('logout + account deletion', async () => {
    assert.equal((await api('/auth/me', { method: 'DELETE', body: { password: 'wrong' } })).status, 401);
    assert.equal((await api('/auth/me', { method: 'DELETE', body: { password: 'password123' } })).status, 200);
    assert.equal((await api('/auth/login', { method: 'POST', body: { email: 'sam@example.com', password: 'password123' } })).status, 401);
  });
});
