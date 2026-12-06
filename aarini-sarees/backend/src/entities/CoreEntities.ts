import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity({ name: 'users' })
export class UserEntity {
  @PrimaryGeneratedColumn({ type: 'bigint', unsigned: true })
  id!: string;

  @Column({ unique: true, length: 191 })
  email!: string;

  @Column({ name: 'password_hash', nullable: true })
  passwordHash!: string | null;

  @Column({ name: 'full_name', length: 150 })
  fullName!: string;

  @Column({ nullable: true, length: 30 })
  phone!: string | null;

  @Column({ name: 'loyalty_tier', default: 'Bronze' })
  loyaltyTier!: string;

  @Column({ name: 'is_active', default: true })
  isActive!: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

@Entity({ name: 'categories' })
export class CategoryEntity {
  @PrimaryGeneratedColumn({ type: 'bigint', unsigned: true })
  id!: string;

  @Column({ length: 120 })
  name!: string;

  @Column({ unique: true, length: 150 })
  slug!: string;

  @Column({ type: 'text', nullable: true })
  description!: string | null;

  @OneToMany(() => ProductEntity, (p) => p.category)
  products!: ProductEntity[];
}

@Entity({ name: 'products' })
export class ProductEntity {
  @PrimaryGeneratedColumn({ type: 'bigint', unsigned: true })
  id!: string;

  @Column({ unique: true, length: 64 })
  sku!: string;

  @Column({ length: 255 })
  name!: string;

  @Column({ unique: true, length: 255 })
  slug!: string;

  @ManyToOne(() => CategoryEntity, (c) => c.products, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'category_id' })
  category!: CategoryEntity | null;

  @Column({ name: 'fabric_type', length: 100 })
  fabricType!: string;

  @Column({ length: 80 })
  color!: string;

  @Column({ name: 'regular_price', type: 'decimal', precision: 12, scale: 2 })
  regularPrice!: string;

  @Column({ name: 'selling_price', type: 'decimal', precision: 12, scale: 2 })
  sellingPrice!: string;

  @Column({ default: 'published' })
  status!: 'draft' | 'published' | 'archived';

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}

@Entity({ name: 'orders' })
export class OrderEntity {
  @PrimaryGeneratedColumn({ type: 'bigint', unsigned: true })
  id!: string;

  @Column({ name: 'order_number', unique: true, length: 40 })
  orderNumber!: string;

  @Column({ name: 'customer_name', length: 150 })
  customerName!: string;

  @Column({ name: 'order_status', default: 'Order Placed' })
  orderStatus!: string;

  @Column({ name: 'payment_status', default: 'Pending' })
  paymentStatus!: string;

  @Column({ name: 'total_amount', type: 'decimal', precision: 12, scale: 2 })
  totalAmount!: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}

@Entity({ name: 'payments' })
export class PaymentEntity {
  @PrimaryGeneratedColumn({ type: 'bigint', unsigned: true })
  id!: string;

  @ManyToOne(() => OrderEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'order_id' })
  order!: OrderEntity;

  @Column({ default: 'razorpay' })
  gateway!: string;

  @Column({ name: 'gateway_order_id', nullable: true })
  gatewayOrderId!: string | null;

  @Column({ name: 'gateway_payment_id', nullable: true })
  gatewayPaymentId!: string | null;

  @Column({ type: 'decimal', precision: 12, scale: 2 })
  amount!: string;

  @Column({ default: 'Created' })
  status!: string;
}
