import assert from 'node:assert/strict';
import {pgQuery} from '../backend/adapters.mjs';
assert.equal(pgQuery("SELECT '?' as question WHERE id=? AND name='It''s ?'"),"SELECT '?' as question WHERE id=$1 AND name='It''s ?'");
assert.equal(pgQuery('INSERT OR IGNORE INTO table1(a,b) VALUES(?,?)'),'INSERT INTO table1(a,b) VALUES($1,$2) ON CONFLICT DO NOTHING');
assert.equal(pgQuery('CREATE TABLE test(t INTEGER)'),'CREATE TABLE test(t DOUBLE PRECISION)');
console.log('PASS SQL compatibility: bindings, literal quotes, duplicate handling, millisecond timestamps');
