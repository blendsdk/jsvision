/**
 * Recognise terminal query-response escape sequences.
 *
 * A single implementation of the reply grammars, shared by two callers so the
 * grammar lives in one place:
 * - The capability probe ({@link ../capability/query.js}) turns recognised
 *   replies into capability hints and forwards everything else as input.
 * - The input decoder routes recognised replies to its query channel (never the
 *   key-event stream), so a terminal reply can never surface as a keystroke.
 *
 * Security posture: replies are untrusted data. Only exact, fully-terminated
 * grammar matches are recognised; partial or malformed bytes return `null` so
 * the caller treats them as ordinary input. Replies are parsed, never evaluated.
 */

/** The capability hints a recognised reply can contribute. */
export interface RuntimeHint {
  /** Whether synchronized output (mode 2026) is supported. */
  sync2026?: boolean;
  /** Keyboard protocol hints reported by a live probe reply. */
  keyboard?: {
    /** Whether Kitty keyboard protocol is supported (`CSI ? u` reply, including flags value 0). */
    kittyFlags?: boolean;
    /** Whether xterm `modifyOtherKeys` is supported (`CSI > 4 ; <value> m` reply, values 0–3). */
    modifyOtherKeys?: boolean;
  };
}

/** A recognised query-response match: end index, classification, and capability hint. */
export interface ResponseMatch {
  /** Index just past the consumed sequence. */
  readonly end: number;
  /** Grammar classification of the matched response. */
  readonly kind: 'da1' | 'da2' | 'xtversion' | 'decrpm' | 'kitty-flags' | 'xtqmodkeys';
  /** Capability hint extracted from the sequence (empty for pure-demux matches). */
  readonly hint: RuntimeHint;
}

/**
 * The outcome of scanning for a reply grammar:
 * - a {@link ResponseMatch} — a complete, recognised reply;
 * - `'incomplete'` — an opened introducer (CSI/DCS) whose terminator has not
 *   arrived yet, so the caller must **carry** the fragment to the next chunk
 *   rather than treat it as input (a partial reply must never fall through to the
 *   keyboard branch and leak as an `Alt`-prefixed key);
 * - `null` — the bytes there are not a recognised reply (ordinary input).
 */
export type ResponseScan = ResponseMatch | 'incomplete' | null;

// Control-byte constants used by the grammar matchers.
const ESC = 0x1b;
const CSI_INTRODUCER = 0x5b; // '['
const DCS_INTRODUCER = 0x50; // 'P'
const ST_FINAL = 0x5c; // '\' (the second byte of the ST terminator ESC \)
const BEL = 0x07;

/**
 * Attempt to match a known query-response grammar at `start`. Returns the match
 * (its end index, classification, and capability hint) or `null` when the bytes
 * there are not a complete, recognised response.
 *
 * @param bytes The buffer to scan.
 * @param start The index to attempt a match at.
 * @returns A {@link ResponseScan}: a match, `'incomplete'` (carry), or `null` (not a response).
 */
export function matchResponse(bytes: Uint8Array, start: number): ResponseScan {
  if (bytes[start] !== ESC) {
    return null;
  }
  const introducer = bytes[start + 1];
  if (introducer === CSI_INTRODUCER) {
    return matchCsi(bytes, start);
  }
  if (introducer === DCS_INTRODUCER) {
    return matchDcs(bytes, start);
  }
  return null;
}

/**
 * Match a CSI response: `ESC [` then parameter bytes (0x30–0x3f), intermediate
 * bytes (0x20–0x2f), and a final byte (0x40–0x7e). Recognised grammars are the
 * primary/secondary DA (`…c`), the `?2026` DECRPM (`…$y`), the bounded Kitty
 * keyboard flags report (`?<0–65535>u`), and the bounded xterm XTQMODKEYS
 * report (`>4;<0–3>m`); any other CSI returns `null` (left for the caller to
 * treat as input).
 */
function matchCsi(bytes: Uint8Array, start: number): ResponseScan {
  let j = start + 2;

  const paramsStart = j;
  while (j < bytes.length && bytes[j] >= 0x30 && bytes[j] <= 0x3f) {
    j += 1;
  }
  const params = decodeAscii(bytes, paramsStart, j);

  const intermediatesStart = j;
  while (j < bytes.length && bytes[j] >= 0x20 && bytes[j] <= 0x2f) {
    j += 1;
  }
  const intermediates = decodeAscii(bytes, intermediatesStart, j);

  if (j >= bytes.length) {
    return 'incomplete'; // opened CSI, no final byte yet — carry to the next chunk
  }
  const final = bytes[j];
  if (final < 0x40 || final > 0x7e) {
    return null; // not a valid CSI final byte
  }
  const end = j + 1;

  // Primary DA (`?…c`) / Secondary DA (`>…c`): recognised and consumed so they
  // don't leak as input; no concrete capability field is derived from them.
  if (final === 0x63 && params.startsWith('?')) {
    return { end, kind: 'da1', hint: {} };
  }
  if (final === 0x63 && params.startsWith('>')) {
    return { end, kind: 'da2', hint: {} };
  }

  // Synchronized-output report: `ESC [ ? 2026 ; <value> $ y` (DECRPM).
  if (final === 0x79 && intermediates === '$' && params.startsWith('?')) {
    const fields = params.slice(1).split(';');
    if (fields[0] !== '2026') {
      return null; // a DECRPM for a mode we did not query → not our response
    }
    // value 0 = mode not recognised; 1/2/3/4 = recognised (supported).
    const recognised = fields[1] !== undefined && fields[1] !== '0';
    return { end, kind: 'decrpm', hint: recognised ? { sync2026: true } : {} };
  }

  // Kitty keyboard flags report: `ESC [ ? <flags> u`, where flags is 0–65535.
  if (
    final === 0x75 &&
    intermediates.length === 0 &&
    params.length >= 2 &&
    params.length <= 6 &&
    params.startsWith('?') &&
    /^[0-9]+$/.test(params.slice(1)) &&
    Number(params.slice(1)) <= 0xffff
  ) {
    return { end, kind: 'kitty-flags', hint: { keyboard: { kittyFlags: true } } };
  }

  // xterm XTQMODKEYS report: `ESC [ > 4 ; <value> m`, where value is 0–3 (0 supported/off).
  if (final === 0x6d && intermediates.length === 0 && /^>4;[0-3]$/.test(params)) {
    return { end, kind: 'xtqmodkeys', hint: { keyboard: { modifyOtherKeys: true } } };
  }

  return null;
}

/**
 * Match a DCS response (XTVERSION): `ESC P … ST`, where ST is `ESC \` or BEL.
 * Recognised and consumed for demultiplexing; no concrete field is derived.
 */
function matchDcs(bytes: Uint8Array, start: number): ResponseScan {
  let j = start + 2;
  while (j < bytes.length) {
    if (bytes[j] === ESC && bytes[j + 1] === ST_FINAL) {
      return { end: j + 2, kind: 'xtversion', hint: {} };
    }
    if (bytes[j] === BEL) {
      return { end: j + 1, kind: 'xtversion', hint: {} };
    }
    j += 1;
  }
  return 'incomplete'; // opened DCS (ESC P), no terminator yet — carry to the next chunk
}

/** Decode a byte range as an ASCII string (response grammars are ASCII). */
function decodeAscii(bytes: Uint8Array, start: number, end: number): string {
  let out = '';
  for (let k = start; k < end; k += 1) {
    out += String.fromCharCode(bytes[k]);
  }
  return out;
}
