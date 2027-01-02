import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  daysUntilDeleted, isExpired, buildRandomComment, buildRandomPost, generateRandomId, isRandomId, randomIdFor, randomLabel, reactionChange,
} from '../src/lib/randomPosts';
import { readForumVideo, youtubeIdFrom } from '../src/lib/forumVideo';

test('random IDs are 8 lowercase letters/digits and different each time', () => {
  const ids = new Set(Array.from({ length: 2000 }, () => generateRandomId()));
  assert.equal(ids.size, 2000);
  for (const id of ids) assert.ok(isRandomId(id), id);
  assert.equal(randomLabel('xyd4954y'), 'Random xyd4954y');
});

test('posts from before Randoms are shown by their document id', () => {
  assert.equal(randomIdFor('xyd4954y', { randomId: 'xyd4954y' }), 'xyd4954y');
  assert.equal(randomIdFor('AbCdEfGh1234', { userId: 'u1' }), 'abcdefgh');
});

test('the stored records carry nothing about the person', () => {
  const now = 'NOW';
  assert.deepEqual(Object.keys(buildRandomPost('xyd4954y', ' Hi ', now)).sort(),
    ['commentCount', 'content', 'hates', 'likes', 'randomId', 'timestamp']);
  assert.equal(buildRandomPost('xyd4954y', ' Hi ', now).content, 'Hi');
  assert.deepEqual(Object.keys(buildRandomComment('Nice', now)).sort(), ['content', 'timestamp']);
  assert.equal(buildRandomPost('xyd4954y', 'x'.repeat(2000), now).content.length, 1000);
});

test('reactionChange: like, hate, switch and take back', () => {
  assert.deepEqual(reactionChange(null, 'like'), { next: 'like', likes: 1, hates: 0 });
  assert.deepEqual(reactionChange('like', 'like'), { next: null, likes: -1, hates: 0 });
  assert.deepEqual(reactionChange('like', 'hate'), { next: 'hate', likes: -1, hates: 1 });
  assert.deepEqual(reactionChange('hate', 'like'), { next: 'like', likes: 1, hates: -1 });
  assert.deepEqual(reactionChange(null, 'hate'), { next: 'hate', likes: 0, hates: 1 });
});

test('each post disappears exactly 24 hours after its own posting time', () => {
  const posted = new Date('2027-01-04T12:15:00Z');
  const at = (iso: string) => new Date(iso).getTime();
  assert.equal(isExpired(posted, at('2027-01-05T12:14:59Z')), false);
  assert.equal(isExpired(posted, at('2027-01-05T12:15:00Z')), true);
  assert.equal(isExpired(null), false); // just sent, no server time yet
});

test('the hidden copy is due for deletion 7 days after the post disappears', () => {
  const posted = new Date('2027-01-04T12:00:00Z');
  const at = (iso: string) => new Date(iso).getTime();
  assert.equal(daysUntilDeleted(posted, at('2027-01-05T12:00:00Z')), 7);
  assert.equal(daysUntilDeleted(posted, at('2027-01-12T11:00:00Z')), 1);
  assert.equal(daysUntilDeleted(posted, at('2027-01-12T12:00:00Z')), 0);
});

test('YouTube links: the usual kinds work, anything else is refused', () => {
  const id = 'dQw4w9WgXcQ';
  for (const link of [
    `https://www.youtube.com/watch?v=${id}`, `https://m.youtube.com/watch?app=desktop&v=${id}&t=5s`, `https://youtu.be/${id}?si=abc`,
    `https://youtube.com/shorts/${id}?feature=share`, `https://www.youtube.com/live/${id}`, `  youtu.be/${id} `,
  ]) assert.equal(youtubeIdFrom(link), id, link);
  for (const link of ['', 'hello', 'https://www.youtube.com/@taskmolly', 'https://youtu.be/short', `https://youtube.com.evil.com/watch?v=${id}`, `https://vimeo.com/${id}`]) {
    assert.equal(youtubeIdFrom(link), null, link);
  }
  assert.equal(readForumVideo({ youtubeId: 'x"><script', title: 'a' }), null);
  assert.equal(readForumVideo(undefined), null);
});
