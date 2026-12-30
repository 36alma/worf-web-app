import {describe, expect, it} from 'vitest';
import {
  bodyToText,
  findArray,
  hasPostPermission,
  httpStatus,
  normalizeComment,
  normalizePost,
  normalizePostList,
  normalizeReactionCounts,
  normalizeReactionState,
  normalizeTagList,
  numberField
} from '../model';

describe('hasPostPermission', () => {
  it('looks at the permission of the scope', () => {
    expect(hasPostPermission({'group.post.pin': true}, 'pin', true)).toBe(true);
    expect(hasPostPermission({'group.post.pin': true}, 'pin', false)).toBe(false);
    expect(hasPostPermission({'post.pin.global': true}, 'pin', false)).toBe(true);
  });
  it('never grants what has no global permission, or while nothing is loaded', () => {
    expect(hasPostPermission({'': true}, 'reviewManage', false)).toBe(false);
    expect(hasPostPermission(null, 'create', true)).toBe(false);
  });
});

describe('lists', () => {
  it('are found in every wrapping', () => {
    expect(findArray({data: [1]}, [])).toEqual([1]);
    expect(findArray({data: {rows: [2]}}, ['items', 'rows'])).toEqual([2]);
    expect(findArray({rows: 'no list'}, ['rows'])).toEqual([]);
    expect(findArray(null, ['rows'])).toEqual([]);
  });
  it('leave out the rows without an id', () => {
    expect(normalizePostList({posts: [{post_id: 'p'}, {title: 'no id'}, null]}).map(({id}) => id)).toEqual(['p']);
    expect(normalizeTagList({tags: [{id: 't'}, {name: 'no id'}, 'text']})).toEqual([{id: 't', name: 't'}]);
  });
});

describe('normalizePost', () => {
  it('reads a flat row of the panel, by its older names', () => {
    expect(
      normalizePost({id: 1, title: 'T', body: 'B', author_name: 'Anna', author_id: 'u', category_id: 'c', category_name: 'C', links: [{type: 'file', id: 'f'}, 'x']})
    ).toMatchObject({id: '1', uuid: '1', title: 'T', body: 'B', author: 'Anna', authorId: 'u', categoryId: 'c', categoryName: 'C', links: [{label: 'f'}]});
  });
  it('reads author and category beside the post', () => {
    expect(
      normalizePost({post: {post_id: 'p'}, author: {username: 'anna', user_id: 'u'}, category: {post_category_id: 'c', name: 'C'}})
    ).toMatchObject({author: 'anna', authorId: 'u', categoryId: 'c', categoryName: 'C'});
    expect(normalizePost({post_id: 'p', author: 'Anna'})?.author).toBe('Anna');
  });
  it('knows its author by the review field, even an empty one', () => {
    expect(normalizePost({post_id: 'p', review: null})).toMatchObject({review: null, isAuthorView: true});
  });
  it('is null for anything else', () => {
    expect([null, 'x', [], {data: null}, {title: 'no id'}].map(normalizePost)).toEqual([null, null, null, null, null]);
  });
});

describe('reactions and comments', () => {
  it('skip what is not known and count a bad number as none', () => {
    expect(normalizeReactionCounts([{emoji: 'like'}, {emoji: 'bogus', count: 1}, null])).toEqual({like: 0});
    expect(normalizeReactionCounts({like: 'x'})).toEqual({like: 0});
    expect(normalizeReactionCounts(null)).toEqual({});
    expect(normalizeReactionState({available: ['like', 'bogus'], my_reactions: 'x'})).toEqual({counts: {}, mine: [], available: ['like']});
    expect(normalizeReactionState(null).mine).toEqual([]);
  });
  it('need an id', () => {
    expect([normalizeComment(null), normalizeComment({content: 'x'})]).toEqual([null, null]);
    expect(normalizeComment({id: 'c', author: {user_id: 'u', full_name: 'Anna'}})?.author).toEqual({id: 'u', name: 'Anna'});
  });
});

describe('helpers', () => {
  it('httpStatus reads the status of a failed request', () => {
    expect(httpStatus({response: {status: 404}})).toBe(404);
    expect(httpStatus(undefined)).toBeUndefined();
  });
  it('numberField takes the first number', () => {
    expect(numberField({data: {total: null, count: '3'}}, ['total', 'count'])).toBe(3);
    expect(numberField({count: 'x'}, ['count'], 7)).toBe(7);
    expect(numberField(null, ['count'])).toBe(0);
  });
  it('bodyToText keeps the lines and decodes once', () => {
    expect(bodyToText('<h2>A</h2><p>b<br>c &amp;lt; d</p><p></p><p></p><p>&nbsp;&quot;e&#39;&lt;&gt;</p>')).toBe('A\nb\nc &lt; d\n\n "e\'<>');
  });
});
