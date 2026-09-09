import { useState } from "react";
import { useAuth } from "../lib/auth";
import { Alert } from "../components/ui";
import { Icon } from "../components/Icon";

/**
 * Fundo animado do ecrã de entrada.
 *
 * São círculos em movimento lento e um traçado que percorre uma rota — uma
 * alusão discreta ao percurso de um táxi, sem nada que pisque ou distraia de
 * quem está a escrever a senha. Tudo em SVG e CSS: sem biblioteca de animação e
 * sem custo de arranque.
 *
 * A animação respeita `prefers-reduced-motion` (ver `styles.css`): quem tem essa
 * preferência ativa vê a mesma composição, parada.
 */
function LoginBackdrop() {
  return (
    <div className="login-backdrop" aria-hidden="true">
      <span className="orb orb-1" />
      <span className="orb orb-2" />
      <span className="orb orb-3" />
      <svg className="login-route" viewBox="0 0 600 400" preserveAspectRatio="none">
        <path
          className="route-line"
          d="M-20 320 C 120 300, 160 180, 300 190 S 480 120, 620 60"
          fill="none"
          stroke="rgba(255,255,255,0.35)"
          strokeWidth="2"
          strokeDasharray="8 10"
        />
        <path
          className="route-progress"
          d="M-20 320 C 120 300, 160 180, 300 190 S 480 120, 620 60"
          fill="none"
          stroke="rgba(255,255,255,0.85)"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}

/**
 * Ecrã de entrada do painel.
 *
 * A verificação de perfil NÃO acontece aqui: quem decide é o `AuthProvider`,
 * que lê `users/{uid}.tipo` depois da autenticação. Uma conta de passageiro
 * consegue autenticar-se no Firebase, mas fica no estado `forbidden` e vê o
 * aviso de acesso restrito em vez do painel.
 */
export function Login() {
  const { login, resetPassword } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      await login(email, password);
    } catch (err: any) {
      setError(err.message);
      setBusy(false);
    }
  }

  async function onReset() {
    if (!email.trim()) {
      setError("Escreve primeiro o teu e-mail para receberes o link de recuperação.");
      return;
    }
    setError(null);
    try {
      await resetPassword(email);
      setInfo(`Enviámos um link de recuperação para ${email.trim()}.`);
    } catch (err: any) {
      setError(err.message);
    }
  }

  return (
    <div className="login-screen">
      <LoginBackdrop />

      <div className="login-panel">
        <aside className="login-pitch">
          <img src="./logo-taxiviana.png" alt="Taxi Viana" className="login-logo-full" />
          <h2>Central de administração</h2>
          <p>Gere a frota, a tripulação e a operação diária do táxi de lotação de Viana.</p>

          <ul className="login-points">
            <li>
              <Icon name="users" size={17} />
              <span>Contas, perfis e validação de registos</span>
            </li>
            <li>
              <Icon name="van" size={17} />
              <span>Frota, rotas e escalas de serviço</span>
            </li>
            <li>
              <Icon name="live" size={17} />
              <span>Operação e receita em tempo real</span>
            </li>
          </ul>
        </aside>

        <form className="login-card" onSubmit={onSubmit}>
          <img src="./mark-taxiviana.png" alt="" className="login-mark" />
          <h1>Entrar no painel</h1>
          <p className="muted login-sub">
            Acesso reservado a contas com perfil <strong>gestor</strong>.
          </p>

          {error && <Alert kind="error">{error}</Alert>}
          {info && <Alert kind="success">{info}</Alert>}

          <div className="field">
            <label htmlFor="login-email">E-mail</label>
            <div className="input-icon">
              <Icon name="mail" size={16} />
              <input
                id="login-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@taxiviana.com"
                autoComplete="username"
                required
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor="login-password">Senha</label>
            <div className="input-icon">
              <Icon name="lock" size={16} />
              <input
                id="login-password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Palavra-passe"
                autoComplete="current-password"
                required
              />
              <button
                type="button"
                className="input-action"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                title={showPassword ? "Ocultar senha" : "Mostrar senha"}
              >
                <Icon name="eye" size={16} />
              </button>
            </div>
          </div>

          <button className="btn login-submit" type="submit" disabled={busy}>
            {busy ? (
              <>
                <span className="spinner-inline" />
                A entrar…
              </>
            ) : (
              <>
                Entrar
                <Icon name="logout" size={16} />
              </>
            )}
          </button>

          <button type="button" className="btn ghost sm login-reset" onClick={onReset}>
            Esqueci-me da senha
          </button>

          <div className="login-foot">
            <Icon name="shield" size={13} />
            Ligado ao projeto <strong>taxi-viana-v3-novo</strong>
          </div>
        </form>
      </div>
    </div>
  );
}

/** Mostrado a quem se autenticou mas não tem perfil de gestor. */
export function Forbidden({ email, tipo }: { email: string | null; tipo: string }) {
  const { logout } = useAuth();

  return (
    <div className="login-screen">
      <LoginBackdrop />

      <div className="login-panel single">
        <div className="login-card">
          <div className="login-deny">
            <Icon name="ban" size={26} />
          </div>
          <h1>Acesso restrito</h1>
          <p className="muted login-sub">
            A conta <strong>{email}</strong> autenticou-se com sucesso, mas tem o perfil{" "}
            <strong>{tipo}</strong>. Este painel é exclusivo de contas com perfil <strong>gestor</strong>.
          </p>

          <Alert kind="info">
            Para dar acesso a esta conta, um gestor tem de a promover em <strong>Utilizadores</strong>, ou o campo{" "}
            <code>tipo</code> do documento <code>users/{"{uid}"}</code> tem de passar a <code>gestor</code> na
            consola do Firebase.
          </Alert>

          <button className="btn secondary login-submit" onClick={() => logout()}>
            <Icon name="logout" size={16} />
            Terminar sessão
          </button>
        </div>
      </div>
    </div>
  );
}
