import {describe, expect, it} from 'vitest';
import {parseGroupUsers} from '../groupUsers';

describe('parseGroupUsers', () => {
  const user = {user_id: 'u1', full_name: 'Nagy Béla', email: 'b@x.hu', username: 'bela'};

  it.each([
    ['a response', {data: {users: [user]}}],
    ['its data', {users: [user]}],
    ['a nested list', {data: {data: [user]}}],
    ['group_users', {group_users: [user]}],
    ['items', {items: [user]}],
    ['a bare list', {data: [user]}]
  ])('reads %s', (_name, payload) => {
    expect(parseGroupUsers(payload)).toEqual([user]);
  });

  it('fills the gaps from what there is', () => {
    expect(parseGroupUsers({users: [{user_id: 7, email: 'a@x.hu'}, {user_id: 'u2', fullname: 'B'}, {user_id: 'u3', name: 'C'}]})).toEqual([
      {user_id: '7', full_name: 'a@x.hu', email: 'a@x.hu', username: 'a'},
      {user_id: 'u2', full_name: 'B', email: '', username: ''},
      {user_id: 'u3', full_name: 'C', email: '', username: ''}
    ]);
  });

  it('leaves out who has no id', () => {
    expect(parseGroupUsers({users: [null, 'x', {full_name: 'A'}, {user_id: ' '}]})).toEqual([]);
  });

  it.each([null, undefined, 'text', {}, {users: 'none'}])('answers an empty list for %j', (payload) => {
    expect(parseGroupUsers(payload)).toEqual([]);
  });
});
