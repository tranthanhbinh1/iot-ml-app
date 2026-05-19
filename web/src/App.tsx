import { useAtom } from "jotai";
import { authAtom } from "./store";
import { AuthModal } from "./auth/AuthModal";
import { Dashboard } from "./components/Dashboard";

export default function App() {
  const [auth] = useAtom(authAtom);

  if (!auth.isAuthenticated) {
    return <AuthModal />;
  }

  return <Dashboard />;
}
