import { useEffect, useState } from 'react';
import AdminPanel from './AdminPanel';
import RegisterForm from './RegisterForm';
import SingingLiveDisplay from './SingingLiveDisplay';
import VotePage from './VotePage';

type AppRoute = 'display' | 'admin' | 'judge' | 'register' | 'vote';

function getRoute(): AppRoute {
  if (typeof window === 'undefined') return 'display';
  const path = window.location.pathname.toLowerCase();
  const hash = window.location.hash.toLowerCase();
  if (path.endsWith('/register') || hash.startsWith('#/register')) return 'register';
  if (path.endsWith('/vote') || hash.startsWith('#/vote')) return 'vote';
  if (path.endsWith('/judge') || hash.startsWith('#/judge')) return 'judge';
  if (path.endsWith('/admin') || hash.startsWith('#/admin')) return 'admin';
  return 'display';
}

export function App() {
  const [route, setRoute] = useState<AppRoute>(getRoute);

  useEffect(() => {
    const onNav = () => setRoute(getRoute());
    window.addEventListener('popstate', onNav);
    window.addEventListener('hashchange', onNav);
    return () => {
      window.removeEventListener('popstate', onNav);
      window.removeEventListener('hashchange', onNav);
    };
  }, []);

  if (route === 'register') return <RegisterForm />;
  if (route === 'vote') return <VotePage />;
  if (route === 'judge') return <AdminPanel defaultRole="judge" lockRole />;
  if (route === 'admin') return <AdminPanel defaultRole="admin" lockRole />;

  return <SingingLiveDisplay />;
}

export default App;
