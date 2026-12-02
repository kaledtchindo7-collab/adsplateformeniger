import { queryOptions } from '@tanstack/react-query';
import { getPublicCatalog, getMyShop } from './shops.functions';
export const catalogQuery = () => queryOptions({ queryKey: ['public-catalog'], queryFn: () => getPublicCatalog(), staleTime: 30_000 });
export const myShopQuery = () => queryOptions({ queryKey: ['my-shop'], queryFn: () => getMyShop() });
