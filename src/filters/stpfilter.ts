import {
  StpFilterAttribute,
  accepts,
  findAttribute,
  findSlot,
  keyOf
} from './stpfilterattributes';
import { FILTER_TEXTS as T } from './stpfiltertexts';
import {
  JsonObject,
  StpFilterException,
  isBlank,
  isObject,
  toText,
  trim
} from './values';

/** One value in a filter: a literal, or a slot or a designator, which keep a saved filter free of one plan's ids. */
interface Ref {
  kind: 'value' | 'slot' | 'designator';
  text: string | null;
}

/** A filter's nodes, as read. */
type Node =
  | { op: 'eq' | 'in'; attr: string | null; refs: Ref[] }
  | { op: 'range'; attr: string | null; min: Ref | null; max: Ref | null }
  | { op: 'subtree'; unit: Ref; includeRoot: boolean; both: boolean }
  | { op: 'and' | 'or'; args: Node[] }
  | { op: 'not'; arg: Node };

const literal = (text: string | null): Ref => ({ kind: 'value', text });

const refFrom = (token: unknown): Ref | null => {
  if (token === null || token === undefined) return null;
  if (typeof token !== 'object') return literal(toText(token));
  if (isObject(token)) {
    for (const kind of ['slot', 'designator'] as const) {
      const text = token[kind];
      if (text !== undefined && (typeof text !== 'object' || text === null))
        return { kind, text: toText(text) };
    }
  }
  throw new StpFilterException(T.badValue);
};

const toBool = (value: unknown): boolean | null => {
  if (value === null || value === undefined) return null;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  const word = typeof value === 'string' ? trim(value).toLowerCase() : '';
  if (word !== 'true' && word !== 'false')
    throw new StpFilterException(T.notTrueOrFalse);
  return word === 'true';
};

const isSet = (value: unknown): boolean =>
  value !== null && value !== undefined;

const nodeFrom = (token: unknown): Node => {
  if (!isObject(token)) throw new StpFilterException(T.notObject);
  const op = toText(token.op);
  switch (op) {
    case 'eq':
      return {
        op,
        attr: toText(token.attr),
        refs: [refFrom(token.value) ?? literal(null)]
      };
    case 'in': {
      const values = Array.isArray(token.values) ? token.values : [];
      return {
        op,
        attr: toText(token.attr),
        refs: values.map((v) => refFrom(v) ?? literal(null))
      };
    }
    case 'range':
      return {
        op,
        attr: toText(token.attr),
        min: refFrom(token.min),
        max: refFrom(token.max)
      };
    case 'subtree': {
      const unit = isSet(token.unit)
        ? refFrom(token.unit)!
        : literal(toText(token.poid));
      return {
        op,
        unit,
        includeRoot: toBool(token.includeRoot) ?? true,
        both: isSet(token.unit) && isSet(token.poid)
      };
    }
    case 'and':
    case 'or':
      return {
        op,
        args: Array.isArray(token.args) ? token.args.map(nodeFrom) : []
      };
    case 'not':
      if (!isSet(token.arg)) throw new StpFilterException(T.notNoArgument);
      return { op, arg: nodeFrom(token.arg) };
    default:
      throw new StpFilterException(op === null ? T.noOp : T.unknownOp(op));
  }
};

const checkValue = (
  ref: Ref,
  attribute: StpFilterAttribute,
  errors: string[],
  rangeEnd = false
): void => {
  if (ref.kind === 'designator') {
    errors.push(T.designatorNotHere);
  } else if (ref.kind === 'slot') {
    const slot = findSlot(ref.text);
    if (!slot) errors.push(T.unknownSlot(ref.text));
    else if (slot.attribute !== attribute.name)
      errors.push(T.slotNotFor(ref.text, attribute.name));
  } else if (
    ref.text !== null &&
    !accepts(attribute, ref.text, rangeEnd) &&
    (rangeEnd || !isBlank(ref.text))
  ) {
    // A blank in an eq / in list is "no values" when there is no other; a blank range end is wrong by itself.
    errors.push(T.notAValue(ref.text, attribute.name));
  }
};

const checkUnit = (ref: Ref, errors: string[]): void => {
  if (ref.kind === 'slot') {
    const slot = findSlot(ref.text);
    if (!slot) errors.push(T.unknownSlot(ref.text));
    else if (slot.attribute !== null) errors.push(T.slotNoUnit(ref.text));
  } else if (isBlank(ref.text)) {
    errors.push(ref.kind === 'value' ? T.subtreeNoPoid : T.subtreeBlank);
  }
};

const checkRange = (
  node: Node & { op: 'range' },
  attribute: StpFilterAttribute,
  errors: string[]
): void => {
  if (!attribute.ordered) {
    errors.push(T.rangeNotOrdered(attribute.name));
    return;
  }
  if (!node.min && !node.max) {
    errors.push(T.rangeNoEnds(attribute.name));
    return;
  }
  const ends = [node.min, node.max].map((end) => {
    if (end) checkValue(end, attribute, errors, true);
    return end?.kind === 'value' ? keyOf(attribute, end.text) : null;
  });
  if (ends[0] !== null && ends[1] !== null && ends[0] > ends[1])
    errors.push(T.rangeBackwards(attribute.name));
};

const check = (node: Node, errors: string[]): void => {
  switch (node.op) {
    case 'and':
    case 'or':
      if (node.args.length === 0) errors.push(T.noArguments(node.op));
      node.args.forEach((arg) => check(arg, errors));
      break;
    case 'not':
      check(node.arg, errors);
      break;
    case 'subtree':
      if (node.both) errors.push(T.subtreeBoth);
      else checkUnit(node.unit, errors);
      break;
    default: {
      const attribute = findAttribute(node.attr);
      if (!attribute) {
        errors.push(T.unknownAttribute(node.attr));
      } else if (node.op === 'range') {
        checkRange(node, attribute, errors);
      } else {
        if (node.refs.every((r) => r.kind === 'value' && isBlank(r.text)))
          errors.push(T.noValues(node.op, node.attr));
        node.refs.forEach((r) => checkValue(r, attribute, errors));
      }
    }
  }
};

const planIdsIn = (node: Node): string[] => {
  switch (node.op) {
    case 'and':
    case 'or':
      return node.args.flatMap(planIdsIn);
    case 'not':
      return planIdsIn(node.arg);
    case 'range':
      return [];
    case 'subtree':
      return node.unit.kind === 'value' && !isBlank(node.unit.text)
        ? [`unit ${trim(node.unit.text)}`]
        : [];
    default: {
      const label = findAttribute(node.attr)?.planIdLabel;
      if (label === undefined) return [];
      return node.refs.flatMap((r) =>
        r.kind === 'value' && !isBlank(r.text)
          ? [`${label} ${trim(r.text)}`]
          : []
      );
    }
  }
};

const refToken = (ref: Ref, attribute?: StpFilterAttribute): unknown => {
  if (ref.kind !== 'value') return { [ref.kind]: ref.text };
  return (
    (attribute?.kind === 'number' ? keyOf(attribute, ref.text) : null) ??
    ref.text
  );
};

const toToken = (node: Node): JsonObject => {
  switch (node.op) {
    case 'and':
    case 'or':
      return { op: node.op, args: node.args.map(toToken) };
    case 'not':
      return { op: node.op, arg: toToken(node.arg) };
    case 'subtree':
      return node.unit.kind === 'value'
        ? { op: node.op, poid: node.unit.text, includeRoot: node.includeRoot }
        : {
            op: node.op,
            unit: refToken(node.unit),
            includeRoot: node.includeRoot
          };
    case 'range': {
      const attribute = findAttribute(node.attr);
      return {
        op: node.op,
        attr: node.attr,
        ...(node.min && { min: refToken(node.min, attribute) }),
        ...(node.max && { max: refToken(node.max, attribute) })
      };
    }
    default: {
      const values = node.refs.map((r) =>
        refToken(r, findAttribute(node.attr))
      );
      return node.op === 'eq'
        ? { op: node.op, attr: node.attr, value: values[0] }
        : { op: node.op, attr: node.attr, values };
    }
  }
};

/**
 * A filter over STP's scenario objects, held as plain JSON data (STP-1363). One object per node; "op" names the node:
 *  - `{"op":"eq","attr":A,"value":V}`: the object's A is V
 *  - `{"op":"in","attr":A,"values":[V,...]}`: A is one of the values
 *  - `{"op":"range","attr":A,"min":V,"max":V}`: an ordered A within min..max, inclusive; one end may be left out
 *  - `{"op":"subtree","poid":P,"includeRoot":true}`: a unit and its subordinates at every level; in place of "poid",
 *    `"unit":{"slot":"selected_unit"}` or `"unit":{"designator":"2-66 AR"}`
 *  - `{"op":"and"|"or","args":[...]}`, `{"op":"not","arg":...}`
 *
 * A value may be a slot, `{"slot":S}` (see STP_FILTER_SLOTS), filled when STP applies the filter. The attributes are
 * STP_FILTER_ATTRIBUTES.
 *
 * This SDK reads, checks and writes a filter; it does not yet apply one to objects.
 */
export class StpFilter {
  private constructor(private readonly root: Node) {}

  /**
   * Reads a filter from its JSON text.
   * @throws StpFilterException when it is not a filter. One that is may still be invalid: see validate()
   */
  static parse(json: string): StpFilter {
    if (isBlank(json)) throw new StpFilterException(T.empty);
    let token: unknown;
    try {
      token = JSON.parse(json);
    } catch (e) {
      throw new StpFilterException(T.notJson((e as Error).message));
    }
    return StpFilter.from(token);
  }

  /**
   * Reads a filter from the object its JSON stands for.
   * @throws StpFilterException when it is not a filter
   */
  static from(node: unknown): StpFilter {
    return new StpFilter(nodeFrom(node));
  }

  /** The filter as an object, keys in schema order. */
  toObject(): JsonObject {
    return toToken(this.root);
  }

  /** The filter as compact JSON, keys in schema order. */
  toJson(): string {
    return JSON.stringify(this.toObject());
  }

  /** What is wrong with the filter, one line per problem; empty when it is valid. */
  validate(): string[] {
    const errors: string[] = [];
    check(this.root, errors);
    return errors;
  }

  /** The ids of one plan's objects the filter holds ("unit id123", "COA idC"): such a filter cannot be saved. */
  planIds(): string[] {
    return planIdsIn(this.root);
  }
}

export { toBool };
