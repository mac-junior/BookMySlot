import { Body, Controller, Post } from '@nestjs/common';
import { UsersService } from './users.service';
import { CreateUserDto } from './dto/user.dto';

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Post()
  async create(@Body() dto: CreateUserDto): Promise<unknown> {
    const user = await this.usersService.create({
      email: dto.email,
      passwordHash: null,
      fullName: dto.fullName,
    });
    return user;
  }
}
