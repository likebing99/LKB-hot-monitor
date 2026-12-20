import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';
import { searchTwitter, getUserTweets } from './twitter.js';

const original = process.env.LKB_BLIPBIRD_KEY;
afterEach(() => {
  if (original === undefined) delete process.env.LKB_BLIPBIRD_KEY;
  else process.env.LKB_BLIPBIRD_KEY = original;
});

test('高级搜索使用独立密钥并保留质量过滤和作者', async t => {
  process.env.LKB_BLIPBIRD_KEY = ' new ';
  const post = { id: '1', text: 'x'.repeat(105), author: { userName: 'demo' },
    likeCount: 80, retweetCount: 25, viewCount: 3500 };
  const fetch = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ tweets: [post, { ...post, likeCount: 0 }] }));
  const rows = await searchTwitter('A & B', 'old');
  const [url, init] = fetch.mock.calls[0].arguments;
  assert.equal(new URL(url).host, 'api.blipbird.com');
  assert.equal(new URL(url).searchParams.get('query'), 'A & B -filter:replies -filter:quote_tweets');
  assert.equal(init.headers['x-api-key'], 'new');
  assert.equal(init.redirect, 'error');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].source, '@demo');
});

test('不需要旧密钥，且时间线不混入置顶帖', async t => {
  process.env.LKB_BLIPBIRD_KEY = 'new';
  t.mock.method(globalThis, 'fetch', async () => Response.json({
    data: { tweets: [{ text: 'recent' }], pin_tweet: { text: 'old' } },
  }));
  const posts = await getUserTweets('demo');
  assert.deepEqual(posts.map(p => p.title), ['recent']);
});

test('旧配置仅发送到原域名，410 时不尝试其他服务', async t => {
  delete process.env.LKB_BLIPBIRD_KEY;
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 410 }));
  assert.deepEqual(await searchTwitter('q', 'old'), []);
  assert.deepEqual(await searchTwitter('q'), []);
  assert.equal(fetch.mock.callCount(), 1);
  const [url, init] = fetch.mock.calls[0].arguments;
  assert.equal(new URL(url).host, 'api.twitterapi.io');
  assert.equal(init.headers['x-api-key'], 'old');
});
