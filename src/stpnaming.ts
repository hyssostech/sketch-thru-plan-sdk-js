/**
 * The naming convention (STP 5.12.1): the word lists, naming rows and registrations STP parses names with. Every type
 * here is STP's own JSON, so its property names are the contract's, in snake_case.
 */

/** Whose layer a publish replaces: the server's, in force in every plan loaded on it, or the loaded plan's */
export type NamingTarget = 'global' | 'plan';

/** The stamp of one customization layer folded into the effective naming convention */
export interface NamingLayerStamp {
  /** `global`, `plan` or `session` */
  layer: string;
  /** Identifies the layer's content as stored. This is the `baseStamp` a publish to the layer needs */
  stamp: string;
  /**
   * Plan layer only: false after a publish until the plan's store has taken it. The plan's clients then get the notice
   * again, with the same stamp and true
   */
  stored?: boolean;
  /** Plan layer only: the plan the layer belongs to (its scenario's poid), empty when no plan is loaded */
  plan_id?: string;
  /** Plan layer only: the identity STP gave the publish that set this layer */
  publish_id?: string;
  /** Plan layer only: ids of earlier publishes the store has taken since, though another publish is the layer now */
  also_stored_publishes?: string[];
}

/** A word list that differs from the shipped baseline */
export interface WordListDelta {
  /** Upper case, as MISCELLANEOUSDESIGNATORS */
  name: string;
  /** True when the baseline has no list of this name */
  is_new: boolean;
  /** The list's full effective content, in order: each a name, or `TERM<TAB>SPOKEN | ALT` */
  entries: string[];
  /** Entries the baseline list does not have */
  added: string[];
  /** Baseline entries the effective list no longer has */
  removed: string[];
}

/** A naming row that differs from the shipped baseline */
export interface NamingRowDelta {
  /** The row key: a 2525D code prefix */
  sic: string;
  /** The full effective row: `SIC<TAB>Description<TAB>Vocabulary[<TAB>Comment[<TAB>Role]]` */
  row: string;
  /** Absent when the row is new */
  baseline_row?: string;
}

/** Binds a word list to the designator feature a name from it fills */
export interface NamingRegistration {
  /** The list's name, upper case */
  list: string;
  /** designator1 unless given */
  feature?: string;
}

/** One finding of the naming convention's conflict check, or one item STP could not take */
export interface NamingIssue {
  /** The class, stable to switch on. More may be added: show an unknown one by its message */
  code: string;
  /** `note`; `warning`: applied, but the author should know; `blocked`: not applied, though the rest of the layer is */
  severity: 'note' | 'warning' | 'blocked';
  /** Plain-language text for the author */
  message: string;
  /** The layer the item came from; absent for the effective convention as a whole */
  layer?: string;
  /** The list names, SICs or entries the issue is about */
  items: string[];
}

/**
 * The effective naming convention: its full difference from the shipped baseline, never only what changed last, so a
 * client rebuilds from any one notice. The same stamp is the same convention: do no work while it is unchanged.
 */
export interface NamingNotice {
  schema: number;
  /** `global`, or the session id that routes to the plan whose convention this is */
  scope: string;
  /** Identity of the effective convention, the shipped baseline included */
  stamp: string;
  /** Identity of the shipped baseline alone */
  baseline_stamp: string;
  /** The layers folded over the baseline, lowest first */
  layers: NamingLayerStamp[];
  word_lists: WordListDelta[];
  naming_rows: NamingRowDelta[];
  registrations: NamingRegistration[];
  issues: NamingIssue[];
}

/** A layer's change to one word list */
export interface WordListChange {
  /** Upper case */
  name: string;
  /** `replace` (default): the list becomes `entries`; `extend`: add `entries` to, and drop `remove` from, the layer below */
  mode?: 'replace' | 'extend';
  /** Each a name, or `TERM<TAB>SPOKEN | ALT` */
  entries?: string[];
  /** `extend` only: matched on the whole line, ignoring case */
  remove?: string[];
}

/** A layer's change to one naming row */
export interface NamingRowChange {
  /** The row key: a 2525D code prefix */
  sic: string;
  /** `replace` (default): `row` is the full row; `extend`: `add_lists` and `remove_lists` over the layer below */
  mode?: 'replace' | 'extend';
  /** `replace` only: the full row. Its first column must be `sic` */
  row?: string;
  /** `extend` only */
  add_lists?: string[];
  /** `extend` only */
  remove_lists?: string[];
}

/** One customization layer over the shipped baseline. It holds only what differs */
export interface NamingCustomization {
  /** 1 */
  schema?: number;
  word_lists?: WordListChange[];
  naming_rows?: NamingRowChange[];
  /** For lists the baseline does not register. A new list without one is registered as designator1 */
  registrations?: NamingRegistration[];
}

/** What a publish does, or with checkOnly would do, to a layer */
export interface NamingLayerEffect {
  /** `global` or `plan` */
  layer: string;
  /** The layer's stamp before the publish */
  current_stamp: string;
  /** The layer's stamp after the publish */
  new_stamp: string;
  /** The stamp, after the publish, of the convention this client is under */
  effective_stamp: string;
  lists_added?: string[];
  lists_changed?: string[];
  /** Word lists that go back to the shipped baseline, or away when it does not have them */
  lists_removed?: string[];
  /** Naming rows (SIC) that change, appear or go back to the baseline */
  rows_changed?: string[];
  /** As `LIST: entry` */
  words_added?: string[];
  /** As `LIST: entry` */
  words_removed?: string[];
  /** Global only: how many distinct loaded plans the change reaches. Absent when `plans_unknown` is true */
  sessions_reached?: number;
  /** Global only: true when STP cannot tell which plans are open, so it gives no count */
  plans_unknown?: boolean;
}

/** The answer to a publish: what was stored, or why nothing was */
export interface NamingPublishResult {
  /**
   * `applied`: stored; `check_only`: nothing stored, `effects` say what would change; `stale_base`: someone published
   * since `baseStamp`, nothing stored, `notice` is the current one; `refused`: nothing stored, see `message`
   */
  status: 'applied' | 'check_only' | 'stale_base' | 'refused';
  target: string;
  /** Plain-language reason for a refusal; absent otherwise */
  message?: string;
  /** The convention this client is under: after the publish, as it would be, or as it is now. Absent when STP has none */
  notice?: NamingNotice;
  /** One per target layer; empty for a refusal */
  effects: NamingLayerEffect[];
}
