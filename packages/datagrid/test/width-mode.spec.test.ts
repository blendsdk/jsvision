/**
 * Specification tests — Unicode width-mode propagation through the datagrid.
 *
 * The active `caps.unicode.widthMode` must drive auto-width column sizing, header/body alignment,
 * custom-cell clipping, and popup desired sizing. Default `wcwidth` behavior stays unchanged.
 */
import { test, expect } from 'vitest';
import { Group, createRenderRoot, resolveCapabilities, signal } from '@jsvision/ui';
import type { CapabilityProfile } from '@jsvision/core';
import { column } from '../src/column.js';
import { fromRows } from '../src/data-source.js';
import type { CellRenderer } from '../src/cell-draw.js';
import { EditableDataGrid } from '../src/grid.js';
import { ValueList } from '../src/value-list-popup.js';

function capsWith(widthMode: 'wcwidth' | 'ambiguous-wide'): CapabilityProfile {
  return resolveCapabilities({
    env: {},
    platform: 'linux',
    override: { colorDepth: 'truecolor', unicode: { widthMode } },
  }).profile;
}

interface Row {
  id: number;
  label: string;
  other: string;
}

/** Find the x position of a single-character cell in a buffer row, or -1. */
function findChar(render: ReturnType<typeof createRenderRoot>, row: number, ch: string, width: number): number {
  const buf = render.buffer();
  for (let x = 0; x < width; x += 1) if (buf.get(x, row)?.char === ch) return x;
  return -1;
}

function mountGrid(widthMode: 'wcwidth' | 'ambiguous-wide', renderer?: CellRenderer<Row, string>) {
  const W = 24;
  const H = 4;
  const rows = signal<Row[]>([{ id: 1, label: '¡¡', other: 'Z' }]);
  const columns = [
    column<Row, string>({
      id: 'label',
      title: 'A',
      value: (r) => r.label,
      width: renderer === undefined ? 'auto' : 3,
      minWidth: 1,
      ...(renderer === undefined ? {} : { render: renderer }),
    }),
    column<Row, string>({ id: 'other', title: 'X', value: (r) => r.other, width: 3 }),
  ];
  const grid = new EditableDataGrid<Row>({
    columns,
    source: fromRows(rows, { rowKey: (r) => r.id }),
  });
  grid.setLayout({ position: 'absolute', rect: { x: 0, y: 0, width: W, height: H } });
  const root = new Group();
  root.add(grid);
  const render = createRenderRoot({ width: W, height: H }, { caps: capsWith(widthMode) });
  render.mount(root);
  render.flush();
  return { grid, render, width: W };
}

test('auto-width columns and header/body alignment measure ambiguous characters with the active width mode', () => {
  const wide = mountGrid('ambiguous-wide');
  expect(wide.grid.widthMode).toBe('ambiguous-wide');
  // '¡¡' is 4 cells wide under ambiguous-wide → divider at x4, second column header/body at x5.
  expect(findChar(wide.render, 0, 'X', wide.width)).toBe(5);
  expect(findChar(wide.render, 1, 'Z', wide.width)).toBe(5);

  const narrow = mountGrid('wcwidth');
  expect(narrow.grid.widthMode).toBe('wcwidth');
  // '¡¡' is 2 cells wide under wcwidth → divider at x2, second column at x3.
  expect(findChar(narrow.render, 0, 'X', narrow.width)).toBe(3);
  expect(findChar(narrow.render, 1, 'Z', narrow.width)).toBe(3);
});

test('custom cell text clips by the active width mode instead of overflowing the cell', () => {
  const renderer: CellRenderer<Row, string> = (ctx) => {
    ctx.text(0, 0, '¡¡¡');
  };
  const wide = mountGrid('ambiguous-wide', renderer);
  // Fixed 3-cell column: only one 2-column '¡' fits; cell x2 stays blank.
  expect(wide.render.buffer().get(0, 1)?.char).toBe('¡');
  expect(wide.render.buffer().get(2, 1)?.char).toBe(' ');
  const narrow = mountGrid('wcwidth', renderer);
  expect(narrow.render.buffer().get(0, 1)?.char).toBe('¡');
  expect(narrow.render.buffer().get(2, 1)?.char).toBe('¡');
});

test('width-mode changes after mount re-measure the grid geometry on the next frame', () => {
  const W = 24;
  const H = 4;
  const rows = signal<Row[]>([{ id: 1, label: '¡¡', other: 'Z' }]);
  const grid = new EditableDataGrid<Row>({
    columns: [
      column<Row, string>({ id: 'label', title: 'A', value: (r) => r.label, width: 'auto', minWidth: 1 }),
      column<Row, string>({ id: 'other', title: 'X', value: (r) => r.other, width: 3 }),
    ],
    source: fromRows(rows, { rowKey: (r) => r.id }),
  });
  grid.setLayout({ position: 'absolute', rect: { x: 0, y: 0, width: W, height: H } });
  const root = new Group();
  root.add(grid);
  const render = createRenderRoot({ width: W, height: H }, { caps: capsWith('wcwidth') });
  render.mount(root);
  expect(findChar(render, 0, 'X', W)).toBe(3);

  render.setCaps(capsWith('ambiguous-wide'));
  render.flush();
  expect(grid.widthMode).toBe('ambiguous-wide');
  expect(findChar(render, 0, 'X', W)).toBe(5);
});

test('ValueList desired width uses the provided width mode', async () => {
  const label = '¡'.repeat(20);
  const narrow = new ValueList({
    distinct: () => Promise.resolve({ values: [label] }),
    onApply: () => undefined,
    widthMode: () => 'wcwidth',
  });
  const wide = new ValueList({
    distinct: () => Promise.resolve({ values: [label] }),
    onApply: () => undefined,
    widthMode: () => 'ambiguous-wide',
  });
  const root = new Group();
  root.add(narrow);
  root.add(wide);
  const render = createRenderRoot({ width: 60, height: 20 }, { caps: capsWith('ambiguous-wide') });
  render.mount(root);
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(wide.desiredWidth()).toBe(45); // 20 ambiguous chars × 2 + 5 marker cells
  expect(narrow.desiredWidth()).toBe(32); // 20 × 1 + 5 = 25, floored to the 32-cell chrome minimum
});
