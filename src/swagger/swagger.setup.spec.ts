import { createZodDto, ZodValidationPipe } from '@anatine/zod-nestjs';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  INestApplication,
  Logger,
  Post,
  UsePipes,
} from '@nestjs/common';
import { ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { z } from 'zod';
import { ApiKeysGuard } from '../api-keys/guards/api-keys.guard';
import { AccessTokenGuard } from '../auth/guards/access-token.guard';
import { Role } from '../enums/role.enum';
import { RoleGuard } from '../role/guards/role.guard';
import { JwtAuth, ApiKeyAuth } from './decorators/auth.decorators';
import { ApiErrors, ApiSuccessData } from './decorators/response.decorators';
import { findOas31Constructs } from './openapi-normalize';
import { readSwaggerConfig } from './swagger.config';
import { TAGS } from './swagger.constants';
import { setupSwagger } from './swagger.setup';

// `group` is a z.custom() field: the stock @nestjs/swagger schema factory
// throws on it ("circular dependency ... property key: group") unless the
// zod-nestjs patch is applied. Mirrors CreateGatewayDto / CreateNodeDto.
const CreateWidgetZ = z.object({
  name: z.string(),
  group: z.custom((value) => typeof value === 'object').describe('Free-form.'),
  note: z.string().nullable().optional(),
});
class CreateWidgetDto extends createZodDto(CreateWidgetZ) {}

class WidgetEntity {
  @ApiProperty() id: string;
  @ApiProperty() name: string;
}

@ApiTags(TAGS.NODES)
@Controller('widgets')
@UsePipes(ZodValidationPipe)
class WidgetsController {
  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiKeyAuth()
  @ApiOperation({ summary: 'List widgets' })
  @ApiSuccessData({ widgets: [WidgetEntity] })
  list() {
    return { status: 'success', data: { widgets: [] } };
  }

  @Post()
  @HttpCode(HttpStatus.OK)
  @JwtAuth(Role.ADMIN)
  @ApiOperation({ summary: 'Create a widget' })
  @ApiSuccessData({ widget: WidgetEntity })
  @ApiErrors(400)
  create(@Body() body: CreateWidgetDto) {
    return {
      status: 'success',
      data: { widget: { id: '1', name: body.name } },
    };
  }
}

const allow = { canActivate: () => true };

async function createApp(env: NodeJS.ProcessEnv): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({
    controllers: [WidgetsController],
  })
    // The real guards need the database; this suite is about the docs.
    .overrideGuard(ApiKeysGuard)
    .useValue(allow)
    .overrideGuard(AccessTokenGuard)
    .useValue(allow)
    .overrideGuard(RoleGuard)
    .useValue(allow)
    .compile();

  const app = moduleRef.createNestApplication();
  setupSwagger(app, readSwaggerConfig(env));
  await app.init();
  return app;
}

const ENABLED = {
  SWAGGER_ENABLED: 'true',
  SWAGGER_USER: 'staff',
  SWAGGER_PASSWORD: 'staff-pw',
  SWAGGER_INTEGRATION_USER: 'partner',
  SWAGGER_INTEGRATION_PASSWORD: 'partner-pw',
};

describe('setupSwagger', () => {
  let errorLog: jest.SpyInstance;

  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'log').mockImplementation();
    errorLog = jest.spyOn(Logger.prototype, 'error').mockImplementation();
  });

  afterEach(() => jest.restoreAllMocks());

  describe('when enabled', () => {
    let app: INestApplication;

    beforeAll(async () => {
      jest.spyOn(Logger.prototype, 'log').mockImplementation();
      app = await createApp(ENABLED);
    });
    afterAll(() => app.close());

    const http = () => request(app.getHttpServer());

    describe('the full docs', () => {
      it.each([
        '/docs',
        '/docs/',
        '/docs-json',
        '/docs-yaml',
        // swagger-ui-init.js embeds the whole spec inline, so it must be
        // protected just as well as /docs-json.
        '/docs/swagger-ui-init.js',
      ])('reject %s without credentials', async (path) => {
        const res = await http().get(path);

        expect(res.status).toBe(401);
        expect(res.headers['www-authenticate']).toMatch(/^Basic realm=/);
        expect(res.text).not.toContain('widgets');
      });

      it('reject wrong credentials', async () => {
        await http().get('/docs-json').auth('staff', 'wrong').expect(401);
        await http().get('/docs-json').auth('nobody', 'staff-pw').expect(401);
      });

      it('serve the UI to the staff login', async () => {
        const res = await http().get('/docs').auth('staff', 'staff-pw');

        expect(res.status).toBe(200);
        expect(res.headers['content-type']).toContain('text/html');
        expect(res.text).toContain('Jaya DevicesNet API');
      });

      it('serve the UI assets and the embedded spec to the staff login', async () => {
        const init = await http()
          .get('/docs/swagger-ui-init.js')
          .auth('staff', 'staff-pw');

        expect(init.status).toBe(200);
        expect(init.text).toContain('List widgets');
      });

      it('serve a valid OpenAPI 3.0 document', async () => {
        const res = await http().get('/docs-json').auth('staff', 'staff-pw');
        const doc = res.body;

        expect(res.status).toBe(200);
        expect(doc.openapi).toBe('3.0.0');
        expect(doc.info.title).toBe('Jaya DevicesNet API');
        expect(Object.keys(doc.paths['/widgets']).sort()).toEqual([
          'get',
          'post',
        ]);
        expect(findOas31Constructs(doc)).toEqual([]);
      });

      it('document the z.custom() DTO, which crashes unpatched swagger', async () => {
        const { body } = await http()
          .get('/docs-json')
          .auth('staff', 'staff-pw');

        const schema = body.components.schemas.CreateWidgetDto;
        expect(schema.required).toEqual(['name', 'group']);
        expect(schema.properties.group.description).toBe('Free-form.');
        // z.string().nullable() is `type: ['string', 'null']` in raw zod-openapi
        expect(schema.properties.note).toEqual({
          type: 'string',
          nullable: true,
        });
      });

      it('derive security, role and error docs from the auth decorators', async () => {
        const { body } = await http()
          .get('/docs-json')
          .auth('staff', 'staff-pw');
        const list = body.paths['/widgets'].get;
        const create = body.paths['/widgets'].post;

        expect(list.security).toEqual([{ 'api-key': [] }]);
        expect(Object.keys(list.responses).sort()).toEqual(['200', '401']);

        expect(create.security).toEqual([{ 'access-token': [] }]);
        expect(create['x-required-roles']).toEqual(['admin']);
        expect(create.description).toContain('**Requires role:** `admin`');
        // 401 + 403 from JwtAuth(Role.ADMIN), 400 from ApiErrors(400)
        expect(Object.keys(create.responses).sort()).toEqual([
          '200',
          '400',
          '401',
          '403',
        ]);
        expect(Object.keys(body.components.securitySchemes).sort()).toEqual([
          'access-token',
          'api-key',
          'refresh-token',
        ]);
      });

      it('number the operations Controller_method', async () => {
        const { body } = await http()
          .get('/docs-json')
          .auth('staff', 'staff-pw');

        expect(body.paths['/widgets'].get.operationId).toBe('Widgets_list');
      });
    });

    describe('the integration docs', () => {
      it('reject missing credentials', async () => {
        for (const path of ['/docs-integration', '/docs-integration-json']) {
          await http().get(path).expect(401);
        }
      });

      it('open with the integration login and with the staff login', async () => {
        await http()
          .get('/docs-integration')
          .auth('partner', 'partner-pw')
          .expect(200);
        await http()
          .get('/docs-integration')
          .auth('staff', 'staff-pw')
          .expect(200);
      });

      it('are the only docs the integration login opens', async () => {
        for (const path of [
          '/docs',
          '/docs-json',
          '/docs/swagger-ui-init.js',
        ]) {
          await http().get(path).auth('partner', 'partner-pw').expect(401);
        }
      });

      it('contain only API-key operations, secured by the API key alone', async () => {
        const { body } = await http()
          .get('/docs-integration-json')
          .auth('partner', 'partner-pw');

        expect(body.info.title).toBe('Jaya DevicesNet API - Integration');
        expect(Object.keys(body.paths)).toEqual(['/widgets']);
        expect(Object.keys(body.paths['/widgets'])).toEqual(['get']);
        expect(Object.keys(body.components.securitySchemes)).toEqual([
          'api-key',
        ]);
        expect(JSON.stringify(body)).not.toContain('CreateWidgetDto');
      });
    });

    it('does not put the API routes behind the docs login', async () => {
      await http().get('/widgets').expect(200);
      await http().post('/widgets').send({ name: 'a', group: {} }).expect(200);
    });
  });

  describe('when not enabled', () => {
    it.each([
      ['by default', {}],
      [
        'when SWAGGER_ENABLED is false',
        { ...ENABLED, SWAGGER_ENABLED: 'false' },
      ],
    ])('serves nothing %s', async (_label, env) => {
      const app = await createApp(env);

      for (const path of ['/docs', '/docs-json', '/docs-integration']) {
        await request(app.getHttpServer()).get(path).expect(404);
      }
      await app.close();
    });
  });

  describe('when enabled with an incomplete login', () => {
    it.each([
      ['no credentials', { SWAGGER_ENABLED: 'true' }],
      ['only a user', { SWAGGER_ENABLED: 'true', SWAGGER_USER: 'staff' }],
      [
        'a user name with a colon',
        {
          SWAGGER_ENABLED: 'true',
          SWAGGER_USER: 'a:b',
          SWAGGER_PASSWORD: 'pw',
        },
      ],
    ])('fails closed with %s', async (_label, env) => {
      const app = await createApp(env);

      for (const path of ['/docs', '/docs-json', '/docs-integration']) {
        await request(app.getHttpServer()).get(path).expect(404);
      }
      expect(errorLog).toHaveBeenCalled();
      // The API itself still works.
      await request(app.getHttpServer()).get('/widgets').expect(200);
      await app.close();
    });

    it('says why', async () => {
      const app = await createApp({ SWAGGER_ENABLED: 'true' });

      expect(errorLog).toHaveBeenCalledWith(
        expect.stringContaining('The API docs are NOT being served'),
      );
      await app.close();
    });
  });

  describe('when only the staff login is configured', () => {
    it('lets the staff login open both docs', async () => {
      const app = await createApp({
        SWAGGER_ENABLED: 'true',
        SWAGGER_USER: 'staff',
        SWAGGER_PASSWORD: 'staff-pw',
      });

      await request(app.getHttpServer())
        .get('/docs-integration')
        .auth('staff', 'staff-pw')
        .expect(200);
      await request(app.getHttpServer()).get('/docs-integration').expect(401);
      await app.close();
    });
  });
});
