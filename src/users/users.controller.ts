import {
  Controller,
  Get,
  UsePipes,
  UseInterceptors,
  ClassSerializerInterceptor,
  HttpCode,
  HttpStatus,
  Query,
  Param,
  Post,
  Body,
  Patch,
  Delete,
  Request,
} from '@nestjs/common';
import { UsersService } from './users.service';
import { RequestLogs } from 'src/request-logs/request-logs.decorator';
import { ZodValidationPipe } from '@anatine/zod-nestjs';
import { Role } from 'src/enums/role.enum';
import { CreateUsersDto } from './dto/create-users.dto';
import { UpdateUsersDto } from './dto/update-users.dto';
import { Prisma } from '@prisma/client';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuth } from 'src/swagger/decorators/auth.decorators';
import {
  ApiErrors,
  ApiFilterQueries,
  ApiSuccessData,
  ApiSuccessEmpty,
} from 'src/swagger/decorators/response.decorators';
import { TAGS } from 'src/swagger/swagger.constants';
import { UserEntity } from './entity/user.entity';

@Controller('users')
@ApiTags(TAGS.USERS)
@UsePipes(ZodValidationPipe)
@UseInterceptors(ClassSerializerInterceptor)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('/')
  @RequestLogs('getAllUsers')
  @HttpCode(HttpStatus.OK)
  @JwtAuth(Role.ADMIN)
  @ApiOperation({
    summary: 'List users',
    description: 'Query parameters are exact-match filters.',
  })
  @ApiSuccessData({ users: [UserEntity] })
  @ApiFilterQueries('username', 'email', 'role')
  async findAll(@Query() params: any) {
    const users = await this.usersService.findAll({ where: params });
    const usersEntity = users.map(
      ({ password: _p, createdAt: _x, updatedAt: _y, ...user }) => user,
    );
    return {
      status: 'success',
      data: { users: usersEntity },
    };
  }

  @Get(':id')
  @RequestLogs('getUser')
  @HttpCode(HttpStatus.OK)
  @JwtAuth(Role.ADMIN)
  @ApiOperation({ summary: 'Get a user' })
  @ApiSuccessData({ user: UserEntity })
  @ApiErrors(404)
  async findOne(@Param('id') id: string) {
    const user = await this.usersService.find({ id });
    const usersEntity = (({ password: _p, ...user }) => user)(user);
    return {
      status: 'success',
      data: { user: usersEntity },
    };
  }

  @Post('/')
  @RequestLogs('createUser')
  @HttpCode(HttpStatus.CREATED)
  @JwtAuth(Role.ADMIN)
  @ApiOperation({
    summary: 'Create a user',
    description:
      'Creates the user and assigns the given tenants. Answers 403 when `password` and `confirmPassword` differ.',
  })
  @ApiSuccessData({ user: UserEntity }, { status: HttpStatus.CREATED })
  @ApiErrors(400, 409)
  async create(@Body() createUsersDto: CreateUsersDto) {
    const { tenantIds, ...userData } = createUsersDto;
    
    const createData: Prisma.UsersCreateInput = {
      ...userData,
      ...(tenantIds && tenantIds.length > 0 && {
        tenant: {
          create: tenantIds.map(tenantId => ({
            tenant: {
              connect: { id: tenantId }
            }
          }))
        }
      })
    };
    
    const user = this.usersService.create(createData);
    const usersEntity = (({ password: _p, refreshToken: _r, ...user }) => user)(await user);
    return {
      status: 'success',
      data: { user: usersEntity },
    };
  }

  @Patch(':id')
  @RequestLogs('updateUser')
  @HttpCode(HttpStatus.OK)
  @JwtAuth(Role.ADMIN)
  @ApiOperation({
    summary: "Change a user's password or tenants",
    description:
      'Only `password`, `confirmPassword` and `tenantIds` can be changed. `tenantIds` replaces the current assignments.',
  })
  @ApiSuccessData({ user: UserEntity })
  @ApiErrors(400, 404)
  async update(@Param('id') id: string, @Body() updateUsersDto: UpdateUsersDto) {
    const { tenantIds, ...userData } = updateUsersDto;

    const updateData: Prisma.UsersUpdateInput = {
      ...userData,
      ...(tenantIds && {
        tenant: {
          deleteMany: {},
          create: tenantIds.map(tenantId => ({
            tenant: {
              connect: { id: tenantId }
            }
          }))
        }
      })
    };

    const user = await this.usersService.update({
      where: { id }, 
      data: updateData
    });
    const usersEntity = (({ password: _p, refreshToken: _r, ...user }) => user)(user);
    return {
      status: 'success',
      data: { user: usersEntity },
    };
  }

  @Delete(':id')
  @RequestLogs('deleteUser')
  @HttpCode(HttpStatus.OK)
  @JwtAuth(Role.ADMIN)
  @ApiOperation({
    summary: 'Delete a user',
    description: 'Answers 403 when a user tries to delete themselves.',
  })
  @ApiSuccessEmpty()
  @ApiErrors(404)
  async delete(@Param('id') id: string, @Request() req: any) {
    await this.usersService.delete({ where: { id }, req });
    return {
      status: 'success',
      data: null,
    };
  }
}
