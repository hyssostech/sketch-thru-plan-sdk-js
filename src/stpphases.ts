import { STP_FILTER_TABLE } from './filters/stpfiltertable';
import type { StpTask } from './stptypes';

/**
 * The names of the phase colours this SDK knows, in the order STP gives them to new phases (generated from STP). A new
 * phase, or a phase whose colour changes, takes one of these. A later STP may send another name.
 */
export const STP_PHASE_COLORS: readonly string[] = STP_FILTER_TABLE.phaseColors;

/**
 * A phase of the plan: a named, coloured range of time slots, shared by everyone in the session. A plan has one set of
 * phases; they may overlap and leave gaps. Which tasks are in a phase is worked out (`contains`), never stored.
 */
export class StpPhase {
  /**
   * Type of item: "plan_phase"
   */
  fsTYPE = 'plan_phase';
  /**
   * The phase's id; a rename keeps it
   */
  poid = '';
  /**
   * The phase's name. Two clients naming at the same moment can leave two phases with one name: show both
   */
  name = '';
  /**
   * The first time slot of the phase
   */
  startTime = 0;
  /**
   * The last time slot of the phase, included in it
   */
  endTime = 0;
  /**
   * The name of the phase's colour; the app gives it its value. Usually one of STP_PHASE_COLORS, but a later STP may
   * send another name: show such a phase in a neutral colour, and send the name back unchanged
   */
  color: string | null = null;
  /**
   * What the phase is for, in free text; may be empty
   */
  description = '';
  /**
   * When this version was written, as STP keeps it
   */
  dbTimestamp: string | null = null;
  /**
   * When the phase was created, as STP keeps it
   */
  dbCreationTimestamp: string | null = null;
  /**
   * This version's id, changed by every write: the `baseVersion` of a later updatePhase or deletePhase
   */
  dbVersion = '';
  /**
   * Properties clients keep on the phase; undefined when there are none
   */
  extensions?: Record<string, unknown>;

  /** @ignore */
  static of(wire: StpPhase): StpPhase {
    return Object.assign(new StpPhase(), wire);
  }

  /**
   * True when the task is in this phase: their slots overlap, first and last slot included, or the task has no time
   * (0-0 or none), which puts it in every phase.
   *
   * The rule is STP's; it is written again here so a client can draw a plan without asking for each task. The tests
   * check it against rows recorded from STP.
   * @param task - The task; null is a task with no time
   */
  contains(task: Pick<StpTask, 'startTime' | 'endTime'> | null): boolean {
    const from = task?.startTime ?? 0;
    const to = task?.endTime ?? 0;
    return (
      (from === 0 && to === 0) || (from <= this.endTime && to >= this.startTime)
    );
  }
}

/**
 * A phase as addPhase and updatePhase take it. A StpPhase read from STP is one: what STP alone writes (its timestamps and
 * version) is not sent.
 */
export type StpPhaseInput = Pick<StpPhase, 'name' | 'startTime' | 'endTime'> &
  Partial<Pick<StpPhase, 'poid' | 'color' | 'description' | 'extensions'>>;

/**
 * What became of a write to the plan's phases: `done`; or refused, with nothing stored: `stale` (someone wrote the phase
 * since it was read; also an add of an id the plan holds), `gone` (no longer in the plan), `no_scenario` (the session has no
 * plan), `name_taken` (another phase has the name, ignoring case).
 */
export type StpPhaseStatus =
  'done' | 'stale' | 'gone' | 'no_scenario' | 'name_taken';

/** STP's answer to a write of a phase. A refusal is an answer, not an error: check `status`. */
export interface StpPhaseOutcome {
  status: StpPhaseStatus;
  /** Why it was refused, to show the user; null when done */
  message: string | null;
  /** The phase as STP holds it now (for `name_taken`, the one that has the name); null when it holds none, and after a delete */
  phase: StpPhase | null;
}

/** A phase as the write calls send it. @ignore */
export function phaseParam({
  poid,
  name,
  startTime,
  endTime,
  color,
  description,
  extensions
}: StpPhaseInput): object {
  return { poid, name, startTime, endTime, color, description, extensions };
}
