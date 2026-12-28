/**
 * The live scan table (Well-Architected IQ W6a): one DynamoDB table, keyed by pk, holding four kinds of item.
 *   auth#<id>    the client's authorisation (W6-DESIGN section 5); kept 24 months, as audit records are
 *   scan#<id>    the scan's audit record (section 6); kept 24 months; the scan job adds its progress and outcome
 *   job#<id>     what the scan job needs (the client's role, the external ID, the engagement key); deleted by the job when
 *                it ends, and by time to live two hours after it was written in any case
 *   bundle#<id>  the signed bundle, written by the scan job; deleted when the page collects it, or after 24 hours
 * The services may touch only the kinds their IAM policy names (amplify/backend.ts): this API never reads a job back and
 * never writes a bundle; the scan job never reads or changes an authorisation.
 */
import { DynamoDBClient, GetItemCommand, PutItemCommand, UpdateItemCommand, DeleteItemCommand, type AttributeValue } from '@aws-sdk/client-dynamodb';

export type Item = Record<string, unknown>;

export interface ScanStore {
  get(pk: string): Promise<Item | null>;
  /** Writes a new item; false if one with that key exists. */
  create(item: Item & { pk: string }): Promise<boolean>;
  /** Sets the fields; false if `when` is given and the item's field does not hold that value (or the item is missing). */
  update(pk: string, set: Item, when?: { field: string; is: unknown }): Promise<boolean>;
  /** Adds one to a counter, unless it has reached max; false then. The item must exist. */
  increment(pk: string, field: string, max: number): Promise<boolean>;
  remove(pk: string): Promise<void>;
}

/* --------------------------------------------------------------------------- DynamoDB */

export function toAttr(v: unknown): AttributeValue {
  if (typeof v === 'boolean') return { BOOL: v };
  if (typeof v === 'number') return { N: String(v) };
  if (typeof v === 'string') return { S: v };
  if (Array.isArray(v)) return { L: v.map(toAttr) };
  if (v && typeof v === 'object') return { M: Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => [k, toAttr(x)])) };
  return { NULL: true };
}
export function fromAttr(a: AttributeValue): unknown {
  if ('S' in a && a.S !== undefined) return a.S;
  if ('N' in a && a.N !== undefined) return Number(a.N);
  if ('BOOL' in a && a.BOOL !== undefined) return a.BOOL;
  if ('L' in a && a.L !== undefined) return a.L.map(fromAttr);
  if ('M' in a && a.M !== undefined) return Object.fromEntries(Object.entries(a.M).map(([k, x]) => [k, fromAttr(x)]));
  return null;
}
const toItem = (o: Item) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined).map(([k, v]) => [k, toAttr(v)]));
const key = (pk: string) => ({ pk: { S: pk } });
const conditionFailed = (e: any) => e?.name === 'ConditionalCheckFailedException';

export function dynamoScanStore(table: string, ddb: { send(command: unknown): Promise<any> } = new DynamoDBClient({})): ScanStore {
  return {
    async get(pk) {
      const out = await ddb.send(new GetItemCommand({ TableName: table, Key: key(pk), ConsistentRead: true }));
      return out.Item ? Object.fromEntries(Object.entries(out.Item as Record<string, AttributeValue>).map(([k, v]) => [k, fromAttr(v)])) : null;
    },
    async create(item) {
      try {
        await ddb.send(new PutItemCommand({ TableName: table, Item: toItem(item), ConditionExpression: 'attribute_not_exists(pk)' }));
        return true;
      } catch (e) { if (conditionFailed(e)) return false; throw e; }
    },
    async update(pk, set, when) {
      const fields = Object.entries(set).filter(([, v]) => v !== undefined);
      const names: Record<string, string> = {}, values: Record<string, AttributeValue> = {};
      fields.forEach(([k, v], i) => { names[`#f${i}`] = k; values[`:v${i}`] = toAttr(v); });
      let condition = 'attribute_exists(pk)';
      if (when) { names['#w'] = when.field; values[':w'] = toAttr(when.is); condition += ' AND #w = :w'; }
      try {
        await ddb.send(new UpdateItemCommand({
          TableName: table, Key: key(pk), UpdateExpression: 'SET ' + fields.map((_, i) => `#f${i} = :v${i}`).join(', '),
          ConditionExpression: condition, ExpressionAttributeNames: names, ExpressionAttributeValues: values, ReturnValues: 'NONE'
        }));
        return true;
      } catch (e) { if (conditionFailed(e)) return false; throw e; }
    },
    async increment(pk, field, max) {
      try {
        await ddb.send(new UpdateItemCommand({
          TableName: table, Key: key(pk), UpdateExpression: 'ADD #c :one',
          ConditionExpression: 'attribute_exists(pk) AND (attribute_not_exists(#c) OR #c < :max)',
          ExpressionAttributeNames: { '#c': field }, ExpressionAttributeValues: { ':one': { N: '1' }, ':max': { N: String(max) } }, ReturnValues: 'NONE'
        }));
        return true;
      } catch (e) { if (conditionFailed(e)) return false; throw e; }
    },
    async remove(pk) {
      await ddb.send(new DeleteItemCommand({ TableName: table, Key: key(pk) }));
    }
  };
}

/* --------------------------------------------------------------------------- in memory (tests and the local server) */

export function memoryScanStore(items: Map<string, Item> = new Map()): ScanStore & { items: Map<string, Item> } {
  const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v));
  return {
    items,
    async get(pk) { const v = items.get(pk); return v ? copy(v) : null; },
    async create(item) { if (items.has(item.pk)) return false; items.set(item.pk, copy(item)); return true; },
    async update(pk, set, when) {
      const v = items.get(pk);
      if (!v || (when && JSON.stringify(v[when.field]) !== JSON.stringify(when.is))) return false;
      items.set(pk, { ...v, ...copy(Object.fromEntries(Object.entries(set).filter(([, x]) => x !== undefined))) });
      return true;
    },
    async increment(pk, field, max) {
      const v = items.get(pk);
      const n = Number(v?.[field] ?? 0);
      if (!v || n >= max) return false;
      items.set(pk, { ...v, [field]: n + 1 });
      return true;
    },
    async remove(pk) { items.delete(pk); }
  };
}
