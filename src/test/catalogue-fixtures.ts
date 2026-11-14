export const mockCategories = [
  {
    id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    name: 'Electronics',
    slug: 'electronics',
    version: 1,
  },
  {
    id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
    name: 'Phones & tablets',
    slug: 'phones-tablets',
    version: 1,
  },
];
export const mockProduct = {
  id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  categoryId: mockCategories[0]!.id,
  name: 'Synthetic wireless headphones',
  description: 'A synthetic catalogue fixture.',
  priceMinor: 2850050,
  currency: 'NGN',
  brand: 'Example Audio',
  colour: 'Green',
  sizeMetadata: 'Standard',
  stock: 5,
  ownerType: 'seller',
};
