import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyzeHeuristic, detectIntent } from '../src/services/emotion/heuristic.js';
import { fuse } from '../src/services/emotion/index.js';
import { sanitize } from '../src/services/emotion/classifier.js';
import { screenMessage } from '../src/services/safety.js';
import { selectMode } from '../src/services/modes.js';
import { buildSystemPrompt, buildMessages } from '../src/services/prompt.js';
import { streak } from '../src/routes/growth.js';
import { cosine, keywordSimilarity } from '../src/utils/vector.js';
import { hashPassword, verifyPassword } from '../src/utils/crypto.js';
import { parseJSONLoose } from '../src/services/llm.js';

test('heuristic detects clear emotions', () => {
  assert.equal(analyzeHeuristic('I feel so lonely, nobody ever texts me').primary, 'loneliness');
  assert.equal(analyzeHeuristic('I am so anxious about tomorrow, I keep overthinking everything').primary, 'anxiety');
  assert.equal(analyzeHeuristic("I'm completely burnt out and drained").primary, 'exhaustion');
  assert.equal(analyzeHeuristic('I GOT THE JOB!!! so excited').primary, 'excitement');
  assert.equal(analyzeHeuristic('This is so frustrating, the build keeps failing again').primary, 'frustration');
});

test('heuristic returns neutral with no cues', () => {
  const r = analyzeHeuristic('Can you summarise the French revolution?');
  assert.equal(r.primary, 'neutral');
});

test('negation flips positive words', () => {
  const r = analyzeHeuristic("I'm not happy with how it went");
  assert.notEqual(r.primary, 'happiness');
});

test('sarcasm turns surface positivity into frustration', () => {
  const r = analyzeHeuristic('Oh great, my laptop died right before the deadline. Just what I needed.');
  assert.equal(r.sarcasm, true);
  assert.equal(r.primary, 'frustration');
});

test('style shift: sudden short reply after long ones', () => {
  const long = 'Today I spent most of the afternoon working through the project plan with my team and we made decent progress on things';
  const r = analyzeHeuristic('fine', [long, long, long]);
  assert.equal(r.styleShift, 'much shorter than usual');
});

test('voice features contribute signals', () => {
  const r = analyzeHeuristic('I guess things are okay', [], { wordsPerMinute: 80, longPauses: 4 });
  assert.ok(r.signals.includes('slow speech'));
});

test('intent detection', () => {
  assert.equal(detectIntent("I don't want advice, I just need to vent"), 'listen');
  assert.equal(detectIntent('What should I do about my landlord?'), 'advice');
  assert.equal(detectIntent('Be honest, am I overreacting?'), 'honesty');
  assert.equal(detectIntent('Explain how recursion works'), 'learn');
});

test('fusion: agreement raises confidence, explicit listen wins', () => {
  const heur = { ...analyzeHeuristic('I just need to vent, I feel so sad and alone'), _text: '' };
  const llm = sanitize({ primary: 'sadness', intensity: 0.7, confidence: 0.6, intent: 'support', topics: ['family'] });
  const f = fuse(heur, llm);
  assert.equal(f.primary, 'sadness');
  assert.equal(f.intent, 'listen');
  assert.ok(f.confidence > 0.6);
  assert.equal(f.source, 'heuristic+llm');
});

test('classifier output is sanitized', () => {
  const s = sanitize({ primary: 'BOGUS', intensity: 7, confidence: -1, intent: 'x', topics: 'nope' });
  assert.equal(s.primary, 'neutral');
  assert.equal(s.intensity, 1);
  assert.equal(s.confidence, 0);
  assert.equal(s.intent, 'chat');
  assert.deepEqual(s.topics, []);
});

test('safety screen catches crisis language', () => {
  for (const t of ['I want to kill myself', "I don't want to be alive anymore", 'I have been cutting myself again', 'everyone would be better off without me']) {
    const r = screenMessage(t);
    assert.equal(r.flagged, true, t);
    assert.equal(r.level, 'urgent', t);
    assert.ok(r.resources.length >= 3);
  }
  const abuse = screenMessage('my boyfriend hits me when he is drunk');
  assert.equal(abuse.flagged, true);
  assert.deepEqual(abuse.categories, ['abuse']);
});

test('safety screen ignores idioms', () => {
  for (const t of ['this workout is killing me lol', 'I almost died of laughter', 'how do I kill the process on port 3000', 'I am so tired today']) {
    assert.equal(screenMessage(t).flagged, false, t);
  }
});

test('mode selection', () => {
  assert.equal(selectMode({ emotion: { primary: 'sadness', intensity: 0.8, intent: 'advice' } }).mode, 'comfort');
  assert.equal(selectMode({ emotion: { primary: 'frustration', intensity: 0.5, intent: 'advice' } }).mode, 'problem');
  assert.equal(selectMode({ emotion: { primary: 'neutral', intensity: 0.1, intent: 'learn' } }).mode, 'learning');
  assert.equal(selectMode({ emotion: { primary: 'anger', intensity: 0.6, intent: 'listen' } }).mode, 'listening');
  assert.equal(selectMode({ requested: 'reality', emotion: { primary: 'sadness', intensity: 0.9 } }).mode, 'reality');
  assert.equal(selectMode({ requested: 'learning', emotion: {}, safety: { flagged: true } }).mode, 'comfort');
});

test('system prompt carries emotion hypothesis, memories and safety', () => {
  const p = buildSystemPrompt({
    user: { name: 'Sam' },
    mode: { mode: 'comfort', auto: true },
    emotion: { primary: 'sadness', intensity: 0.6, confidence: 0.4, intent: 'listen', signals: ['"sad"'] },
    memories: [{ category: 'goal', content: 'Is training for a 10k' }],
    safety: { flagged: true, level: 'urgent', categories: ['suicide'] },
    localHour: 2,
  });
  assert.match(p, /Sam/);
  assert.match(p, /late night/);
  assert.match(p, /Confidence is LOW/);
  assert.match(p, /training for a 10k/);
  assert.match(p, /SAFETY PRIORITY/);
  assert.match(p, /not a licensed therapist/);
});

test('message budget keeps most recent turns', () => {
  const history = Array.from({ length: 50 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: `${i} `.repeat(500) }));
  const msgs = buildMessages({ system: 's', history, maxChars: 5000 });
  assert.equal(msgs[0].role, 'system');
  assert.ok(msgs.length < 10);
  assert.match(msgs.at(-1).content, /^49 /);
});

test('habit streak', () => {
  const now = new Date('2026-03-10T12:00:00Z');
  assert.equal(streak(['2026-03-10', '2026-03-09', '2026-03-08', '2026-03-06'], now), 3);
  assert.equal(streak(['2026-03-09', '2026-03-08'], now), 2);
  assert.equal(streak(['2026-03-07'], now), 0);
});

test('vector utils', () => {
  assert.equal(Math.round(cosine([1, 0], [1, 0])), 1);
  assert.equal(cosine([1, 0], [0, 1]), 0);
  assert.ok(keywordSimilarity('training for a marathon', 'marathon training plan') > 0.3);
});

test('password hashing', async () => {
  const h = await hashPassword('correct horse');
  assert.equal(await verifyPassword('correct horse', h), true);
  assert.equal(await verifyPassword('wrong', h), false);
});

test('loose JSON parsing', () => {
  assert.deepEqual(parseJSONLoose('```json\n{"a":1}\n```'), { a: 1 });
  assert.throws(() => parseJSONLoose('nope'));
});
