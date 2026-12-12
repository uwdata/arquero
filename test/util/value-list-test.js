import assert from 'node:assert';
import { ValueList } from '../../src/util/value-list.js';

describe('ValueList', () => {
  it('keeps moving-window storage bounded without reading the values', () => {
    const list = new ValueList();
    const width = 50;
    for (let i = 0; i < 10000; ++i) {
      if (i >= width) list.rem();
      list.add(i);
      assert.ok(list._values.length < 2 * width);
    }
    assert.deepEqual(list.values(), Array.from({ length: width }, (_, i) => 9950 + i));
  });

  it('preserves aggregates and returned snapshots across compaction', () => {
    const list = new ValueList([1, 2, 3, 4]);
    const snapshot = list.values(true);
    assert.equal(list.quantile(0.5), 2.5);
    list.rem();
    list.add(5);
    list.rem();
    list.add(6);
    list.rem();
    list.add(7);
    assert.equal(list.min(), 4);
    assert.equal(list.max(), 7);
    assert.equal(list.quantile(0.5), 5.5);
    assert.deepEqual(list.values(), [4, 5, 6, 7]);
    assert.deepEqual(snapshot, [1, 2, 3, 4]);
  });
});
