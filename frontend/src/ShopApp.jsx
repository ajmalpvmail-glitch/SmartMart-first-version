import { useState } from 'react';
import { getSession } from './api.js';
import Shop from './pages/Shop.jsx';

// Customer website: shop, customer sign in, cart, my orders. Nothing about staff.
export default function ShopApp() {
  const [session, setSession] = useState(() => {
    const s = getSession();
    return s && s.user.role === 'Customer' ? s : null;
  });
  return <Shop session={session} onSession={setSession} />;
}
