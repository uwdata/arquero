import assert from 'node:assert';
import { tableFromArrays } from 'apache-arrow';
import tableEqual from '../table-equal.js';
import { fromArrow, not, table, toArrow } from '../../src/index.js';
import { Type, dictionary, int8, uint32, uint8, utf8 } from '@uwdata/flechette';

function arrowTable(data) {
  return tableFromArrays(data);
}

function flechetteTable(data, types) {
  return toArrow(table(data), { types });
}

function getType(table, name) {
  const f = table.schema.fields.find(f => f.name === name);
  return f?.type;
}

describe('fromArrow', () => {
  it('imports Apache Arrow tables', () => {
    const data = {
      u: [1, 2, 3, 4, 5],
      v: ['a', 'b', null, 'd', 'e']
    };
    const at = arrowTable(data);
    tableEqual(fromArrow(at), data, 'arrow data');
  });

  it('can unpack Apache Arrow tables', () => {
    const data = {
      u: [1, 2, 3, 4, 5],
      v: ['a', 'b', null, 'd', 'e'],
      x: ['cc', 'dd', 'cc', 'dd', 'cc'],
      y: ['aa', 'aa', null, 'bb', 'bb']
    };
    const at = arrowTable(data);
    const dt = fromArrow(at);

    tableEqual(dt, data, 'arrow data');
    assert.ok(dt.column('x').keyFor, 'create dictionary column without nulls');
    assert.ok(dt.column('y').keyFor, 'create dictionary column with nulls');
  });

  it('respects dictionary null bitmap offsets in Apache Arrow slices', () => {
    const at = arrowTable({ v: ['a', null, 'b', 'b', null, 'a'] });
    const slices = at.slice(0, 1).concat(at.slice(2));
    assert.deepStrictEqual(fromArrow(slices).array('v'), ['a', 'b', 'b', null, 'a']);
  });

  it('can select Apache Arrow columns', () => {
    const data = {
      u: [1, 2, 3, 4, 5],
      v: ['a', 'b', null, 'd', 'e'],
      x: ['cc', 'dd', 'cc', 'dd', 'cc'],
      y: ['aa', 'aa', null, 'bb', 'bb']
    };
    const at = arrowTable(data);

    const s1 = fromArrow(at, { columns: 'x' });
    assert.deepEqual(s1.columnNames(), ['x'], 'select by column name');
    tableEqual(s1, { x: data.x }, 'correct columns selected');

    const s2 = fromArrow(at, { columns: ['u', 'y'] });
    assert.deepEqual(s2.columnNames(), ['u', 'y'], 'select by column names');
    tableEqual(s2, { u: data.u, y: data.y }, 'correct columns selected');

    const s3 = fromArrow(at, { columns: not('u', 'y') });
    assert.deepEqual(s3.columnNames(), ['v', 'x'], 'select by helper');
    tableEqual(s3, { v: data.v, x: data.x }, 'correct columns selected');

    const s4 = fromArrow(at, { columns: { u: 'a', x: 'b'} });
    assert.deepEqual(s4.columnNames(), ['a', 'b'], 'select by helper');
    tableEqual(s4, { a: data.u, b: data.x }, 'correct columns selected');
  });

  it('imports Flechette Arrow tables', () => {
    const data = {
      u: [1, 2, 3, 4, 5],
      v: ['a', 'b', null, 'd', 'e']
    };
    const at = flechetteTable(data);
    tableEqual(fromArrow(at), data, 'arrow data');
  });

  it('can unpack Flechette Arrow tables', () => {
    const data = {
      u: [1, 2, 3, 4, 5],
      v: ['a', 'b', null, 'd', 'e'],
      x: ['cc', 'dd', 'cc', 'dd', 'cc'],
      y: ['aa', 'aa', null, 'bb', 'bb']
    };
    const at = flechetteTable(data, { v: utf8() });
    const dt = fromArrow(at);

    tableEqual(dt, data, 'arrow data');
    assert.ok(dt.column('x').keyFor, 'create dictionary column without nulls');
    assert.ok(dt.column('y').keyFor, 'create dictionary column with nulls');
  });

  it('keeps dictionary nulls within each Flechette batch', () => {
    const v = ['a', null, 'b', null, null, null, 'a', 'b', 'a', 'b'];
    for (const maxBatchRows of [3, 8]) {
      const at = toArrow(table({ v }), { maxBatchRows });
      assert.deepStrictEqual(fromArrow(at).array('v'), v);
    }
  });

  it('reserves a null key when all dictionary indices are in use', () => {
    for (const [indices, size] of [[int8(), 128], [uint8(), 256]]) {
      const v = Array.from({ length: size }, (_, i) => String(i));
      v.push(null);
      const types = { v: dictionary(utf8(), indices) };
      const dt = fromArrow(toArrow(table({ v }), { types, maxBatchRows: 64 }));
      assert.deepStrictEqual(dt.array('v'), v);
      const counts = dt.groupby('v').count();
      assert.strictEqual(counts.filter(d => d.v === null).get('count'), 1);
    }
  });

  it('keeps the source index type when the null key fits', () => {
    const types = { v: dictionary(utf8(), uint32()) };
    const arrow = toArrow(table({ v: ['a', null, 'b'] }), { types });
    const { keys } = fromArrow(arrow).groupby('v').groups();
    assert.deepStrictEqual(keys, new Uint32Array([0, 2, 1]));
  });

  it('can select Flechette Arrow columns', () => {
    const data = {
      u: [1, 2, 3, 4, 5],
      v: ['a', 'b', null, 'd', 'e'],
      x: ['cc', 'dd', 'cc', 'dd', 'cc'],
      y: ['aa', 'aa', null, 'bb', 'bb']
    };
    const at = flechetteTable(data);

    const s1 = fromArrow(at, { columns: 'x' });
    assert.deepEqual(s1.columnNames(), ['x'], 'select by column name');
    tableEqual(s1, { x: data.x }, 'correct columns selected');

    const s2 = fromArrow(at, { columns: ['u', 'y'] });
    assert.deepEqual(s2.columnNames(), ['u', 'y'], 'select by column names');
    tableEqual(s2, { u: data.u, y: data.y }, 'correct columns selected');

    const s3 = fromArrow(at, { columns: not('u', 'y') });
    assert.deepEqual(s3.columnNames(), ['v', 'x'], 'select by helper');
    tableEqual(s3, { v: data.v, x: data.x }, 'correct columns selected');

    const s4 = fromArrow(at, { columns: { u: 'a', x: 'b'} });
    assert.deepEqual(s4.columnNames(), ['a', 'b'], 'select by helper');
    tableEqual(s4, { a: data.u, b: data.x }, 'correct columns selected');
  });

  it('can read Flechette Arrow lists', () => {
    const l = [[1, 2, 3], null, [4, 5]];
    const at = flechetteTable({ l });

    if (getType(at, 'l').typeId !== Type.List) {
      assert.fail('Arrow column should have List type');
    }
    tableEqual(fromArrow(at), { l }, 'extract Arrow list');
  });

  it('can read Flechette Arrow fixed-size lists', () => {
    const l = [[1, 2], null, [4, 5]];
    const at = flechetteTable({ l });

    if (getType(at, 'l').typeId !== Type.FixedSizeList) {
      assert.fail('Arrow column should have FixedSizeList type');
    }
    tableEqual(fromArrow(at), { l }, 'extract Arrow list');
  });

  it('can read Flechette Arrow structs', () => {
    const s = [{ foo: 1, bar: [2, 3] }, null, { foo: 2, bar: [4] }];
    const at = flechetteTable({ s });

    if (getType(at, 's').typeId !== Type.Struct) {
      assert.fail('Arrow column should have Struct type');
    }
    tableEqual(fromArrow(at), { s }, 'extract Arrow struct');
  });

  it('can read nested Flechette Arrow structs', () => {
    const s = [{ foo: 1, bar: { bop: 2 } }, { foo: 2, bar: { bop: 3 } }];
    const at = flechetteTable({ s });

    if (getType(at, 's').typeId !== Type.Struct) {
      assert.fail('Arrow column should have Struct type');
    }
    tableEqual(fromArrow(at), { s }, 'extract nested Arrow struct');
  });
});
