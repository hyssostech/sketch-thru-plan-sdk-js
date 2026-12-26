import { StpFilterFile, StpSavedFilter } from './stpfilterfile';

/** A saved view as STP sends it, in answers and events alike. */
export interface StpStoredViewWire {
  id: string;
  name: string;
  filter: Record<string, unknown> | null;
  author: string | null;
  stamp: string;
  written: string | null;
}

/**
 * A saved view of This plan or of the Shared library, as STP holds it. Send its `stamp` back with a change or a delete:
 * STP refuses it (`stale`) when someone wrote the view in between.
 */
export class StpStoredView {
  private constructor(
    /** The stable id: it never changes, whatever the name */
    readonly id: string,
    readonly name: string,
    /** The view as one filter file entry; null when STP holds a damaged one */
    readonly filter: Record<string, unknown> | null,
    /** Who wrote this version */
    readonly author: string | null,
    /** This version's stamp, changed by every write */
    readonly stamp: string,
    /** When this version was written (UTC, ISO 8601) */
    readonly written: string | null
  ) {}

  /** @ignore */
  static of(wire: StpStoredViewWire): StpStoredView {
    return new StpStoredView(
      wire.id,
      wire.name,
      wire.filter,
      wire.author,
      wire.stamp,
      wire.written
    );
  }

  /** The view to read, change and send back; null when this SDK cannot read it (damaged, or written by a newer STP). */
  toSavedFilter(): StpSavedFilter | null {
    return StpFilterFile.readEntry(
      this.filter && JSON.stringify(this.filter),
      this.id,
      this.name
    );
  }
}

/**
 * What became of a write to This plan's views: `done`; or refused, with nothing stored: `stale` (someone wrote the view since
 * it was read; also an add of an id the plan holds), `gone` (no longer in the plan), `no_scenario` (the session has no plan).
 */
export type StpPlanViewStatus = 'done' | 'stale' | 'gone' | 'no_scenario';

/**
 * What became of a write to the Shared library: `done`; or refused, with nothing stored: `stale`, `gone`, `name_taken`
 * (another view has the name, ignoring case), `plan_only` (it picks tasks or hides symbols of one plan), `invalid`,
 * `unavailable` (this server has no Shared library it can use).
 */
export type StpSharedViewStatus =
  | 'done'
  | 'stale'
  | 'gone'
  | 'name_taken'
  | 'plan_only'
  | 'invalid'
  | 'unavailable';

/** STP's answer to a write. A refusal is an answer, not an error: check `status`. */
export interface StpViewResult<Status extends string> {
  status: Status;
  /** Why it was refused, to show the user; null when done */
  message: string | null;
  /** The view as STP holds it now (for `name_taken`, the one that has the name); null when it holds none */
  view: StpStoredView | null;
}

/** The Shared library, or why this server has none. */
export interface StpSharedViewList {
  available: boolean;
  /** Why it is not available; null when it is */
  reason: string | null;
  views: StpStoredView[];
}

/** A view as the write calls send it. @ignore */
export function viewParam(view: StpSavedFilter): object {
  return {
    id: view.id,
    name: view.name,
    filter: JSON.parse(StpFilterFile.writeOne(view))
  };
}

/** A wire view, or null. @ignore */
export function storedView(
  wire: StpStoredViewWire | null
): StpStoredView | null {
  return wire && StpStoredView.of(wire);
}
