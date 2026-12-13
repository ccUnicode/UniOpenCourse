import {
  Controller,
  Body,
  Post,
  Get,
  UseGuards,
  Req,
  Res,
  UnauthorizedException,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { VerifyEmailDto } from './dto/verify-email.dto';
import { ResendVerificationDto } from './dto/resend-verification.dto';
import { GoogleCodeExchangeDto } from './dto/google-code-exchange.dto';
import { GoogleAuthGuard, type GoogleOAuthRequest } from './guards/google-auth.guard';
import { GoogleUserPayload } from './strategies/google.strategy';
import { ConfigService } from '@nestjs/config';
import type { Response } from 'express';

@Controller('auth')
@UsePipes(new ValidationPipe({ whitelist: true }))
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly configService: ConfigService,
  ) {}
  @Post('login')
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }
  @Post('register')
  register(@Body() dto: RegisterDto) {
    return this.authService.register(dto);
  }
  @Post('verify-email')
  verifyEmail(@Body() dto: VerifyEmailDto) {
    return this.authService.verifyEmail(dto.token);
  }
  @Post('resend-verification')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 600_000 } })
  resendVerification(@Body() dto: ResendVerificationDto) {
    return this.authService.resendVerificationEmail(dto.email);
  }
  @Post('logout')
  logout(@Res({ passthrough: true }) res: Response) {
    const isProduction = process.env.NODE_ENV === 'production';
    res.clearCookie('access_token', {
      httpOnly: true,
      secure: isProduction,
      sameSite: 'lax',
      path: '/',
    });
    return this.authService.logout();
  }
  @Post('admin/login')
  adminLogin(@Body() dto: LoginDto) {
    return this.authService.adminLogin(dto);
  }

  /**
   * Starts federated authentication with Google OAuth 2.0.
   * Redirects the user's browser to Google's consent screen.
   */
  @Get('google')
  @UseGuards(GoogleAuthGuard)
  googleAuth() {
    // Handled by GoogleAuthGuard
  }

  /**
   * Google OAuth 2.0 callback handler.
   * Validates or registers the user and redirects to the frontend with a
   * short-lived, browser-bound single-use code (never exposing the JWT in URLs).
   */
  @Get('google/callback')
  @UseGuards(GoogleAuthGuard)
  async googleAuthCallback(@Req() req: GoogleOAuthRequest, @Res() res: Response) {
    if (!req.oauthCodeChallenge) {
      throw new UnauthorizedException('Estado OAuth inválido o expirado');
    }

    const googleUser = req.user as GoogleUserPayload;
    const result = await this.authService.validateGoogleUser(googleUser);
    const code = this.authService.createGoogleAuthCode(result, req.oauthCodeChallenge);

    const frontendUrl = this.configService.get<string>(
      'FRONTEND_URL',
      'http://localhost:3000',
    );

    const callbackUrl = new URL('/auth/google/callback', frontendUrl);
    callbackUrl.searchParams.set('code', code);
    if (req.oauthReturnTo) {
      callbackUrl.searchParams.set('return_to', req.oauthReturnTo);
    }

    return res.redirect(callbackUrl.toString());
  }

  /**
   * Redeems a single-use Google OAuth authorization code bound to the initiating
   * browser's PKCE verifier in a server-to-server request.
   */
  @Post('google/exchange')
  exchangeGoogleCode(@Body() dto: GoogleCodeExchangeDto) {
    return this.authService.exchangeGoogleAuthCode(dto.code, dto.code_verifier);
  }
}
