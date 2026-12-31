import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_FORUM_POSTS, buildForumPost, canPostToForum, nextForumSlot } from '../src/lib/forumPosts';

test('a post takes the lowest free number, up to the limit', () => {
  assert.equal(nextForumSlot('bob', []), 1);
  assert.equal(nextForumSlot('bob', ['bob_1', 'bob_3']), 2);
  assert.equal(nextForumSlot('bob', Array.from({ length: MAX_FORUM_POSTS }, (_, i) => `bob_${i + 1}`)), null);
});

test('only providers with an approved service can post', () => {
  assert.equal(canPostToForum({ role: 'tasker', services: ['Plumbing & Water'] }), true);
  assert.equal(canPostToForum({ role: 'tasker', services: [] }), false);
  assert.equal(canPostToForum({ role: 'client', services: ['Plumbing & Water'] }), false);
  assert.equal(canPostToForum(null), false);
});

test('captions are trimmed and kept short', () => {
  const post = buildForumPost({ providerId: 'bob', name: 'Bob', avatar: '', trade: 'x', caption: `  ${'y'.repeat(400)}` }, 0);
  assert.equal(post.caption.length, 300);
});
