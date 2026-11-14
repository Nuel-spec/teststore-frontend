import { Link } from 'react-router-dom';
import { basketApi } from './api';
import { useBasketScope } from './scope';
import { Icon } from '../../shared/ui/icon';

export function BasketLink() {
  const scope = useBasketScope();
  const query = basketApi.endpoints.basket.useQueryState(scope);
  const quantity = query.currentData?.items.reduce(
    (sum, item) => sum + item.quantity,
    0,
  );
  return (
    <Link to="/basket" className="basket-link">
      <Icon name="bag" />
      <span>Basket{quantity ? ` (${quantity})` : ''}</span>
    </Link>
  );
}
