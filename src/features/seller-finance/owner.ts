import { useSession } from '../auth';
import { sellerAccessApi } from '../seller-access';
export function useFinanceOwner() {
  const { user } = useSession();
  const access = sellerAccessApi.useSellerCapabilitiesQuery();
  return user &&
    access.currentData?.canSell &&
    access.currentData.status === 'approved'
    ? { scope: user.id, sellerId: access.currentData.sellerId }
    : undefined;
}
