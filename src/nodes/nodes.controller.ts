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
import { NodesService } from './nodes.service';
import { NodesEntity } from './entity/node.entity';
import { CreateNodeDto } from './dto/create-node.dto';
import { UpdateNodeDto } from './dto/update-node.dto';
import { ZodValidationPipe } from '@anatine/zod-nestjs';
import { Prisma } from '@prisma/client';
import { RequestLogs } from 'src/request-logs/request-logs.decorator';
import { Role } from 'src/enums/role.enum';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiKeyAuth, JwtAuth } from 'src/swagger/decorators/auth.decorators';
import {
  ApiErrors,
  ApiFilterQueries,
  ApiSuccessData,
  ApiSuccessEmpty,
  extended,
} from 'src/swagger/decorators/response.decorators';
import { TAGS } from 'src/swagger/swagger.constants';

@Controller('nodes')
@ApiTags(TAGS.NODES)
@UsePipes(ZodValidationPipe)
@UseInterceptors(ClassSerializerInterceptor)
export class NodesController {
  constructor(private nodesService: NodesService) {}

  @Get('/')
  @RequestLogs('getAllNodes')
  @HttpCode(HttpStatus.OK)
  @JwtAuth()
  @ApiOperation({
    summary: 'List nodes',
    description: 'Query parameters are exact-match filters.',
  })
  @ApiSuccessData({ nodes: [NodesEntity] })
  @ApiFilterQueries('alias', 'serialNumber', 'type', 'tenantId')
  async findAll(@Query() params: any) {
    const nodes = await this.nodesService.findAll({ where: params });
    const nodesEntity = nodes.map((node) => new NodesEntity(node));
    return {
      status: 'success',
      data: { nodes: nodesEntity },
    };
  }

  @Get('/alias/:alias')
  // @RequestLogs('getAllNodes')
  @HttpCode(HttpStatus.OK)
  @ApiKeyAuth()
  @ApiOperation({
    summary: 'Get a node by alias',
    description:
      'Returns the node with `meta`: the gateway it was last seen through and when (searching the last 400 days).',
  })
  @ApiSuccessData({
    node: extended(NodesEntity, {
      meta: {
        type: 'object',
        additionalProperties: true,
        description:
          'Last-seen gateway and time. Empty if the node has never reported.',
      },
    }),
  })
  @ApiErrors(404)
  async findByAlias(@Param('alias') alias: string) {
    const node = await this.nodesService.findByAlias(alias);
    return {
      status: 'success',
      data: { node },
    };
  }

  @Get('/:id')
  @RequestLogs('getNode')
  @HttpCode(HttpStatus.OK)
  @JwtAuth(Role.ADMIN)
  @ApiOperation({ summary: 'Get a node' })
  @ApiSuccessData({ node: NodesEntity })
  @ApiErrors(404)
  async findOne(@Param('id') id: string) {
    const Node = await this.nodesService.findOne({ id });
    const NodeEntity = new NodesEntity(Node);
    return {
      status: 'success',
      data: { node: NodeEntity },
    };
  }

  @Post('/')
  @RequestLogs('postNode')
  @HttpCode(HttpStatus.OK)
  @JwtAuth(Role.ADMIN)
  @ApiOperation({ summary: 'Register a node' })
  @ApiSuccessData({ node: NodesEntity })
  @ApiErrors(400, 409)
  async create(@Body() data: CreateNodeDto) {
    const Node = await this.nodesService.create(
      data as Prisma.NodesCreateInput,
    );
    const NodeEntity = new NodesEntity(Node);
    return {
      status: 'success',
      data: { node: NodeEntity },
    };
  }

  @Patch('/:id')
  @RequestLogs('patchNode')
  @HttpCode(HttpStatus.OK)
  @JwtAuth(Role.ADMIN)
  @ApiOperation({
    summary: 'Update a node',
    description: 'The serial number cannot be changed.',
  })
  @ApiSuccessData({ node: NodesEntity })
  @ApiErrors(400, 404, 409)
  async update(@Param('id') id: string, @Body() data: UpdateNodeDto) {
    const node = await this.nodesService.update({
      where: { id },
      data: data as Prisma.NodesUpdateInput,
    });
    const NodeEntity = new NodesEntity(node);
    return {
      status: 'success',
      data: { node: NodeEntity },
    };
  }

  @Delete('/:id')
  @RequestLogs('deleteNode')
  @HttpCode(HttpStatus.OK)
  @JwtAuth(Role.ADMIN)
  @ApiOperation({ summary: 'Delete a node' })
  @ApiSuccessEmpty()
  @ApiErrors(404)
  async delete(@Param('id') id: string) {
    await this.nodesService.delete({ id });
    return {
      status: 'success',
      data: null,
    };
  }
}
