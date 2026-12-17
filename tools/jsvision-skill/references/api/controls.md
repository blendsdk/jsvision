<!-- GENERATED FILE — do not edit by hand. Regenerate with `yarn skill:api`. Source: @jsvision/* JSDoc. -->

# API — Controls

Leaf input widgets and the `Input` validators.

Signatures are copied from the source types; every field/member carries the one-line intent from its JSDoc. Import these symbols from `@jsvision/ui`. For usage patterns see the recipes and `component-catalog.md`; this page is the exact-signature lookup.

## Button

A focusable command button.

```ts
new Button(text: string, opts: ButtonOptions = {})   // extends View
// methods & signals:
activation: ButtonActivation
```

## ButtonActivation

Read-only activation metadata for a Button.

```ts
interface ButtonActivation {
  label: string;   // Visible label after accelerator markers have been removed.
  command: string | null;   // Configured command, or `null` when activation is callback-only.
  hasCallback: boolean;   // Whether activation invokes an application callback in addition to any command.
}
```

## ButtonColumnOptions

Options accepted by the one-column convenience composer.

```ts
type ButtonColumnOptions = Pick<ButtonGroupOptions, 'minimumButtonWidth' | 'gap'>
```

## ButtonGroupMetrics

Intrinsic terminal-cell geometry for one logical Button group.

```ts
interface ButtonGroupMetrics {
  buttonWidth: number;   // Equal width assigned to every Button face.
  columnCount: number;   // Number of Button columns in the widest composed row.
  rowCount: number;   // Number of composed rows.
  width: number;   // Minimum width of the complete group, including horizontal gaps.
  height: number;   // Minimum height of the complete group, including wrapped-row gaps.
}
```

## ButtonGroupOptions

Cell-based options shared by Button-group measurement and composition.

```ts
interface ButtonGroupOptions {
  minimumButtonWidth?: number;   // Smallest width assigned to every Button. Defaults to the widest natural face.
  gap?: number;   // Cells between adjacent Button faces in one row. Defaults to `0`.
  maxColumns?: number;   // Maximum Buttons in one row. Omit to keep the complete group on one row.
  rowGap?: number;   // Rows between wrapped Button rows. Defaults to gap.
}
```

## ButtonOptions

Options for Button.

```ts
interface ButtonOptions {
  command?: string;   // A command name emitted when the button is activated. Handle it from a menu/status/app handler.
  onClick?: () => void;   // A callback fired when the button is activated, in addition to (or instead of) command.
  default?: boolean;   // Marks this as the dialog's default button: it also activates on `Enter` when the key is unconsumed.
  disabled?: boolean | (() => boolean);   // Greyed out and inert. Pass a getter to re-evaluate reactively when the signals it reads change.
}
```

## CheckGroup

A checkbox group bound to a `boolean[]` signal.

```ts
new CheckGroup(opts: CheckGroupOptions)   // extends Cluster
```

## CheckGroupOptions

Options for a CheckGroup.

```ts
interface CheckGroupOptions {
  labels: readonly string[];   // One label per checkbox; each may mark its hotkey letter with `~X~` (e.g. `'~B~old'`).
  value: Signal<boolean[]>;   // Two-way binding: one boolean flag per item, in label order.
}
```

## Input

A focusable single-line text editor.

```ts
new Input(opts: InputOptions)   // extends View
// methods & signals:
invalid
hasSelection: Signal<boolean>
selection: { start: number; end: number }
caretPos: number
getValueSignal(): Signal<string>
getMaxLength(): number
valid(): boolean
selectAll(enable = true): void
```

## InputOptions

Options for Input.

```ts
interface InputOptions {
  value: Signal<string>;   // The two-way bound text. Reading it renders the field; editing writes back. Required.
  maxLength?: number;   // UTF-16 cap on typed/pasted/filled text (whole-cluster truncation); default unbounded.
  validator?: Validator;   // A rule that filters keystrokes live and validates the completed value on focus-leave.
  placeholder?: string | Signal<string>;   // A muted hint shown while the bound value is empty; never part of the value. Static text or a signal.
}
```

## Label

A caption linked to a control.

```ts
new Label(text: string, link: View)   // extends View
```

## MultiCheckGroup

A multi-state checkbox group bound to a `number[]` signal (one state index per item).

```ts
new MultiCheckGroup(opts: MultiCheckGroupOptions)   // extends Cluster
```

## MultiCheckGroupOptions

Options for MultiCheckGroup.

```ts
interface MultiCheckGroupOptions {
  items: readonly string[];   // One label per item; each may mark its hotkey with `~X~`.
  states: string;   // The ordered marker glyphs, one per state (e.g. `' xX'`). The number of states is this string's length.
  value: Signal<number[]>;   // Two-way binding: one state index (`0`..states-1) per item, in item order.
}
```

## RadioGroup

A radio-button group bound to a `number` signal (the selected index).

```ts
new RadioGroup(opts: RadioGroupOptions)   // extends Cluster
```

## RadioGroupOptions

Options for a RadioGroup.

```ts
interface RadioGroupOptions {
  labels: readonly string[];   // One label per option; each may mark its hotkey letter with `~X~` (e.g. `'~L~eft'`).
  value: Signal<number>;   // Two-way binding to the selected option index.
}
```

## Slider

A focusable value slider bound two-way to a numeric `Signal` (see the module docs for glyphs and interaction).

```ts
new Slider(opts: SliderOptions)   // extends View
// methods & signals:
select(value: number): void
```

## SliderOptions

Construction options for a Slider.

```ts
interface SliderOptions {
  value: Signal<number>;   // Two-way numeric value: reading renders the thumb, an external write repaints and is clamped on read.
  min?: number;   // Range minimum (default 0).
  max?: number;   // Range maximum (default 100).
  step?: number;   // Arrow/wheel step (default 1).
  pageStep?: number;   // Page step for PgUp/PgDn (default `max(1, round((max - min) / 10))`).
  orientation?: 'horizontal' | 'vertical';   // Long axis (default `'horizontal'`).
  onInput?: (v: number) => void;   // Fired on every live change (drag move, arrow/page key, wheel).
  onChange?: (v: number) => void;   // Fired on each commit — a discrete key/wheel step, or the pointer-up ending a drag.
}
```

## Switch

A focusable on/off toggle bound two-way to a `Signal<boolean>` (see the module docs for glyphs, colours, and interaction).

```ts
new Switch(opts: SwitchOptions)   // extends View
// methods & signals:
select(on: boolean): void
```

## SwitchOptions

Construction options for a Switch.

```ts
interface SwitchOptions {
  i18n?: I18n;   // Explicit translation service for default state words.
  value: Signal<boolean>;   // Two-way bound on/off state: reading renders the knob; an external write repaints.
  label?: string;   // Optional caption drawn left of the track; `~X~` marks an `Alt`+hotkey.
  onLabel?: string;   // Text shown right of the track when on (default `'On'`); `''` hides it.
  offLabel?: string;   // Text shown right of the track when off (default `'Off'`); `''` hides it.
  disabled?: boolean;   // Non-interactive and dim when true (also not focusable).
}
```

## Text

A static, non-focusable text view.

```ts
new Text(content: string | (() => string), opts?: TextOptions)   // extends View
```

## TextOptions

Construction options for a Text.

```ts
interface TextOptions {
  severity?: TextSeverity;   // Paint the text in a semantic severity colour instead of the default static-text role: `'error'` → danger-red, `'warning'` → amber. Omit for the normal static-text colour.
}
```

## TextSeverity

A semantic severity for a Text — selects a danger/warning colour in place of the default static-text role.

```ts
type TextSeverity = 'error' | 'warning'
```

## Validator

A rule that constrains what an Input accepts.

```ts
interface Validator {
  isValidInput(s: string): boolean;   // Live per-keystroke gate: may this string exist mid-edit? Must accept partial input.
  isValid(s: string): boolean;   // Blocking gate run on completion / focus-leave: is the finished value acceptable?
  fill?(s: string): string;   // Optional post-keystroke rewrite. After accepting a keystroke, `Input` calls this and stores the returned string, letting a validator auto-insert formatting (e.g. `123` → `123-` for a `###-##` mask) or apply case transforms (`abc` → `ABC`). Return `s` unchanged when nothing applies. Only picture implements it; the other validators omit it. Never throws.
  error?: string;   // Optional message describing the invalid state, for you to surface to the user.
}
```

## buttonColumn

Compose one equal-width vertical column of Buttons.

```ts
buttonColumn(buttons: readonly Button[], options: ButtonColumnOptions = {}): Group
```

## buttonGroup

Compose equal-width Buttons in stable row-major order.

```ts
buttonGroup(buttons: readonly Button[], options: ButtonGroupOptions = {}, context?: LayoutMeasureContext): Group
```

## filter

Build a filter validator over an allowed-character set.

```ts
filter(chars: string): Validator
```

## lookup

Build an exact-membership validator over a fixed list of strings.

```ts
lookup(list: readonly string[]): Validator
```

## measureButtonGroup

Measure an equal-width logical group of Buttons in terminal cells.

```ts
measureButtonGroup(buttons: readonly Button[], options: ButtonGroupOptions = {}, context?: LayoutMeasureContext): ButtonGroupMetrics
```

## picture

Create a formatted-mask validator.

```ts
picture(mask: string, autoFill = true): Validator
```

## range

Build an integer-range validator.

```ts
range(min: number, max: number): Validator
```

## stringWidth

Display width of a string in whole grapheme clusters.

```ts
stringWidth(s: string, policy: WidthPolicyInput = WIDTH_MODE): number
```

## wrapText

Word-wrap `content` to `width` display columns — the same wrapping a Text view applies when it draws.

```ts
wrapText(content: string, width: number, policy: WidthPolicyInput = WIDTH_MODE): string[]
```
