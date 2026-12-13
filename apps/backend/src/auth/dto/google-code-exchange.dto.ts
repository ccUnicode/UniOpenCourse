import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

/**
 * Payload required to redeem a single-use Google OAuth authorization code
 * against the browser's PKCE verifier.
 */
export class GoogleCodeExchangeDto {
  /** Opaque single-use authorization code issued by the Google OAuth callback. */
  @IsString({ message: 'El código debe ser una cadena de texto' })
  @IsNotEmpty({ message: 'El código es obligatorio' })
  @MinLength(20, { message: 'El código no es válido' })
  @MaxLength(255, { message: 'El código no es válido' })
  code: string;

  /** Original PKCE `code_verifier` stored in the initiating browser's HttpOnly cookie. */
  @IsString({ message: 'El verificador debe ser una cadena de texto' })
  @IsNotEmpty({ message: 'El verificador es obligatorio' })
  @MinLength(43, { message: 'El verificador no es válido' })
  @MaxLength(128, { message: 'El verificador no es válido' })
  code_verifier: string;
}
