import {AxiosError, type InternalAxiosRequestConfig} from 'axios';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {CalendarApi} from '@/src/api/calendarApi';
import {ApiClient, type ApiClientOptions} from '@/src/api/client';
import {
  AuthenticationError,
  CalendarApiError,
  getErrorMessage,
  mapHttpError,
  NotFoundError,
  notifyError,
  notifySuccess,
  PermissionDeniedError,
  RateLimitError,
  ValidationError
} from '@/src/utils/errorHandler';

const toast = vi.hoisted(() => ({error: vi.fn(), success: vi.fn()}));
vi.mock('react-hot-toast', () => ({default: toast}));

/** A client that answers from `statuses` in turn, the last one for good. */
const createClient = (options: ApiClientOptions = {}, statuses = [200], data: unknown = {ok: true}) => {
  const sent: InternalAxiosRequestConfig[] = [];
  const client = new ApiClient(options);
  client.axios.defaults.adapter = async (config) => {
    const status = statuses[Math.min(sent.length, statuses.length - 1)];
    sent.push(config);
    const response = {status, data, statusText: '', headers: {}, config};
    if (status >= 400) throw new AxiosError(`status ${status}`, 'ERR', config, null, response);
    return response;
  };
  return {client, sent};
};
const body = (config: InternalAxiosRequestConfig) => JSON.parse(config.data as string) as unknown;

describe('ApiClient', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('sends the calls of the API through the proxy, with the token in the body', async () => {
    const {client, sent} = createClient({getToken: () => 'tok', getClientIp: () => '10.0.0.1'});
    await expect(client.postWithRetry('/v1/x', {a: 1})).resolves.toEqual({ok: true});
    expect(sent[0].url).toBe('/api/proxy/v1/x');
    expect(sent[0].headers['x-forwarded-for']).toBe('10.0.0.1');
    expect(body(sent[0])).toEqual({a: 1, Bearer: 'tok'});
  });

  it('keeps a token that is there already, and other addresses', async () => {
    const {client, sent} = createClient({getToken: () => 'tok'});
    await client.postWithRetry('/other', {Bearer: 'mine'});
    await client.postWithRetry('/other', undefined);
    expect(sent[0].url).toBe('/other');
    expect(sent.map(body)).toEqual([{Bearer: 'mine'}, {Bearer: 'tok'}]);
  });

  it('is loading until the last of its requests is done', async () => {
    const loading: boolean[] = [];
    const log = vi.fn();
    const {client} = createClient({onLoadingChange: (value) => loading.push(value), onRequestLog: log, onResponseLog: log});
    await Promise.all([client.postWithRetry('/a', {}), client.postWithRetry('/b', {})]);
    expect(loading).toEqual([true, true, true, false]);
    expect(log).toHaveBeenCalledTimes(4);
  });

  it('waits longer and longer while there are too many requests', async () => {
    const {client, sent} = createClient({}, [429, 429, 200]);
    const answer = client.postWithRetry('/a', {});
    await vi.advanceTimersByTimeAsync(999);
    expect(sent).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(sent).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(2000);
    await expect(answer).resolves.toEqual({ok: true});
  });

  it('gives up after the last try', async () => {
    const {client, sent} = createClient({}, [429]);
    const failure = client.postWithRetry('/a', {}, 1).catch((error: unknown) => error);
    await vi.runAllTimersAsync();
    expect(await failure).toBeInstanceOf(RateLimitError);
    expect(sent).toHaveLength(2);
  });

  it.each([
    [{message: 'why'}, 'why'],
    [{error: 'code'}, 'code'],
    [{}, 'status 500']
  ])('fails at once on another error, with the words of %j', async (data, message) => {
    const {client, sent} = createClient({}, [500], data);
    await expect(client.postWithRetry('/a', {})).rejects.toMatchObject({message, status: 500, details: data});
    expect(sent).toHaveLength(1);
  });
});

describe('CalendarApi', () => {
  const paths: Record<string, string> = {
    createGroupCalendar: '/v1/group/calendar/create',
    getGroupCalendar: '/v1/group/calendar/get',
    modifyGroupCalendar: '/v1/group/calendar/modify',
    deleteGroupCalendar: '/v1/group/calendar/delete',
    createGroupCalendarEvent: '/v1/group/calendar/event/create',
    getGroupCalendarEvent: '/v1/group/calendar/event/get',
    modifyGroupCalendarEvent: '/v1/group/calendar/event/modify',
    deleteGroupCalendarEvent: '/v1/group/calendar/event/delete',
    createGlobalCalendarEvent: '/v1/global/calendar/event/create',
    modifyGlobalCalendarEvent: '/v1/global/calendar/event/modify',
    deleteGlobalCalendarEvent: '/v1/global/calendar/event/delete'
  };
  it.each(Object.entries(paths))('%s posts to %s', async (name, path) => {
    const postWithRetry = vi.fn();
    const api = new CalendarApi({postWithRetry} as never) as unknown as Record<string, (payload: object) => unknown>;
    await api[name]({group_id: 'g'});
    expect(postWithRetry.mock.calls).toEqual([[path, {group_id: 'g'}]]);
  });
});

describe('errors', () => {
  it.each([
    [401, AuthenticationError],
    [403, PermissionDeniedError],
    [404, NotFoundError],
    [422, ValidationError],
    [429, RateLimitError],
    [500, CalendarApiError]
  ])('%i has its own class', (status, type) => {
    const error = mapHttpError(status, 'why', {a: 1});
    expect(error.constructor).toBe(type);
    expect(error).toMatchObject({status, message: 'why', details: {a: 1}});
  });
  it('are shown in a toast', () => {
    notifyError(new Error('why'));
    notifySuccess('done');
    expect(toast.error).toHaveBeenCalledWith('why');
    expect(toast.success).toHaveBeenCalledWith('done');
    expect(getErrorMessage('text')).toBe('Unexpected calendar error.');
  });
});
