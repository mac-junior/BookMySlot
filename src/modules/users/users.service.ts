import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User, UserStatus, PlatformRole } from './entities/user.entity';

export interface CreateUserInput {
  email: string;
  passwordHash: string | null;
  fullName: string;
}

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    @InjectRepository(User)
    private readonly usersRepo: Repository<User>,
  ) {}

  async create(input: CreateUserInput): Promise<User> {
    const user = this.usersRepo.create({
      email: input.email,
      password_hash: input.passwordHash,
      full_name: input.fullName,
      status: UserStatus.ACTIVE,
      platform_role: PlatformRole.CUSTOMER,
    });

    const saved = await this.usersRepo.save(user);
    this.logger.log(`Created user ${saved.id} (${saved.email})`);
    return saved;
  }

  async findByEmail(email: string): Promise<User | null> {
    return this.usersRepo.findOne({ where: { email } });
  }

  async findById(id: string): Promise<User | null> {
    return this.usersRepo.findOne({ where: { id } });
  }
}
