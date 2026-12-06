import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { UserEntity, CategoryEntity, ProductEntity, OrderEntity, PaymentEntity } from '../entities/CoreEntities';
import { InitialAariniSchema1700000000000 } from '../migrations/1700000000000-InitialAariniSchema';

export const AariniMySQLDataSource = new DataSource({
  type: 'mysql',
  host: process.env.MYSQL_HOST || '127.0.0.1',
  port: Number(process.env.MYSQL_PORT || 3306),
  username: process.env.MYSQL_USER || 'root',
  password: process.env.MYSQL_PASSWORD || '',
  database: process.env.MYSQL_DATABASE || 'aarini_sarees',
  charset: 'utf8mb4',
  synchronize: false,
  logging: process.env.NODE_ENV !== 'production',
  entities: [UserEntity, CategoryEntity, ProductEntity, OrderEntity, PaymentEntity],
  migrations: [InitialAariniSchema1700000000000],
});
