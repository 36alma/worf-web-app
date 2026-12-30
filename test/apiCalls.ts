import {expect, it, type Mock} from 'vitest';

type Answer = {data: unknown};

export interface ApiMock {
  get: Mock<(path: string, config?: object) => Promise<Answer>>;
  post: Mock<(path: string, body?: unknown, config?: object) => Promise<Answer>>;
}

/** What a function of `lib/api` sends: method, path, and the rest of the arguments of the client. */
export type SentCall = ['get' | 'post', path: string, ...rest: unknown[]];

/** One test for each function: the paths and the names of the fields are the contract with the backend. */
export const itSends = (client: ApiMock, cases: [name: string, call: () => unknown, sent: SentCall][]) => {
  it.each(cases)('%s', async (_name, call, [method, ...args]) => {
    client.get.mockReset().mockResolvedValue({data: {}});
    client.post.mockReset().mockResolvedValue({data: {}});
    await call();
    expect(client[method].mock.calls).toEqual([args]);
    expect(client[method === 'get' ? 'post' : 'get']).not.toHaveBeenCalled();
  });
};

/** Every function of a module that passes its argument on as it is, by its path. */
export const itPassesOn = (client: ApiMock, api: object, paths: Record<string, string>) => {
  const body = {group_id: 'g1', any: 'field'};
  itSends(
    client,
    Object.entries(paths).map(([name, path]) => [
      name,
      () => (api as Record<string, (data: object) => unknown>)[name](body),
      ['post', path, body]
    ])
  );
};
