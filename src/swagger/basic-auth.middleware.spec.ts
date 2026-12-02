import type { NextFunction, Request, Response } from 'express';
import { basicAuth } from './basic-auth.middleware';

const header = (user: string, password: string) =>
  'Basic ' + Buffer.from(`${user}:${password}`).toString('base64');

function run(middleware: ReturnType<typeof basicAuth>, authorization?: string) {
  const req = { headers: { authorization } } as unknown as Request;
  const res = {
    setHeader: jest.fn(),
    status: jest.fn().mockReturnThis(),
    send: jest.fn(),
  };
  const next = jest.fn() as unknown as NextFunction;
  middleware(req, res as unknown as Response, next);
  return { res, next };
}

describe('basicAuth', () => {
  const middleware = basicAuth([{ user: 'docs', password: 's3cret' }]);

  it('lets a matching user and password through', () => {
    const { next, res } = run(middleware, header('docs', 's3cret'));

    expect(next).toHaveBeenCalledTimes(1);
    expect(res.status).not.toHaveBeenCalled();
  });

  it('accepts a lower-case scheme name', () => {
    const { next } = run(
      middleware,
      header('docs', 's3cret').replace('Basic', 'basic'),
    );

    expect(next).toHaveBeenCalledTimes(1);
  });

  it('accepts a password that contains colons', () => {
    const colons = basicAuth([{ user: 'docs', password: 'a:b:c' }]);
    const { next } = run(colons, header('docs', 'a:b:c'));

    expect(next).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['no header', undefined],
    ['a wrong password', header('docs', 'nope')],
    ['a wrong user', header('admin', 's3cret')],
    ['an empty password', header('docs', '')],
    ['a prefix of the password', header('docs', 's3cre')],
    ['a longer password', header('docs', 's3cret!')],
    ['the Bearer scheme', 'Bearer s3cret'],
    ['a header with no credentials', 'Basic'],
    [
      'credentials without a colon',
      'Basic ' + Buffer.from('docs').toString('base64'),
    ],
    ['garbage that is not base64', 'Basic !!!'],
  ])('rejects %s with 401 and a Basic challenge', (_label, authorization) => {
    const { next, res } = run(middleware, authorization);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.setHeader).toHaveBeenCalledWith(
      'WWW-Authenticate',
      expect.stringMatching(/^Basic realm=/),
    );
    expect(res.setHeader).toHaveBeenCalledWith('Cache-Control', 'no-store');
  });

  it('does not accept the user of one pair with the password of another', () => {
    const two = basicAuth([
      { user: 'a', password: '1' },
      { user: 'b', password: '2' },
    ]);

    expect(run(two, header('a', '2')).next).not.toHaveBeenCalled();
    expect(run(two, header('b', '1')).next).not.toHaveBeenCalled();
  });

  it('accepts any of several credential pairs', () => {
    const two = basicAuth([
      { user: 'partner', password: 'p1' },
      { user: 'staff', password: 'p2' },
    ]);

    expect(run(two, header('partner', 'p1')).next).toHaveBeenCalledTimes(1);
    expect(run(two, header('staff', 'p2')).next).toHaveBeenCalledTimes(1);
  });
});
