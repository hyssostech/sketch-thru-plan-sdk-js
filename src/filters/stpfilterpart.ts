import { StpFilter, toBool } from './stpfilter';
import { FILTER_TEXTS as T } from './stpfiltertexts';
import {
  JsonObject,
  StpFilterException,
  isBlank,
  isObject,
  ordinal,
  shown,
  sortedSet,
  toText,
  trim
} from './values';

/** What a part of a view holds. */
export type StpFilterPartKind =
  | 'column'
  | 'slots'
  | 'chips'
  | 'unit'
  | 'preset'
  | 'tasks'
  | 'hidden'
  | 'condition'
  | 'phases';

/** A unit picked by designator, with or without its subordinates. */
export interface StpPickedUnit {
  designator: string;
  subordinates: boolean;
}

/** A task picked by hand: its plan id, and the words shown for it when it was picked (null: none). */
export interface StpPickedTask {
  id: string;
  shown: string | null;
}

/**
 * A phase that is on, by its name and, as a hint, its id (null: none). To find it in a plan, look for the id first, so a
 * rename keeps it, and else for the name, ignoring case, so the view reads the same in another plan.
 */
export interface StpPickedPhase {
  name: string;
  id: string | null;
}

/** The fields of a part. Which are set depends on its kind; the rest hold their defaults. */
interface PartData {
  kind: StpFilterPartKind;
  pane?: string;
  column?: string;
  header?: string;
  values?: string[];
  blanks?: boolean;
  from?: number;
  to?: number;
  key?: string;
  label?: string;
  condition?: StpFilter;
  units?: StpPickedUnit[];
  tasks?: StpPickedTask[];
  phases?: StpPickedPhase[];
}

const PANES = ['taskOrg', 'taskPane', 'syncMatrix'];

const notValid = (why: string): StpFilterException =>
  new StpFilterException(T.partNotValid(why));

// Reads a field of a part; what is wrong with the field is wrong with the part.
const field = <V>(read: () => V): V => {
  try {
    return read();
  } catch (e) {
    throw notValid((e as Error).message);
  }
};

const text = (value: unknown): string | null => field(() => toText(value));

const required = (value: unknown, what: string): string => {
  const given = text(value);
  if (isBlank(given)) throw notValid(T.partNeeds(what));
  return given;
};

const whole = (part: JsonObject, name: string): number => {
  const value = part[name];
  const n =
    typeof value === 'string' && /^[+-]?\d+$/.test(trim(value))
      ? Number(trim(value))
      : value;
  if (typeof n !== 'number' || !Number.isInteger(n) || Math.abs(n) > 0x7fffffff)
    throw notValid(T.notWhole(name));
  return n;
};

const list = (value: unknown, none: string): unknown[] => {
  if (!Array.isArray(value)) throw new StpFilterException(none);
  return value;
};

const item = (value: unknown, notObject: string): JsonObject => {
  if (!isObject(value)) throw new StpFilterException(notObject);
  return value;
};

const columnFrom = (o: JsonObject): PartData => {
  const values = list(o.values, T.columnNoValues)
    .map(text)
    .filter((v): v is string => v !== null);
  const blanks = field(() => toBool(o.blanks)) === true;
  const condition = isObject(o.condition)
    ? StpFilter.from(o.condition)
    : undefined;
  const pane = text(o.pane);
  if (pane === null || !PANES.includes(pane)) throw notValid(T.notAPane(pane));
  const column = text(o.column);
  if (isBlank(column)) throw notValid(T.columnNoColumn);
  const header = text(o.header);
  return {
    kind: 'column',
    pane,
    column,
    header: isBlank(header) ? column : header,
    values: sortedSet(values),
    blanks,
    condition
  };
};

const slotsFrom = (o: JsonObject): PartData => {
  const [from, to] = [whole(o, 'from'), whole(o, 'to')];
  if (from < 0 || to < from) throw notValid(T.slotsNotARange(from, to));
  return { kind: 'slots', pane: 'syncMatrix', from, to };
};

const unitFrom = (o: JsonObject): PartData => {
  if (!Array.isArray(o.units))
    return {
      kind: 'unit',
      units: [
        {
          designator: trim(required(o.designator, 'designator')),
          subordinates: true
        }
      ]
    };
  const read = o.units
    .map((u) => item(u, T.unitNotObject))
    .map((u) => ({
      designator: text(u.designator),
      subordinates: field(() => toBool(u.subordinates)) !== false
    }));
  if (read.length === 0) throw notValid(T.unitsNone);
  const units = new Map<string, StpPickedUnit>();
  for (const { designator, subordinates } of read) {
    if (isBlank(designator)) throw notValid(T.unitsBlank);
    const unit = { designator: trim(designator), subordinates };
    units.set(JSON.stringify(unit), unit);
  }
  return {
    kind: 'unit',
    units: [...units.values()].sort(
      (a, b) =>
        ordinal(a.designator, b.designator) ||
        Number(b.subordinates) - Number(a.subordinates)
    )
  };
};

// The ids of a part, trimmed; at least one, and none of them blank.
const idsFrom = (ids: (string | null)[]): string[] => {
  if (ids.length === 0) throw notValid(T.idsNone);
  return ids.map((id) => {
    if (isBlank(id)) throw notValid(T.idsBlank);
    return trim(id);
  });
};

const tasksFrom = (o: JsonObject): PartData => {
  const items = list(o.items, T.tasksNoItems).map((t) =>
    item(t, T.taskNotObject)
  );
  const words = items.map((t) => text(t.shown));
  const byId = new Map<string, string | null>();
  // A task picked twice keeps the first words it had.
  idsFrom(items.map((t) => text(t.id))).forEach((id, i) => {
    const shownAs = words[i];
    byId.set(id, byId.get(id) ?? (isBlank(shownAs) ? null : trim(shownAs)));
  });
  const values = sortedSet([...byId.keys()]);
  return {
    kind: 'tasks',
    values,
    tasks: values.map((id) => ({ id, shown: byId.get(id) ?? null }))
  };
};

const phasesFrom = (o: JsonObject): PartData => {
  const picked = list(o.items, T.phasesNoItems)
    .map((p) => item(p, T.phaseNotObject))
    .map((p) => ({ name: text(p.name), id: text(p.id) }));
  if (picked.length === 0) throw notValid(T.phasesNone);
  const phases = new Map<string, StpPickedPhase>();
  for (const { name, id } of picked) {
    if (isBlank(name)) throw notValid(T.phasesNoName);
    const phase = { name: trim(name), id: isBlank(id) ? null : trim(id) };
    // One id is one phase, by the first name it had; without an id, one name is one phase.
    const key = phase.id === null ? `name|${phase.name}` : `id|${phase.id}`;
    if (!phases.has(key)) phases.set(key, phase);
  }
  return {
    kind: 'phases',
    phases: [...phases.values()].sort(
      (a, b) => ordinal(a.name, b.name) || ordinal(a.id ?? '', b.id ?? '')
    )
  };
};

const conditionFrom = (o: JsonObject): PartData => {
  if (!isObject(o.filter)) throw new StpFilterException(T.conditionNoFilter);
  return { kind: 'condition', condition: StpFilter.from(o.filter) };
};

const dataFrom = (o: JsonObject): PartData => {
  const kind = text(o.kind);
  switch (kind) {
    case 'column':
      return columnFrom(o);
    case 'slots':
      return slotsFrom(o);
    case 'chips':
      return {
        kind,
        key: required(o.key, 'key'),
        label: required(o.label, 'label')
      };
    case 'unit':
      return unitFrom(o);
    case 'preset':
      return {
        kind,
        key: required(o.id, 'id'),
        label: required(o.label, 'label')
      };
    case 'tasks':
      return tasksFrom(o);
    case 'hidden':
      return {
        kind,
        values: sortedSet(idsFrom(list(o.ids, T.hiddenNoIds).map(text)))
      };
    case 'condition':
      return conditionFrom(o);
    case 'phases':
      return phasesFrom(o);
    default:
      throw new StpFilterException(T.partKind(kind));
  }
};

/** True for "dim", false when there is no mode. A mode this SDK does not know is an error, never read as hide. */
export const isDim = (mode: unknown): boolean => {
  if (mode === undefined) return false;
  if (mode === 'dim') return true;
  throw new StpFilterException(T.notAMode(shown(mode)));
};

// The chip families whose rest is dimmed; a part of another kind has none.
const familiesFrom = (o: JsonObject, kind: StpFilterPartKind): string[] => {
  if (o.dim === undefined) return [];
  if (!Array.isArray(o.dim))
    throw new StpFilterException(T.familiesNotAList(shown(o.dim)));
  const families = sortedSet(
    o.dim.map(text).filter((f): f is string => !isBlank(f))
  );
  if (kind !== 'chips' && families.length > 0)
    throw notValid(T.noFamilies(kind));
  return families;
};

/**
 * One part of a saved view: a pane's column filter, the Sync Matrix slots, the quick-filter chips, picked units, a
 * pre-defined Map filter, picked tasks, hidden symbols, a composed condition, or the plan's phases that are on.
 */
export class StpFilterPart {
  readonly kind: StpFilterPartKind;
  /** The pane it came from ("taskOrg", "taskPane", "syncMatrix"), or null */
  readonly pane: string | null;
  /** A column part's column key and header */
  readonly column: string | null;
  readonly header: string | null;
  /** A column part's ticked values, a tasks part's task ids or a hidden part's symbol ids, in ordinal order */
  readonly values: readonly string[];
  /** A column part: true when "(Blanks)" is ticked */
  readonly blanks: boolean;
  /** A slots part's first and last slot */
  readonly from: number;
  readonly to: number;
  /** The chips' bar key, or the Map filter's id */
  readonly key: string | null;
  /** The chips' or the Map filter's label */
  readonly label: string | null;
  /** A condition part's filter, or the condition a column part maps to (null: none) */
  readonly condition: StpFilter | null;
  /** A unit part's units */
  readonly pickedUnits: readonly StpPickedUnit[];
  /** A tasks part's tasks, in the order of `values` */
  readonly pickedTasks: readonly StpPickedTask[];
  /** A phases part's phases, in ordinal order of name, then id. A task that is in any of them (StpPhase.contains) passes */
  readonly pickedPhases: readonly StpPickedPhase[];
  /** True when what fails the part is dimmed and stays; false when it is hidden */
  readonly restDimmed: boolean;
  /** The chip families ("Affiliation") whose rest is dimmed; empty for any other part */
  readonly dimmedChips: readonly string[];

  private constructor(
    data: PartData,
    restDimmed: boolean,
    dimmedChips: string[]
  ) {
    this.kind = data.kind;
    this.pane = data.pane ?? null;
    this.column = data.column ?? null;
    this.header = data.header ?? null;
    this.values = data.values ?? [];
    this.blanks = data.blanks ?? false;
    this.from = data.from ?? 0;
    this.to = data.to ?? 0;
    this.key = data.key ?? null;
    this.label = data.label ?? null;
    this.condition = data.condition ?? null;
    this.pickedUnits = data.units ?? [];
    this.pickedTasks = data.tasks ?? [];
    this.pickedPhases = data.phases ?? [];
    this.restDimmed = restDimmed;
    this.dimmedChips = dimmedChips;
  }

  /**
   * Reads a part from its JSON text.
   * @throws StpFilterException when it is not one
   */
  static parse(json: string): StpFilterPart {
    let token: unknown;
    try {
      token = JSON.parse(json);
    } catch (e) {
      throw new StpFilterException(T.partNotJson((e as Error).message));
    }
    return StpFilterPart.from(token);
  }

  /**
   * Reads a part from the object its JSON stands for, as a view's "parts" holds it. This is also how to make one:
   * `StpFilterPart.from({ kind: 'slots', from: 0, to: 10 })`.
   * @throws StpFilterException when it is not one
   */
  static from(token: unknown): StpFilterPart {
    if (!isObject(token)) throw new StpFilterException(T.partNotObject);
    const data = dataFrom(token);
    const dimmed = isDim(token.mode);
    if (dimmed && (data.kind === 'hidden' || data.kind === 'chips'))
      throw notValid(T.noMode(data.kind));
    return new StpFilterPart(data, dimmed, familiesFrom(token, data.kind));
  }

  /** True when the part, or a chip family of it, dims what it leaves out. */
  get hasDim(): boolean {
    return this.restDimmed || this.dimmedChips.length > 0;
  }

  /** True when the part names things by an id of one plan (picked tasks, hidden symbols): its view never leaves the plan. */
  get holdsPlanIds(): boolean {
    return this.kind === 'tasks' || this.kind === 'hidden';
  }

  /** What is wrong with its condition, one line per problem. */
  validate(): string[] {
    return this.condition?.validate() ?? [];
  }

  /** The plan ids its condition names, which it never may (picked tasks and hidden symbols are not counted). */
  planIds(): string[] {
    return this.condition?.planIds() ?? [];
  }
}

const isOneSubtree = (part: StpFilterPart): boolean =>
  part.pickedUnits.length === 1 && part.pickedUnits[0].subordinates;

/** True for a unit part STP reads only since entry version 3: several units, or one without its subordinates. */
export const needsUnitsVersion = (part: StpFilterPart): boolean =>
  part.kind === 'unit' && !isOneSubtree(part);

/** The part as the file holds it, its mode aside. */
export const partFields = (part: StpFilterPart): JsonObject => {
  const { kind } = part;
  switch (kind) {
    case 'column':
      return {
        kind,
        pane: part.pane,
        column: part.column,
        header: part.header,
        values: part.values,
        ...(part.blanks && { blanks: true }),
        ...(part.condition && { condition: part.condition.toObject() })
      };
    case 'slots':
      return { kind, from: part.from, to: part.to };
    case 'chips':
      return { kind, key: part.key, label: part.label };
    case 'unit':
      return isOneSubtree(part)
        ? { kind, designator: part.pickedUnits[0].designator }
        : { kind, units: part.pickedUnits };
    case 'preset':
      return { kind, id: part.key, label: part.label };
    case 'tasks':
      return {
        kind,
        items: part.pickedTasks.map((t) =>
          t.shown === null ? { id: t.id } : { id: t.id, shown: t.shown }
        )
      };
    case 'hidden':
      return { kind, ids: part.values };
    case 'condition':
      return { kind, filter: part.condition!.toObject() };
    case 'phases':
      return {
        kind,
        items: part.pickedPhases.map((p) =>
          p.id === null ? { name: p.name } : { name: p.name, id: p.id }
        )
      };
  }
};

/** The part as the file holds it. The rest hidden is written as nothing, so a view without a dim is written as before. */
export const partEntry = (part: StpFilterPart): JsonObject => ({
  ...partFields(part),
  ...(part.restDimmed && { mode: 'dim' }),
  ...(part.dimmedChips.length > 0 && { dim: part.dimmedChips })
});
