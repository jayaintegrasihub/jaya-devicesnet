import { ZodValidationPipe } from '@anatine/zod-nestjs';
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
  Request,
  UseInterceptors,
  UsePipes,
} from '@nestjs/common';
import { TenantsService } from './tenants.service';
import { TenantsEntity } from './entity/tenants.entity';
import { CreateTenantDto } from './dto/create-tenants.dto';
import { UpdateTenantDto } from './dto/update-tenants.dto';
import { RequestLogs } from 'src/request-logs/request-logs.decorator';
import { Role } from 'src/enums/role.enum';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuth } from 'src/swagger/decorators/auth.decorators';
import {
  ApiErrors,
  ApiFilterQueries,
  ApiSuccessData,
  ApiSuccessEmpty,
} from 'src/swagger/decorators/response.decorators';
import { TAGS } from 'src/swagger/swagger.constants';

@Controller('tenants')
@ApiTags(TAGS.TENANTS)
@UsePipes(ZodValidationPipe)
@UseInterceptors(ClassSerializerInterceptor)
export class TenantsController {
  constructor(private tenantsService: TenantsService) {}

  @Get('/')
  @RequestLogs('getAllTenants')
  @HttpCode(HttpStatus.OK)
  @JwtAuth()
  @ApiOperation({
    summary: 'List tenants',
    description:
      'Admins see every tenant. Other users see only the tenants assigned to them. Query parameters are exact-match filters.',
  })
  @ApiSuccessData({ tenants: [TenantsEntity] })
  @ApiFilterQueries('name')
  async findAll(@Query() params: any, @Request() req: any) {
    const tenants = await this.tenantsService.findAll(params, req);
    const tenantsEntity = tenants.map((tenant) => new TenantsEntity(tenant));

    return {
      status: 'success',
      data: { tenants: tenantsEntity },
    };
  }

  @Get('/:id')
  @RequestLogs('getTenant')
  @HttpCode(HttpStatus.OK)
  @JwtAuth(Role.ADMIN)
  @ApiOperation({ summary: 'Get a tenant' })
  @ApiSuccessData({ tenant: TenantsEntity })
  @ApiErrors(404)
  async findOne(@Param('id') id: string) {
    const tenant = await this.tenantsService.findOne({ id });
    const tenantEntity = new TenantsEntity(tenant);
    return {
      status: 'success',
      data: { tenant: tenantEntity },
    };
  }

  @Post('/')
  @RequestLogs('postTenant')
  @HttpCode(HttpStatus.OK)
  @JwtAuth(Role.ADMIN)
  @ApiOperation({
    summary: 'Create a tenant',
    description:
      "Also creates the tenant's InfluxDB bucket and a daily completeness task. If a step fails, the earlier ones are rolled back.",
  })
  @ApiSuccessData({ tenant: TenantsEntity })
  @ApiErrors(400, 409)
  async create(@Body() data: CreateTenantDto) {
    const tenant = await this.tenantsService.create(data);
    const tenantEntity = new TenantsEntity(tenant);
    return {
      status: 'success',
      data: { tenant: tenantEntity },
    };
  }

  @Patch('/:id')
  @RequestLogs('patchTenant')
  @HttpCode(HttpStatus.OK)
  @JwtAuth(Role.ADMIN)
  @ApiOperation({ summary: 'Update a tenant' })
  @ApiSuccessData({ tenant: TenantsEntity })
  @ApiErrors(400, 404, 409)
  async update(@Param('id') id: string, @Body() data: UpdateTenantDto) {
    const tenant = await this.tenantsService.update({ where: { id }, data });
    const tenantEntity = new TenantsEntity(tenant);
    return {
      status: 'success',
      data: { tenant: tenantEntity },
    };
  }

  @Delete('/:id')
  @RequestLogs('deleteTenant')
  @HttpCode(HttpStatus.OK)
  @JwtAuth(Role.ADMIN)
  @ApiOperation({
    summary: 'Delete a tenant',
    description:
      'Removes the database record only. The InfluxDB bucket and task are left in place.',
  })
  @ApiSuccessEmpty()
  @ApiErrors(404)
  async delete(@Param('id') id: string) {
    await this.tenantsService.delete({ id });
    return {
      status: 'success',
      data: null,
    };
  }
}
