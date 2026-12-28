/** The live scan table store (W6a): DynamoDB requests as sent, emulated on a map so the conditions are exercised. */
import { describe, it, expect } from 'vitest';
import { GetItemCommand, PutItemCommand, UpdateItemCommand, DeleteItemCommand } from '@aws-sdk/client-dynamodb';
import { dynamoScanStore, toAttr, fromAttr } from './store';

/** Enough of DynamoDB for the store's own requests: attribute_exists/not_exists, "#w = :w", "#c < :max", SET and ADD. */
function fakeDynamo() {
  const table = new Map<string, Record<string, any>>();
  const sent: any[] = [];
  const failed = () => Object.assign(new Error('The conditional request failed'), { name: 'ConditionalCheckFailedException' });
  return {
    table, sent,
    async send(cmd: any) {
      sent.push(cmd);
      const i = cmd.input;
      expect(i.TableName).toBe('scans');
      const pk = (i.Key ?? i.Item).pk.S as string;
      const item = table.get(pk);
      if (cmd instanceof GetItemCommand) return item ? { Item: item } : {};
      if (cmd instanceof DeleteItemCommand) { table.delete(pk); return {}; }
      if (cmd instanceof PutItemCommand) {
        if (i.ConditionExpression === 'attribute_not_exists(pk)' && item) throw failed();
        table.set(pk, i.Item); return {};
      }
      if (cmd instanceof UpdateItemCommand) {
        expect(i.ReturnValues).toBe('NONE');
        const n = i.ExpressionAttributeNames, v = i.ExpressionAttributeValues ?? {};
        if (!item) throw failed();
        if (/#w = :w/.test(i.ConditionExpression) && JSON.stringify(item[n['#w']]) !== JSON.stringify(v[':w'])) throw failed();
        if (/#c < :max/.test(i.ConditionExpression) && item[n['#c']] && Number(item[n['#c']].N) >= Number(v[':max'].N)) throw failed();
        const next = { ...item };
        if (i.UpdateExpression.startsWith('ADD')) next[n['#c']] = { N: String(Number(item[n['#c']]?.N ?? 0) + 1) };
        else for (const clause of i.UpdateExpression.slice(4).split(', ')) { const [a, b] = clause.split(' = '); next[n[a]] = v[b]; }
        table.set(pk, next); return {};
      }
      throw new Error('unexpected command');
    }
  };
}

describe('dynamoScanStore', () => {
  it('round-trips the item types the service writes', () => {
    const v = { s: 'x', n: 3, b: false, l: [1, 'a'], m: { k: { deep: true } }, z: null };
    expect(fromAttr(toAttr(v))).toEqual(v);
  });
  it('creates once, reads consistently, updates only an existing item and only when its field holds the value', async () => {
    const ddb = fakeDynamo();
    const s = dynamoScanStore('scans', ddb);
    expect(await s.create({ pk: 'scan#1', status: 'queued', n: 0 })).toBe(true);
    expect(await s.create({ pk: 'scan#1', status: 'other' })).toBe(false);
    expect(await s.get('scan#1')).toEqual({ pk: 'scan#1', status: 'queued', n: 0 });
    expect(ddb.sent.find(c => c instanceof GetItemCommand)?.input.ConsistentRead).toBe(true);
    expect(await s.update('scan#1', { status: 'failed', reason: 'r' }, { field: 'status', is: 'running' })).toBe(false);
    expect(await s.update('scan#1', { status: 'failed', reason: 'r' }, { field: 'status', is: 'queued' })).toBe(true);
    expect(await s.update('scan#missing', { status: 'x' })).toBe(false);
    expect(await s.get('scan#1')).toMatchObject({ status: 'failed', reason: 'r' });
  });
  it('counts up to a limit and no further', async () => {
    const s = dynamoScanStore('scans', fakeDynamo());
    await s.create({ pk: 'auth#1' });
    expect(await s.increment('auth#1', 'scans', 2)).toBe(true);
    expect(await s.increment('auth#1', 'scans', 2)).toBe(true);
    expect(await s.increment('auth#1', 'scans', 2)).toBe(false);
    expect(await s.get('auth#1')).toEqual({ pk: 'auth#1', scans: 2 });
    expect(await s.increment('auth#none', 'scans', 2)).toBe(false);
  });
  it('deletes, and passes other errors on', async () => {
    const ddb = fakeDynamo();
    const s = dynamoScanStore('scans', ddb);
    await s.create({ pk: 'bundle#1', bundle: '{}' });
    await s.remove('bundle#1');
    expect(await s.get('bundle#1')).toBeNull();
    const broken = dynamoScanStore('scans', { send: async () => { throw Object.assign(new Error('x'), { name: 'ProvisionedThroughputExceededException' }); } });
    await expect(broken.update('scan#1', { a: 1 })).rejects.toThrow('x');
  });
});
