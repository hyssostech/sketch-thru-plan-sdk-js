/**
 * Every sentence the filter model gives a person (STP-1821 D). The words are STP's own, checked against the C# by the
 * conformance fixture, except the ones marked "JS only". They are placeholders until the operator words them (O8).
 */
const q = (value: string | null): string => `'${value ?? ''}'`;

export const FILTER_TEXTS = {
  // The expression
  empty: 'a filter is empty',
  notJson: (why: string) => `a filter is not valid JSON: ${why}`,
  notObject: 'a filter node is not a JSON object',
  noOp: 'a filter node has no op',
  unknownOp: (op: string) => `unknown op ${q(op)}`,
  notNoArgument: "'not' has no argument",
  badValue:
    'a filter value is text, a number, {"slot":...} or {"designator":...}',
  unknownAttribute: (name: string | null) => `unknown attribute ${q(name)}`,
  noValues: (op: string, name: string | null) =>
    `${q(op)} on ${name} has no values`,
  notAValue: (value: string, name: string) =>
    `${q(value)} is not a ${name} value`,
  unknownSlot: (slot: string | null) => `unknown slot ${q(slot)}`,
  slotNotFor: (slot: string | null, name: string) =>
    `slot ${q(slot)} does not fill ${name}`,
  slotNoUnit: (slot: string | null) => `slot ${q(slot)} does not name a unit`,
  designatorNotHere: "a designator names a unit; only 'subtree' takes one",
  rangeNotOrdered: (name: string) =>
    `'range' needs an ordered attribute; ${name} is not`,
  rangeNoEnds: (name: string) => `'range' on ${name} has neither min nor max`,
  rangeBackwards: (name: string) => `'range' on ${name}: min is above max`,
  subtreeBoth: "'subtree' has both a poid and a unit",
  subtreeNoPoid: "'subtree' has no poid",
  subtreeBlank: "'subtree' has a blank designator",
  noArguments: (op: string) => `${q(op)} has no arguments`,
  notText: 'text is expected, not an object or a list', // JS only

  // A part of a view
  partNotJson: (why: string) => `a filter part is not JSON: ${why}`,
  partNotObject: 'a filter part is not an object',
  partNotValid: (why: string) => `a filter part is not valid: ${why}`,
  partKind: (kind: string | null) => `${q(kind)} is not a kind of filter part`,
  partNeeds: (what: string) => `a filter part needs a ${what}`,
  columnNoValues: 'a column part has no values',
  columnNoColumn: 'a column part needs a column',
  notAPane: (pane: string | null) => `${q(pane)} is not a pane`,
  slotsNotARange: (from: number, to: number) =>
    `slots ${from}-${to} are not a range`,
  notWhole: (field: string) => `${field} is not a whole number`, // JS only
  notTrueOrFalse: 'true or false is expected', // JS only
  unitsNone: 'a unit part needs at least one unit',
  unitsBlank: 'a unit part holds a blank designator',
  unitNotObject: 'an item of a unit part is not an object',
  tasksNoItems: 'a tasks part has no items',
  taskNotObject: 'an item of a tasks part is not an object',
  hiddenNoIds: 'a hidden part has no ids',
  idsNone: 'a part of ids needs at least one',
  idsBlank: 'a part of ids holds a blank id',
  phasesNoItems: 'a phases part has no phases',
  phasesNone: 'a phases part needs at least one phase',
  phasesNoName: 'a phases part holds a phase with no name',
  phaseNotObject: 'a phase of a phases part is not an object',
  conditionNoFilter: 'a condition part has no filter',
  noMode: (kind: string) => `a ${kind} part has no mode of its own`,
  noFamilies: (kind: string) => `a ${kind} part has no chip families`,
  familiesNotAList: (value: string) =>
    `${q(value)} is not a list of dimmed chip families`,
  notAMode: (mode: string) => `${q(mode)} is not a mode of a filter part`,

  // A view and a file of views
  noFilterNoParts: 'a view needs a filter or parts', // JS only
  noId: 'it has no id',
  noName: 'it has no name',
  namesPlanIds: (ids: string[]) =>
    `it names ${ids.join(', ')} by an id that means something in one plan only; use a slot or a designator`,
  cannotBeSaved: (name: string | null, why: string) =>
    `${q(name)} cannot be saved: ${why}`,
  notAFile: 'not a filter file',
  notAFileBecause: (why: string) => `not a filter file: ${why}`,
  newerFile: (v: string) =>
    `the file was written by a newer STP (filter format ${v}); update STP to read it`,
  newerEntry: (v: number) =>
    `it was written by a newer STP (filter format ${v}); update STP to read it`,
  notAFilter: 'it is not a filter',
  versionNotANumber: 'its format version is not a number',
  noFilter: 'it has no filter',
  idTwice: 'the file holds its id twice'
};
