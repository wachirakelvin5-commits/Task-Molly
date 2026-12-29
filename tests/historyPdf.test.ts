import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildHistoryPdf } from '../src/lib/historyPdf';

const build = (count: number) => buildHistoryPdf({
  title: 'Task Molly – Task History', name: 'Alice', columns: ['Date', 'Service', 'Amount (KES)'],
  rows: Array.from({ length: count }, (_, i) => ['29/12/2026', `Cleaning ${i}`, '1,545']), total: 'Completed jobs total: KES 1,545',
});

test('the history download has every task and the total', () => {
  const pdf = build(2).output();
  assert.match(pdf, /^%PDF/);
  for (const words of ['Cleaning 0', 'Cleaning 1', 'Completed jobs total: KES 1,545']) assert.ok(pdf.includes(words), words);
});

test('a long history runs over several pages, with the total still on the page', () => {
  for (const count of [30, 31, 32, 33, 34, 35, 36, 80]) {
    const pdf = build(count);
    assert.ok(pdf.output().includes('Completed jobs total'), String(count));
  }
  assert.ok(build(80).getNumberOfPages() > 1);
});
