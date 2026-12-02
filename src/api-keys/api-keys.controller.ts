import {
  Body,
  ClassSerializerInterceptor,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UseInterceptors,
  UsePipes,
} from '@nestjs/common';
import { ApiKeysService } from './api-keys.service';
import { ZodValidationPipe } from '@anatine/zod-nestjs';
import { RequestLogs } from 'src/request-logs/request-logs.decorator';
import { CreateApiKeysDto } from './dto/create-api-keys.dto';
import { UpdateApiKeysDto } from './dto/update-api-keys.dto';
import { ApiKeysEntity } from './entity/api-keys-entity';
import { Role } from 'src/enums/role.enum';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiKeyAuth, JwtAuth } from 'src/swagger/decorators/auth.decorators';
import {
  ApiErrors,
  ApiFilterQueries,
  ApiSuccessData,
  ApiSuccessEmpty,
} from 'src/swagger/decorators/response.decorators';
import { TAGS } from 'src/swagger/swagger.constants';
import { ApiKeyCreatedEntity } from './entity/api-keys-entity';

@Controller('api-keys')
@ApiTags(TAGS.API_KEYS)
@UsePipes(ZodValidationPipe)
@UseInterceptors(ClassSerializerInterceptor)
export class ApiKeysController {
  constructor(private apiKeysService: ApiKeysService) {}

  @Get('/')
  @RequestLogs('getAllApiKeys')
  @HttpCode(HttpStatus.OK)
  @JwtAuth(Role.ADMIN)
  @ApiOperation({
    summary: 'List API keys',
    description:
      'The keys themselves are never returned. Query parameters are exact-match filters.',
  })
  @ApiSuccessData({ apiKeys: [ApiKeysEntity] })
  @ApiFilterQueries('username')
  async findAll(@Query() params: any) {
    const apikeys = await this.apiKeysService.findAll({ where: params });
    const apiKeysEntity = apikeys.map(
      ({ createdAt: _x, updatedAt: _y, ...apikeys }) =>
        new ApiKeysEntity(apikeys),
    );
    return {
      status: 'success',
      data: { apiKeys: apiKeysEntity },
    };
  }

  @Get('/:id')
  @RequestLogs('getApiKey')
  @HttpCode(HttpStatus.OK)
  @JwtAuth(Role.ADMIN)
  @ApiOperation({ summary: 'Get an API key' })
  @ApiSuccessData({ apiKey: ApiKeysEntity })
  @ApiErrors(404)
  async findOne(@Param('id') id: string) {
    const apiKey = await this.apiKeysService.findOne({ id });
    const apiKeyEntity = new ApiKeysEntity(apiKey);
    return {
      status: 'success',
      data: { apiKey: apiKeyEntity },
    };
  }

  @Post('/')
  @RequestLogs('postApiKeys')
  @HttpCode(HttpStatus.OK)
  @JwtAuth(Role.ADMIN)
  @ApiOperation({
    summary: 'Create an API key',
    description:
      'Generates a signing secret, signs the key and stores it. This response is the only time the key is shown.',
  })
  @ApiSuccessData({ apiKey: ApiKeyCreatedEntity })
  @ApiErrors(400, 409)
  async create(@Body() data: CreateApiKeysDto) {
    const expiresIn = this.apiKeysService.convertDatesTotDaysFormat(
      new Date(data.expiresAt),
    );
    // generate secret key here
    const secretKey = this.apiKeysService.uniqueStringSecure(64, 'base64');
    const apiKey = await this.apiKeysService.signAccessToken(
      {
        username: data.username,
      },
      secretKey,
      expiresIn,
    );

    const api = await this.apiKeysService.create({
      apiKey,
      secretKey,
      ...data,
    });
    return {
      status: 'success',
      data: { apiKey: api },
    };
  }

  @Patch('/:id')
  @RequestLogs('patchApiKeys')
  @HttpCode(HttpStatus.OK)
  @JwtAuth(Role.ADMIN)
  @ApiOperation({
    summary: 'Update an API key',
    description:
      'Enables or disables the key, or changes its description. The key is not re-issued, so changing `expiresAt` does not extend it.',
  })
  @ApiSuccessData({ api: ApiKeysEntity })
  @ApiErrors(400, 404)
  async update(@Param('id') id: string, @Body() data: UpdateApiKeysDto) {
    const apikeys = await this.apiKeysService.update({
      where: { id },
      data,
    });
    const apikeysEntity = new ApiKeysEntity(apikeys);
    return {
      status: 'success',
      data: { api: apikeysEntity },
    };
  }

  @Delete('/:id')
  @RequestLogs('deleteApiKeys')
  @HttpCode(HttpStatus.OK)
  @JwtAuth(Role.ADMIN)
  @ApiOperation({ summary: 'Delete an API key' })
  @ApiSuccessEmpty()
  @ApiErrors(404)
  async delete(@Param('id') id: string) {
    await this.apiKeysService.delete({ id });
    return {
      status: 'success',
      data: null,
    };
  }

  @Get('/test/test')
  @RequestLogs('testApiKeys')
  @HttpCode(HttpStatus.OK)
  @ApiKeyAuth()
  @ApiOperation({
    summary: 'Test an API key',
    description:
      'Succeeds when the `api-key` header holds a valid, enabled key.',
  })
  @ApiSuccessEmpty()
  test() {
    return {
      status: 'success',
      data: null,
    };
  }
}
