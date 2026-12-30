import { STP_FILTER_TABLE } from './stpfiltertable';
import { isBlank, trim } from './values';

/** An attribute a filter can test, as STP declares it. */
export interface StpFilterAttribute {
  /** The name a filter uses ("attr") */
  name: string;
  /** What kind of value it holds: one of `values`, any text, a number, or an instant */
  kind: 'enum' | 'text' | 'number' | 'time';
  /** True when a range applies */
  ordered: boolean;
  /** The accepted names of an enum attribute (any case) */
  values?: string[];
  /** The order of `values`, one rank each, when a range applies; names of one rank mean the same */
  ranks?: number[];
  /** Set when its values are ids of one plan's objects: what a message calls one */
  planIdLabel?: string;
}

/** A slot: a value filled when the filter is applied. */
export interface StpFilterSlot {
  name: string;
  /** The attribute it fills; null when it names a unit (the top of a subtree) */
  attribute: string | null;
}

/** What the generated table holds. */
export interface StpFilterTable {
  attributes: StpFilterAttribute[];
  slots: StpFilterSlot[];
  /** The names of the phase colours, in the order new phases take them */
  phaseColors: string[];
}

/** Every attribute a filter can test (generated from STP). */
export const STP_FILTER_ATTRIBUTES: readonly StpFilterAttribute[] =
  STP_FILTER_TABLE.attributes;

/** Every slot a filter can use (generated from STP). */
export const STP_FILTER_SLOTS: readonly StpFilterSlot[] =
  STP_FILTER_TABLE.slots;

export const findAttribute = (
  name: string | null
): StpFilterAttribute | undefined =>
  STP_FILTER_ATTRIBUTES.find((a) => a.name === name);

export const findSlot = (name: string | null): StpFilterSlot | undefined =>
  STP_FILTER_SLOTS.find((s) => s.name === name);

// The enum names are ASCII; no other letter is ever taken for one of theirs.
const lower = (text: string): string =>
  text.replace(/[A-Z]/g, (c) => c.toLowerCase());

const NUMBER = /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i;
const LARGEST = 7.922816251426434e28; // .NET's decimal

const TIME =
  '(?:[T ](\\d{2}):(\\d{2})(?::(\\d{2})(?:\\.(\\d{1,7}))?)?(Z|[+-]\\d{2}:\\d{2})?)?$';
const ISO = new RegExp(`^(\\d{4})-(\\d{2})-(\\d{2})${TIME}`);
const US = new RegExp(`^(\\d{2})/(\\d{2})/(\\d{4})${TIME}`); // how STP writes an instant back

// Milliseconds since 1970 (a time without a zone is UTC), or null. STP takes a few looser forms too ("25 Dec").
const instant = (text: string): number | null => {
  const iso = ISO.exec(text);
  const us = iso ? null : US.exec(text);
  const m = iso ?? us;
  if (!m) return null;
  const [year, month, day] = (
    iso ? [m[1], m[2], m[3]] : [m[3], m[1], m[2]]
  ).map(Number);
  const [hour, minute, second] = [m[4], m[5], m[6]].map((n) => Number(n ?? 0));
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  if (year < 1 || date.getUTCMonth() !== month - 1) return null;
  if (hour > 23 || minute > 59 || second > 59) return null;
  const [zh, zm] =
    m[8] && m[8] !== 'Z' ? m[8].slice(1).split(':').map(Number) : [0, 0];
  if (zm > 59 || zh * 60 + zm > 14 * 60) return null;
  const offset = (m[8]?.startsWith('-') ? -1 : 1) * (zh * 60 + zm);
  return (
    date.getTime() +
    ((hour * 60 + minute - offset) * 60 + second + Number(`0.${m[7] ?? 0}`)) *
      1000
  );
};

/** The value's place in the attribute's order (an enum's rank, a number, an instant); null when it is not one of its values. */
export const keyOf = (
  attribute: StpFilterAttribute,
  value: string | null
): number | null => {
  if (isBlank(value)) return null;
  const text = trim(value);
  switch (attribute.kind) {
    case 'enum': {
      const at = (attribute.values ?? []).findIndex(
        (v) => lower(v) === lower(text)
      );
      return at < 0 ? null : (attribute.ranks?.[at] ?? at);
    }
    case 'number': {
      const n = NUMBER.test(text) ? Number(text) : NaN;
      return Math.abs(n) <= LARGEST ? n : null;
    }
    case 'time':
      return instant(text);
    default:
      return null;
  }
};

/** True when the value may stand in the attribute's eq / in list, or, with `rangeEnd`, at an end of its range. */
export const accepts = (
  attribute: StpFilterAttribute,
  value: string | null,
  rangeEnd: boolean
): boolean => {
  if (isBlank(value)) return false;
  // STP sends times as it was given them (HHmm, a DTG), so a list takes any text; a range end needs an instant.
  if (attribute.kind === 'text' || (attribute.kind === 'time' && !rangeEnd))
    return true;
  return keyOf(attribute, value) !== null;
};
