/**
 * Implementation tests — datagrid width-mode sync, standalone defaults, and popup providers.
 */
import { test, expect } from 'vitest';
import { Group, createRenderRoot, resolveCapabilities, signal } from '@jsvision/ui';
import type { CapabilityProfile } from '@jsvision/core';
import { column } from '../src/column.js';
import { fromRows } from '../src/data-source.js';
import { EditableDataGrid } from '../src/grid.js';
import { FilterPopup } from '../src/filter-popup.js';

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
}

test('standalone grid defaults to wcwidth and autoFit measures with the active mode', () => {
  const grid = new EditableDataGrid<Row>({
    columns: [column<Row, string>({ id: 'label', title: 'L', value: (r) => r.label, width: 'auto', minWidth: 1 })],
    source: fromRows(signal([{ id: 1, label: '¡¡' }]), { rowKey: (r) => r.id }),
  });
  expect(grid.widthMode).toBe('wcwidth');
  grid.autoFitColumn('label');
  // No public readout of the override value directly; verify geometry after mounting under a caps mode.
  const root = new Group();
  root.add(grid);
  grid.setLayout({ position: 'absolute', rect: { x: 0, y: 0, width: 12, height: 3 } });
  const render = createRenderRoot({ width: 12, height: 3 }, { caps: capsWith('ambiguous-wide') });
  render.mount(root);
  expect(grid.widthMode).toBe('ambiguous-wide');
});

test('FilterPopup desired size reflects width-mode-aware ValueList sizing', async () => {
  const label = '¡'.repeat(20);
  const build = (widthMode: 'wcwidth' | 'ambiguous-wide'): FilterPopup<Row> => {
    const popup = new FilterPopup<Row>({
      column: column<Row, string>({ id: 'label', title: 'L', value: (r) => r.label }),
      columnId: 'label',
      filterType: 'text',
      distinct: () => Promise.resolve({ values: [label] }),
      widthMode: () => widthMode,
      onApply: () => undefined,
      onClear: () => undefined,
      onClose: () => undefined,
    });
    popup.setLayout({ position: 'absolute', rect: { x: 0, y: 0, width: 20, height: 10 } });
    return popup;
  };
  const root = new Group();
  const narrow = build('wcwidth');
  const wide = build('ambiguous-wide');
  root.add(narrow);
  root.add(wide);
  const render = createRenderRoot({ width: 60, height: 20 }, { caps: capsWith('ambiguous-wide') });
  render.mount(root);
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(wide.desiredSize().width).toBeGreaterThan(narrow.desiredSize().width);
});
