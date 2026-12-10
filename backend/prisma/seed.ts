import prisma from '../src/config/database';

const DEFAULT_CATEGORIES = [
  { name: 'Alimentação', color: '#EF4444', icon: 'utensils', isDefault: true, type: 'EXPENSE' as const },
  { name: 'Transporte', color: '#F97316', icon: 'car', isDefault: true, type: 'EXPENSE' as const },
  { name: 'Moradia', color: '#3B82F6', icon: 'home', isDefault: true, type: 'EXPENSE' as const },
  { name: 'Saúde', color: '#22C55E', icon: 'heart-pulse', isDefault: true, type: 'EXPENSE' as const },
  { name: 'Educação', color: '#8B5CF6', icon: 'book-open', isDefault: true, type: 'EXPENSE' as const },
  { name: 'Lazer', color: '#EC4899', icon: 'gamepad-2', isDefault: true, type: 'EXPENSE' as const },
  { name: 'Compras', color: '#14B8A6', icon: 'shopping-bag', isDefault: true, type: 'EXPENSE' as const },
  { name: 'Assinaturas', color: '#6366F1', icon: 'repeat', isDefault: true, type: 'EXPENSE' as const },
  { name: 'Investimentos', color: '#06B6D4', icon: 'trending-up', isDefault: true, type: 'EXPENSE' as const },
  { name: 'Outros', color: '#6B7280', icon: 'more-horizontal', isDefault: true, type: 'BOTH' as const },
  { name: 'Salário', color: '#22C55E', icon: 'wallet', isDefault: true, type: 'INCOME' as const },
];

async function main() {
  console.log('Seeding default categories...');

  let created = 0;
  for (const category of DEFAULT_CATEGORIES) {
    const existing = await prisma.category.findFirst({
      where: { userId: null, name: category.name },
    });
    if (!existing) {
      await prisma.category.create({ data: category });
      created += 1;
    } else if (existing.type !== category.type) {
      await prisma.category.update({ where: { id: existing.id }, data: { type: category.type } });
    }
  }
  console.log(`Created ${created} default categories (${DEFAULT_CATEGORIES.length - created} já existiam)`);

  console.log('Seeding complete!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

