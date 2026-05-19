import { useState } from "react";
import { useSetAtom } from "jotai";
import {
  CognitoUserPool,
  CognitoUser,
  AuthenticationDetails,
} from "amazon-cognito-identity-js";
import { authAtom } from "../store";
import styles from "./AuthModal.module.css";

const userPool = new CognitoUserPool({
  UserPoolId: import.meta.env.VITE_USER_POOL_ID ?? "",
  ClientId: import.meta.env.VITE_USER_POOL_CLIENT_ID ?? "",
});

export function AuthModal() {
  const setAuth = useSetAtom(authAtom);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const user = new CognitoUser({ Username: email, Pool: userPool });
    const authDetails = new AuthenticationDetails({
      Username: email,
      Password: password,
    });

    user.authenticateUser(authDetails, {
      onSuccess: (session) => {
        setAuth({
          isAuthenticated: true,
          username: email,
          token: session.getIdToken().getJwtToken(),
        });
        setLoading(false);
      },
      onFailure: (err) => {
        setError(err.message ?? "Login failed");
        setLoading(false);
      },
    });
  };

  return (
    <div className={styles.overlay}>
      <form className={styles.card} onSubmit={handleLogin}>
        <h1 className={styles.title}>Rescue Node</h1>
        <p className={styles.subtitle}>Dashboard Login</p>
        {error && <p className={styles.error}>{error}</p>}
        <input
          className={styles.input}
          type="email"
          placeholder="Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <input
          className={styles.input}
          type="password"
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        <button className={styles.button} type="submit" disabled={loading}>
          {loading ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </div>
  );
}
