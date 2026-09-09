/**
 * Sinalizador de "auto-registo em curso".
 *
 * Durante o registo de uma conta nova, o `AuthContext` NÃO pode reagir ao
 * documento do utilizador: se vir `status: pendente_aprovacao` e terminar a
 * sessão nesse instante, o cliente Firestore é desligado e a escrita que ainda
 * está a caminho do servidor é descartada — a conta fica criada no
 * Authentication mas sem perfil no Firestore.
 *
 * O ecrã de registo liga este sinalizador antes de criar a conta e desliga-o
 * depois de a escrita estar confirmada pelo servidor.
 */
let registoEmCurso = false;

export function iniciarAutoRegisto(): void {
  registoEmCurso = true;
}

export function terminarAutoRegisto(): void {
  registoEmCurso = false;
}

export function estaEmAutoRegisto(): boolean {
  return registoEmCurso;
}
