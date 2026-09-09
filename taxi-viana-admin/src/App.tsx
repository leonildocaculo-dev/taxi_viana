import { HashRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider, useAuth } from "./lib/auth";
import { DataProvider } from "./lib/store";
import { ToastProvider } from "./components/ui";
import { Layout } from "./components/Layout";
import { Forbidden, Login } from "./pages/Login";
import { Dashboard } from "./pages/Dashboard";
import { Users } from "./pages/Users";
import { Approvals } from "./pages/Approvals";
import { LiveOps } from "./pages/LiveOps";
import { Reports } from "./pages/Reports";
import { CollectionPage } from "./pages/CollectionPage";

/**
 * Encaminhamento por hash (`#/utilizadores`).
 *
 * O painel é servido como ficheiros estáticos (Apache do XAMPP, Firebase
 * Hosting ou uma pasta qualquer). Com rotas normais, recarregar `/utilizadores`
 * daria 404 porque não existe esse ficheiro no servidor. O hash mantém tudo do
 * lado do cliente e funciona em qualquer alojamento, sem configuração.
 */
export function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <HashRouter>
          <Gate />
        </HashRouter>
      </ToastProvider>
    </AuthProvider>
  );
}

function Gate() {
  const { state } = useAuth();

  if (state.status === "loading") {
    return (
      <div className="loading-screen">
        <div className="spinner" />
        <div>A verificar a sessão…</div>
      </div>
    );
  }

  if (state.status === "signed_out") return <Login />;
  if (state.status === "forbidden") return <Forbidden email={state.email} tipo={state.tipo} />;

  // O store das coleções vive dentro da área autenticada: antes de haver sessão,
  // qualquer subscrição ao Firestore seria recusada pelas regras.
  return (
    <DataProvider uid={state.user.uid}>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Dashboard />} />
          <Route path="utilizadores" element={<Users />} />
          <Route path="aprovacoes" element={<Approvals />} />
          <Route path="tempo-real" element={<LiveOps />} />
          <Route path="relatorios" element={<Reports />} />
          <Route path="dados/:slug" element={<CollectionPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </DataProvider>
  );
}
