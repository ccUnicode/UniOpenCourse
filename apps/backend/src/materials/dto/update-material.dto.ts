import { IsNotEmpty, IsString, IsUrl, MaxLength, ValidateIf } from 'class-validator';
import { Transform } from 'class-transformer';

const trimIfString = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

/**
 * DTO for updating an existing material's metadata (filename, external link, or text reference).
 * Fields are optional individually, but non-empty strings are enforced whenever provided.
 */
export class UpdateMaterialDto {
  @ValidateIf((_obj, value) => value !== undefined)
  @Transform(trimIfString)
  @IsString({ message: 'El nombre del material debe ser una cadena de texto' })
  @IsNotEmpty({ message: 'El nombre del material es obligatorio' })
  @MaxLength(150, {
    message: 'El nombre del material no puede exceder los 150 caracteres',
  })
  filename?: string;

  @ValidateIf((_obj, value) => value !== undefined)
  @Transform(trimIfString)
  @IsString({ message: 'El enlace del material debe ser una cadena de texto' })
  @IsNotEmpty({ message: 'El enlace del material es obligatorio' })
  @MaxLength(500, {
    message: 'El enlace del material no puede exceder los 500 caracteres',
  })
  @IsUrl(
    { require_protocol: true, protocols: ['https'] },
    { message: 'El enlace debe ser una URL HTTPS válida' },
  )
  url_link?: string;

  @ValidateIf((_obj, value) => value !== undefined)
  @Transform(trimIfString)
  @IsString({ message: 'La referencia debe ser una cadena de texto' })
  @IsNotEmpty({ message: 'La referencia es obligatoria' })
  @MaxLength(1000, {
    message: 'La referencia no puede exceder los 1000 caracteres',
  })
  written_reference?: string;
}
