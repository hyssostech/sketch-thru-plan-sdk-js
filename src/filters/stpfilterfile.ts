import { StpFilter } from './stpfilter';
import {
  StpFilterPart,
  isDim,
  needsUnitsVersion,
  partEntry
} from './stpfilterpart';
import { FILTER_TEXTS as T } from './stpfiltertexts';
import {
  JsonObject,
  StpFilterException,
  isBlank,
  isObject,
  sha256Hex,
  shown,
  toText
} from './values';

const FORMAT = 'stp-filters';
const FILE_VERSION = 2; // the file, and an entry with nothing newer in it
const UNITS_VERSION = 3; // an entry with several units, or a unit without its subordinates
const DIM_VERSION = 4; // an entry that dims what it leaves out
const PHASES_VERSION = 5; // an entry with phases

/** A file that is not a filter file, or was written by a newer STP. */
export class StpFilterFileException extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StpFilterFileException';
  }
}

/** One saved view: an id that survives a rename, a name, and a filter, parts, or both. */
export class StpSavedFilter {
  readonly description: string | null;
  readonly parts: readonly StpFilterPart[];
  /** True when what fails `filter` is dimmed and stays; false when it is hidden */
  readonly filterRestDimmed: boolean;

  /**
   * @param id - The stable id: it never changes, whatever the name
   * @param name - The name a planner sees
   * @param description - What it is for, or null
   * @param filter - The expression, or null for a view of parts only
   * @param parts - The parts
   * @param filterRestDimmed - True when what fails the expression is dimmed, not hidden
   * @throws StpFilterException when there is neither a filter nor a part
   */
  constructor(
    readonly id: string | null,
    readonly name: string | null,
    description: string | null,
    readonly filter: StpFilter | null,
    parts: readonly StpFilterPart[] = [],
    filterRestDimmed = false
  ) {
    if (!filter && parts.length === 0)
      throw new StpFilterException(T.noFilterNoParts);
    this.description = isBlank(description) ? null : description;
    this.parts = [...parts];
    this.filterRestDimmed = filter !== null && filterRestDimmed;
  }

  /** This view under another id and name. */
  with(id: string, name: string): StpSavedFilter {
    return new StpSavedFilter(
      id,
      name,
      this.description,
      this.filter,
      this.parts,
      this.filterRestDimmed
    );
  }

  /** Why this view cannot be saved, or null: no id or name, invalid, or holding an id of one plan. */
  problem(): string | null {
    if (isBlank(this.id)) return T.noId;
    if (isBlank(this.name)) return T.noName;
    const holders = [...(this.filter ? [this.filter] : []), ...this.parts];
    const errors = holders.flatMap((h) => h.validate());
    if (errors.length > 0) return errors.join('; ');
    const ids = holders.flatMap((h) => h.planIds());
    return ids.length > 0 ? T.namesPlanIds(ids) : null;
  }
}

/** A view of a file that was not read, and why. */
export interface StpFilterFileSkip {
  /** Its place in the file, from 0 */
  index: number;
  /** Its name, or null when it has none */
  name: string | null;
  reason: string;
}

/** What a filter file holds, in file order. */
export interface StpFilterFileContent {
  filters: StpSavedFilter[];
  skipped: StpFilterFileSkip[];
}

// Text, a number, true, false or null; an object or a list counts as nothing.
const scalar = (value: unknown): string | null =>
  typeof value === 'object' ? null : toText(value);

// 0 when there is no "v"; null when it is there but is not a whole number.
const versionOf = (node: JsonObject): number | null => {
  if (node.v === undefined) return 0;
  return Number.isInteger(node.v) ? (node.v as number) : null;
};

// The file's entries: an export's list, or one entry on its own.
const entriesOf = (root: unknown): unknown[] => {
  if (!isObject(root)) throw new StpFilterFileException(T.notAFile);
  if (root.filters === undefined && root.format === undefined) {
    if (root.filter === undefined && root.parts === undefined)
      throw new StpFilterFileException(T.notAFile);
    return [root];
  }
  if (root.format !== FORMAT || !Array.isArray(root.filters))
    throw new StpFilterFileException(T.notAFile);
  const version = versionOf(root);
  if (version === null || version > FILE_VERSION)
    throw new StpFilterFileException(T.newerFile(shown(root.v)));
  return root.filters;
};

// An entry with no version has no id: one from its name is the same at every read, and a save keeps it.
const legacyId = (name: string | null): string | null =>
  isBlank(name) ? null : sha256Hex(`stp-filter:${name}`).slice(0, 32);

// The view an entry holds; a StpFilterException says why it holds none.
const viewFrom = (entry: unknown): StpSavedFilter => {
  if (!isObject(entry)) throw new StpFilterException(T.notAFilter);
  const version = versionOf(entry);
  if (version === null) throw new StpFilterException(T.versionNotANumber);
  if (version > PHASES_VERSION)
    throw new StpFilterException(T.newerEntry(version));
  const name = scalar(entry.name);
  const parts = version >= 2 && Array.isArray(entry.parts) ? entry.parts : [];
  if (!isObject(entry.filter) && parts.length === 0)
    throw new StpFilterException(T.noFilter);
  const view = new StpSavedFilter(
    version === 0 ? legacyId(name) : scalar(entry.id),
    name,
    scalar(entry.description),
    isObject(entry.filter) ? StpFilter.from(entry.filter) : null,
    parts.map((p) => StpFilterPart.from(p)),
    isDim(entry.filterMode)
  );
  const problem = view.problem();
  if (problem !== null) throw new StpFilterException(problem);
  return view;
};

// The oldest entry version that holds the view, so an older STP reads what it can.
const versionFor = (view: StpSavedFilter): number => {
  if (view.parts.some((p) => p.kind === 'phases')) return PHASES_VERSION;
  if (view.filterRestDimmed || view.parts.some((p) => p.hasDim))
    return DIM_VERSION;
  return view.parts.some(needsUnitsVersion) ? UNITS_VERSION : FILE_VERSION;
};

const entryOf = (view: StpSavedFilter): JsonObject => {
  const problem = view.problem();
  if (problem !== null)
    throw new StpFilterException(T.cannotBeSaved(view.name, problem));
  return {
    v: versionFor(view),
    id: view.id,
    name: view.name,
    ...(view.description !== null && { description: view.description }),
    ...(view.filter && { filter: view.filter.toObject() }),
    ...(view.filterRestDimmed && { filterMode: 'dim' }),
    ...(view.parts.length > 0 && { parts: view.parts.map(partEntry) })
  };
};

/**
 * The filter file: `{"format":"stp-filters","v":2,"filters":[{"v":2,"id":I,"name":N,"description":D,"filter":{...},
 * "parts":[...]}, ...]}`. One entry on its own is a file of one; an older entry is read as it was meant.
 */
export const StpFilterFile = {
  /** The newest entry version this SDK reads. A newer entry is skipped, and the rest of its file is read. */
  newestEntryVersion: PHASES_VERSION,

  /**
   * Reads a filter file. An entry that is newer, invalid, unnamed, without an id, there twice or bound to one plan is
   * listed in `skipped` with the reason, and the rest are read.
   * @throws StpFilterFileException when it is not a filter file, or the file is of a newer STP
   */
  read(text: string): StpFilterFileContent {
    if (isBlank(text)) throw new StpFilterFileException(T.notAFile);
    let root: unknown;
    try {
      root = JSON.parse(text);
    } catch (e) {
      throw new StpFilterFileException(T.notAFileBecause((e as Error).message));
    }
    const content: StpFilterFileContent = { filters: [], skipped: [] };
    const ids = new Set<string | null>();
    entriesOf(root).forEach((entry, index) => {
      try {
        const view = viewFrom(entry);
        if (ids.has(view.id)) throw new StpFilterException(T.idTwice);
        ids.add(view.id);
        content.filters.push(view);
      } catch (e) {
        if (!(e instanceof StpFilterException)) throw e;
        const name = isObject(entry) ? scalar(entry.name) : null;
        content.skipped.push({
          index,
          name: isBlank(name) ? null : name,
          reason: e.message
        });
      }
    });
    return content;
  },

  /**
   * The one view a stored entry holds (a plan's or the Shared library's), under the id and name its record gives.
   * @param name - Blank: the entry's own name
   * @returns null when it holds none this SDK reads: damaged, several, or by a newer STP
   */
  readEntry(
    entry: string | null,
    id: string | null,
    name: string | null
  ): StpSavedFilter | null {
    if (isBlank(id) || isBlank(entry)) return null;
    try {
      const { filters } = StpFilterFile.read(entry);
      return filters.length === 1
        ? filters[0].with(id, isBlank(name) ? filters[0].name! : name)
        : null;
    } catch (e) {
      if (e instanceof StpFilterFileException) return null;
      throw e;
    }
  },

  /**
   * A file holding the views.
   * @throws StpFilterException when one cannot be saved
   */
  write(views: readonly StpSavedFilter[]): string {
    return JSON.stringify(
      { format: FORMAT, v: FILE_VERSION, filters: views.map(entryOf) },
      null,
      2
    );
  },

  /**
   * One view on its own.
   * @throws StpFilterException when it cannot be saved
   */
  writeOne(view: StpSavedFilter): string {
    return JSON.stringify(entryOf(view), null, 2);
  }
};
