import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reviewSummary } from '../src/lib/reviewSummary';

test('a provider starts at 0.0 with 0 reviews, then shows the real average', () => {
  assert.deepEqual(reviewSummary([]), { average: '0.0', count: '0 reviews' });
  assert.deepEqual(reviewSummary([{ rating: 5 }]), { average: '5.0', count: '1 review' });
  assert.deepEqual(reviewSummary([{ rating: 5 }, { rating: 4 }, { rating: 5 }]), { average: '4.7', count: '3 reviews' });
});
