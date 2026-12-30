import { IsString, IsOptional, IsBoolean, IsNumber, MinLength, IsUUID, ValidateIf, Min, Max } from 'class-validator';

export class UpdateCategoryDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  name?: string;

  @IsOptional()
  @ValidateIf((_, v) => v != null && v !== '')
  @IsUUID()
  parentId?: string | null;

  @IsOptional()
  @IsBoolean()
  showInTerminal?: boolean;

  @IsOptional()
  @IsBoolean()
  showInMenu?: boolean;

  @IsOptional()
  @IsBoolean()
  showInQuickSale?: boolean;

  @IsOptional()
  @IsNumber()
  order?: number;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsNumber()
  @Min(0)
  @Max(100)
  commissionRate?: number | null;
}
