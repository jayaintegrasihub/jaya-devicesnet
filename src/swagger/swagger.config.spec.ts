import { readFileSync } from 'fs';
import { join } from 'path';
import { readSwaggerConfig } from './swagger.config';
import { API_VERSION, TAG_DESCRIPTIONS, TAGS } from './swagger.constants';

describe('readSwaggerConfig', () => {
  it('is disabled when nothing is set', () => {
    expect(readSwaggerConfig({})).toEqual({
      enabled: false,
      internal: undefined,
      integration: undefined,
      problems: [],
    });
  });

  it.each(['true', 'TRUE', '1', 'yes', 'on'])('treats %s as enabled', (v) => {
    expect(readSwaggerConfig({ SWAGGER_ENABLED: v }).enabled).toBe(true);
  });

  it.each(['', 'false', '0', 'no', 'off', 'enabled', 'tru'])(
    'treats "%s" as disabled',
    (v) => {
      expect(readSwaggerConfig({ SWAGGER_ENABLED: v }).enabled).toBe(false);
    },
  );

  it('reads the internal and integration logins', () => {
    const config = readSwaggerConfig({
      SWAGGER_ENABLED: 'true',
      SWAGGER_USER: 'docs',
      SWAGGER_PASSWORD: 'pw',
      SWAGGER_INTEGRATION_USER: 'partner',
      SWAGGER_INTEGRATION_PASSWORD: 'pw2',
    });

    expect(config.internal).toEqual({ user: 'docs', password: 'pw' });
    expect(config.integration).toEqual({ user: 'partner', password: 'pw2' });
    expect(config.problems).toEqual([]);
  });

  it('keeps spaces and colons in the password', () => {
    const config = readSwaggerConfig({
      SWAGGER_USER: 'docs',
      SWAGGER_PASSWORD: ' a:b ',
    });

    expect(config.internal?.password).toBe(' a:b ');
  });

  it('rejects a login with only one half set, and says so', () => {
    const onlyUser = readSwaggerConfig({ SWAGGER_USER: 'docs' });
    const onlyPassword = readSwaggerConfig({ SWAGGER_PASSWORD: 'pw' });

    expect(onlyUser.internal).toBeUndefined();
    expect(onlyUser.problems).toEqual([
      'SWAGGER_USER and SWAGGER_PASSWORD must be set together.',
    ]);
    expect(onlyPassword.internal).toBeUndefined();
    expect(onlyPassword.problems).toHaveLength(1);
  });

  it('rejects a user name with a colon, which could never log in', () => {
    const config = readSwaggerConfig({
      SWAGGER_USER: 'do:cs',
      SWAGGER_PASSWORD: 'pw',
    });

    expect(config.internal).toBeUndefined();
    expect(config.problems).toEqual(["SWAGGER_USER must not contain ':'."]);
  });

  it('reports problems with the integration login separately', () => {
    const config = readSwaggerConfig({
      SWAGGER_USER: 'docs',
      SWAGGER_PASSWORD: 'pw',
      SWAGGER_INTEGRATION_USER: 'partner',
    });

    expect(config.internal).toBeDefined();
    expect(config.integration).toBeUndefined();
    expect(config.problems[0]).toContain('SWAGGER_INTEGRATION_USER');
  });
});

describe('swagger constants', () => {
  it('API_VERSION matches package.json (which is not shipped in the image)', () => {
    const pkg = JSON.parse(
      readFileSync(join(__dirname, '..', '..', 'package.json'), 'utf8'),
    );

    expect(API_VERSION).toBe(pkg.version);
  });

  it('describes every tag', () => {
    for (const tag of Object.values(TAGS)) {
      expect(TAG_DESCRIPTIONS[tag]).toBeTruthy();
    }
  });
});
