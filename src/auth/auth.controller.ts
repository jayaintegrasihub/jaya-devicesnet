import {
  Body,
  ClassSerializerInterceptor,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  UseInterceptors,
  UsePipes,
} from '@nestjs/common';
import { AuthService } from './auth.service';
import { SignInUserDto } from './dto/signin.dto';
import { ZodValidationPipe } from '@anatine/zod-nestjs';
import { AuthPayload } from './auth.decorator';
import {
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import {
  JwtAuth,
  RefreshTokenAuth,
} from 'src/swagger/decorators/auth.decorators';
import {
  ApiErrors,
  ApiSuccessData,
  ApiSuccessEmpty,
  inline,
} from 'src/swagger/decorators/response.decorators';
import { TAGS } from 'src/swagger/swagger.constants';
import {
  InvalidCredentialsResponse,
  NotFoundResponse,
} from 'src/swagger/envelope';

@Controller('auth')
@ApiTags(TAGS.AUTH)
@UsePipes(ZodValidationPipe)
@UseInterceptors(ClassSerializerInterceptor)
export class AuthController {
  constructor(private authService: AuthService) {}

  @Post('/signin')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Sign in',
    description:
      'Exchanges a username and password for an access token and a refresh token.',
  })
  @ApiSuccessData({
    accessToken: inline({
      type: 'string',
      description: 'Send as `Authorization: Bearer <token>`.',
    }),
    refreshToken: inline({
      type: 'string',
      description: 'Use it with `GET /auth/refresh`.',
    }),
  })
  @ApiUnauthorizedResponse({
    description: 'The password is wrong.',
    type: InvalidCredentialsResponse,
  })
  @ApiNotFoundResponse({
    description: 'No user has that username.',
    type: NotFoundResponse,
  })
  @ApiErrors(400)
  async signIn(@Body() { username, password }: SignInUserDto) {
    const { tokens } = await this.authService.signIn(username, password);
    return {
      status: 'success',
      data: { ...tokens },
    };
  }

  @Get('/refresh')
  @HttpCode(HttpStatus.OK)
  @RefreshTokenAuth()
  @ApiOperation({
    summary: 'Refresh the tokens',
    description:
      'Issues a new access token and refresh token. Send the **refresh** token as the bearer token. The previous refresh token stops working.',
  })
  @ApiSuccessData({
    accessToken: inline({ type: 'string' }),
    refreshToken: inline({ type: 'string' }),
  })
  @ApiForbiddenResponse({
    description: 'The refresh token was revoked or does not match.',
  })
  async refresh(
    @AuthPayload() { id, refreshToken }: { refreshToken: string; id: string },
  ) {
    const tokens = await this.authService.refreshTokens(id, refreshToken);
    return { status: 'success', data: tokens };
  }

  @Get('/signout')
  @HttpCode(HttpStatus.OK)
  @JwtAuth()
  @ApiOperation({
    summary: 'Sign out',
    description: "Revokes the caller's refresh token.",
  })
  @ApiSuccessEmpty()
  async signout(@AuthPayload() { id }: { id: string }) {
    await this.authService.signout(id);
    return { status: 'success', data: null };
  }
}
