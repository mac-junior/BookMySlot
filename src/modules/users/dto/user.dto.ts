import { IsEmail, IsString, Length } from 'class-validator';

export class CreateUserDto {
  @IsEmail({}, { message: 'email must be a valid email address' })
  email!: string;

  @IsString()
  @Length(2, 150, { message: 'fullName must be between 2 and 150 characters' })
  fullName!: string;
}
