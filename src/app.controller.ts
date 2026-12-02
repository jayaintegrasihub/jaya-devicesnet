import { Controller, Get } from '@nestjs/common';
import { AppService } from './app.service';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiKeyAuth } from 'src/swagger/decorators/auth.decorators';
import {
  ApiRawResponse,
  inline,
} from 'src/swagger/decorators/response.decorators';
import { TAGS } from 'src/swagger/swagger.constants';

@Controller()
@ApiTags(TAGS.HEALTH)
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get()
  @ApiOperation({
    summary: 'Liveness probe',
    description: 'Needs no authentication. Used by the container health check.',
  })
  @ApiRawResponse(inline({ type: 'string', example: 'Hello World!' }), {
    mime: 'text/html',
    description: 'A short greeting. Not JSON.',
  })
  getHello(): string {
    return this.appService.getHello();
  }

  @Get('health')
  @ApiKeyAuth()
  @ApiOperation({
    summary: 'Check an API key',
    description:
      'Answers `pong` when the `api-key` header holds a valid, enabled key. The response is not wrapped in `{ status, data }`.',
  })
  @ApiRawResponse(
    inline({
      type: 'object',
      required: ['ping'],
      properties: { ping: { type: 'string', example: 'pong' } },
    }),
  )
  getHealth() {
    return { ping: 'pong' };
  }
}
