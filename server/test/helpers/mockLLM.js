// A tiny OpenAI-compatible server for integration tests. It is NOT used by the app at runtime.
import http from 'node:http';

function fakeEmbedding(text) {
  const v = new Array(32).fill(0);
  for (const w of String(text).toLowerCase().match(/[a-z]+/g) || []) {
    let h = 0;
    for (const c of w) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    v[h % 32] += 1;
  }
  return v;
}

export function startMockLLM() {
  const calls = [];
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      const json = body ? JSON.parse(body) : {};
      calls.push({ path: req.url, body: json, auth: req.headers.authorization });
      if (req.url === '/v1/embeddings') {
        const input = Array.isArray(json.input) ? json.input : [json.input];
        res.setHeader('content-type', 'application/json');
        return res.end(JSON.stringify({ data: input.map((t, index) => ({ index, embedding: fakeEmbedding(t) })) }));
      }
      if (req.url !== '/v1/chat/completions') { res.statusCode = 404; return res.end('{}'); }
      const system = json.messages[0].content;
      const lastUser = json.messages.at(-1).content;
      if (json.stream) {
        res.writeHead(200, { 'content-type': 'text/event-stream' });
        const reply = `Echo(${system.match(/MODE: ([A-Za-z-]+)/)?.[1]}): ${lastUser.slice(0, 40)}`;
        for (const piece of reply.match(/.{1,8}/g)) res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: piece } }] })}\n\n`);
        res.write('data: [DONE]\n\n');
        return res.end();
      }
      let content = '{}';
      if (system.includes('emotion-signal classifier')) {
        const latest = lastUser.split('Latest user message:').pop();
        const sad = /lonely|sad/i.test(latest);
        content = JSON.stringify({ primary: sad ? 'loneliness' : 'neutral', secondary: null, intensity: sad ? 0.7 : 0.1, confidence: sad ? 0.7 : 0.6, intent: sad ? 'support' : 'chat', sarcasm: false, underlying_concern: sad ? 'feeling disconnected' : null, topics: sad ? ['friends'] : ['general'], rationale: 'test' });
      } else if (system.includes('long-term memory')) {
        const memories = [];
        const latestUser = lastUser.split('Latest exchange:').pop().split('Assistant:')[0];
        if (/marathon/i.test(latestUser)) memories.push({ content: 'Is training for a marathon', category: 'goal', sensitive: false, replaces_id: null });
        if (/anxiety medication/i.test(latestUser)) memories.push({ content: 'Takes anxiety medication', category: 'fact', sensitive: true, replaces_id: null });
        content = JSON.stringify({ memories });
      } else if (system.includes('short, neutral title')) {
        content = JSON.stringify({ title: 'Test conversation' });
      } else if (system.includes('reflection')) {
        content = JSON.stringify({ summary: 'You have talked a lot about friends.', questions: ['What helps?'], suggestion: 'Text one friend.' });
      }
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ choices: [{ message: { content } }] }));
    });
  });
  return new Promise((resolve) => server.listen(0, () => resolve({ url: `http://127.0.0.1:${server.address().port}/v1`, calls, close: () => server.close() })));
}
