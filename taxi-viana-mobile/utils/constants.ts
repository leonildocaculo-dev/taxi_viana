import { Platform } from "react-native";

export const COLORS = {
  // Identidade visual retirada do próprio logótipo (azul e branco).
  // Os dois azuis abaixo foram amostrados do ficheiro Logo_TaxiViana.png.
  primary: "#1650D0",        // Azul Taxi Viana (marca)
  primaryDark: "#0F3AA4",    // Azul profundo (cabeçalhos e barra lateral)
  primaryLight: "#4B7BE5",   // Azul claro (estados e realces)
  accent: "#9CC0FF",         // Azul suave — legível sobre o azul profundo
  accentLight: "#E8F0FE",    // Azul muito claro para fundos de destaque

  // Neutrais & superfícies (base branca)
  white: "#FFFFFF",
  black: "#0F1B33",
  background: "#F5F8FF",     // Branco levemente azulado
  cardBg: "#FFFFFF",
  surface: "#EEF3FD",        // Superfície azul-clara
  border: "#D9E2F5",
  borderFocus: "#1650D0",

  // Tipografia & contraste
  textPrimary: "#0F1B33",    // Azul-tinta quase preto
  textSecondary: "#52627E",
  textMuted: "#8A98B0",

  // Estados & badges — mantêm cor semântica própria para continuarem
  // a distinguir-se à primeira vista (sucesso, aviso, perigo).
  success: "#0E9F6E",
  successBg: "#E3F7EF",
  warning: "#D97706",
  warningBg: "#FEF3E2",
  danger: "#DC2626",
  dangerBg: "#FEECEC",
  info: "#1650D0",
  infoBg: "#E8F0FE",
};

export const SHADOWS = {
  small: Platform.select({
    web: { boxShadow: "0px 2px 6px rgba(15,27,51,0.08)" } as any,
    default: {
      shadowColor: "#0F1B33",
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.06,
      shadowRadius: 6,
      elevation: 2,
    },
  }),
  medium: Platform.select({
    web: { boxShadow: "0px 6px 16px rgba(22,80,208,0.14)" } as any,
    default: {
      shadowColor: "#1650D0",
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.12,
      shadowRadius: 16,
      elevation: 6,
    },
  }),
  large: Platform.select({
    web: { boxShadow: "0px 12px 28px rgba(15,27,51,0.16)" } as any,
    default: {
      shadowColor: "#0F1B33",
      shadowOffset: { width: 0, height: 12 },
      shadowOpacity: 0.15,
      shadowRadius: 28,
      elevation: 10,
    },
  }),
};

export const GPS_INTERVAL = 15000;

/** Rota inicial de cada perfil. Usada pelo RBAC dos layouts e pelo redirecionamento pós-login. */
export const HOME_ROUTE_BY_ROLE: Record<string, string> = {
  gestor: "/(gestor)/dashboard",
  motorista: "/(motorista)/dashboard",
  cobrador: "/(cobrador)/dashboard",
  passageiro: "/(passenger)/home",
};

export const getHomeRoute = (tipo?: string | null) =>
  HOME_ROUTE_BY_ROLE[tipo || ""] || "/login";
