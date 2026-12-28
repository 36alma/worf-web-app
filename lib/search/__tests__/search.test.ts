import {describe, expect, it} from 'vitest';
import {splitByRanges} from '../highlight';
import {buildQueryRequest, buildSimilarRequest, countFilters, NO_FILTERS} from '../request';
import {resultHref} from '../resultHref';
import {readTypeSign} from '../typeSigns';

describe('readTypeSign', () => {
  it('reads the type from the sign at the start and takes the sign off', () => {
    expect(readTypeSign('#szerver')).toEqual({type: 'task', rest: 'szerver'});
    expect(readTypeSign('  @ admin')).toEqual({type: 'group', rest: 'admin'});
    expect(readTypeSign('/')).toEqual({type: 'file', rest: ''});
  });

  it('leaves a sign inside the text alone', () => {
    expect(readTypeSign('C# jegyzet')).toBeNull();
    expect(readTypeSign('')).toBeNull();
  });
});

describe('splitByRanges', () => {
  it('cuts the text at the highlights', () => {
    expect(splitByRanges('Admin jogok', [[0, 5]])).toEqual([
      {text: 'Admin', isMatch: true},
      {text: ' jogok', isMatch: false}
    ]);
  });

  it('gives back the whole text whatever the ranges are', () => {
    const text = '<b>Őrség</b>';
    for (const ranges of [[], [[3, 8], [4, 6]], [[8, 99], [0, 3]], [[50, 60]]] as [number, number][][]) {
      expect(splitByRanges(text, ranges).map((part) => part.text).join('')).toBe(text);
    }
  });
});

describe('buildQueryRequest', () => {
  it('asks for nothing without a text', () => {
    expect(buildQueryRequest('  ', 'task', {...NO_FILTERS, mine: true})).toBeNull();
  });

  it('leaves out what is not set', () => {
    expect(buildQueryRequest(' admin ', null, NO_FILTERS)).toEqual({kind: 'query', payload: {query: 'admin'}});
  });

  it('covers both days of the range as they are where the user is', () => {
    const request = buildQueryRequest('admin', 'file', {groupId: 'g1', from: '2026-12-01', to: '2026-12-02', mine: true, archived: true});
    expect(request?.payload).toEqual({
      query: 'admin',
      types: ['file'],
      group_ids: ['g1'],
      date_from: new Date(2026, 11, 1).toISOString(),
      date_to: new Date(2026, 11, 2, 23, 59, 59, 999).toISOString(),
      mine: true,
      include_archived: true
    });
  });

  it('counts a range of days as one filter', () => {
    expect(countFilters({groupId: 'g1', from: '2026-12-01', to: '2026-12-02', mine: false, archived: false})).toBe(2);
  });
});

describe('buildSimilarRequest', () => {
  const source = {type: 'file', id: 'f1', title: 'Szerződés.pdf'} as const;

  it('names every type, because the server would only look among files', () => {
    expect(buildSimilarRequest(source, null).payload).toEqual({type: 'file', id: 'f1', types: ['task', 'post', 'minutes', 'file', 'group']});
    expect(buildSimilarRequest(source, 'task').payload.types).toEqual(['task']);
  });
});

describe('resultHref', () => {
  const group = {id: 'g=/1', name: 'Admin'};

  it('points to the page of the item, with the opaque ids encoded', () => {
    expect(resultHref({type: 'post', id: 'p+1=', group}, 'hu')).toBe('/hu/groups/g%3D%2F1/posts/p%2B1%3D');
    expect(resultHref({type: 'minutes', id: 'm1', group}, 'en')).toBe('/en/groups/g%3D%2F1/minutes/m1');
    expect(resultHref({type: 'group', id: 'g1', group: null}, 'hu')).toBe('/hu/groups/g1');
  });

  it('opens a post without a group among the global ones', () => {
    expect(resultHref({type: 'post', id: 'p1', group: null}, 'hu')).toBe('/hu/posts/p1');
  });

  it('has no page for what opens in a window', () => {
    expect(resultHref({type: 'task', id: 't1', group}, 'hu')).toBeNull();
    expect(resultHref({type: 'file', id: 'f1', group: null}, 'hu')).toBeNull();
  });
});
