/** Spanish copy: the source catalog every other language must match. */
export const es = {
  common: {
    you: "Tú",
    and: "y",
    andMore: (count: number) => `y ${count} más`,
  },
  nouns: {
    people: { one: "persona", other: "personas" },
    expenses: { one: "gasto", other: "gastos" },
  },
  expenses: {
    paidByYou: "Pagaste tú",
    paidByOne: (who: string) => `Pagó ${who}`,
    paidByMany: (who: string) => `Pagaron ${who}`,
    youInList: "tú",
    debtToYou: (from: string) => `${from} a ti`,
    debtBetween: (from: string, to: string) => `${from} a ${to}`,
    settleYouPay: (to: string) => `Le pagas a ${to}`,
    settleTheyPay: (from: string) => `${from} te paga`,
    extrasEmpty: (count: number) =>
      `Suma lo que alguien pidió de más. El resto se divide entre ${count}.`,
    extrasIntro: (amount: string) => `Hay ${amount} en extras.`,
    extrasYouAdded: (amount: string) => `Pediste ${amount} más.`,
    extrasAdded: (who: string, amount: string) => `${who} pidió ${amount} más.`,
    extrasMissingTotal: (intro: string) => `${intro} Falta el total del gasto.`,
    extrasRest: (intro: string, rest: string, count: number) =>
      `${intro} Los otros ${rest} van entre ${count}.`,
    assignedOver: (amount: string) => `Te pasaste por ${amount}.`,
    assignedLeft: (amount: string) => `Faltan ${amount} por asignar.`,
    assignedExact: "Cuadra exacto.",
    assignedEmpty: "Escribe cuánto le toca a cada uno.",
    settleOffline: (who: string) =>
      `${who} todavía no tiene cuenta. El pago quedará por confirmar hasta que entre al grupo.`,
    settleGrew: (amount: string) =>
      `La deuda creció después del último pago. Registra primero hasta ${amount} y luego el resto.`,
    settlePending: (amount: string) => `${amount} ya esperan confirmación.`,
    payments: (count: number) => {
      if (count === 0) return "Todos están a mano.";
      const words = [
        "",
        "Un",
        "Dos",
        "Tres",
        "Cuatro",
        "Cinco",
        "Seis",
        "Siete",
        "Ocho",
        "Nueve",
        "Diez",
      ];
      const amount = count <= 10 ? words[count] : String(count);
      return `${amount} ${count === 1 ? "pago" : "pagos"} y quedan a mano.`;
    },
  },
  tabs: {
    home: "Inicio",
    wallet: "Billetera",
    groups: "Grupos",
    settings: "Ajustes",
    unread: (count: number) => `${count} sin leer`,
  },
  settings: {
    title: "Ajustes",
    language: "Idioma",
    theme: "Tema",
    signOut: "Cerrar sesión",
    signingOut: "Cerrando sesión…",
    signOutError: "No pudimos cerrar tu sesión. Inténtalo otra vez.",
    languages: { es: "Español", en: "English" },
  },
  themes: {
    system: "Automático",
    light: "Claro",
    dark: "Oscuro",
  },
  dates: {
    today: "Hoy",
    yesterday: "Ayer",
    now: "Ahora",
    dueToday: "Vence hoy",
    dueTomorrow: "Vence mañana",
    dueInDays: (days: number) => `Vence en ${days} días`,
    dueYesterday: "Venció ayer",
    dueDaysAgo: (days: number) => `Venció hace ${days} días`,
    singleDay: (day: number, month: string) => `${day} de ${month}`,
    sameMonth: (from: number, to: number, month: string) => `${from} al ${to} de ${month}`,
    crossMonth: (fromDay: number, fromMonth: string, toDay: number, toMonth: string) =>
      `${fromDay} de ${fromMonth} al ${toDay} de ${toMonth}`,
  },
  notifications: {
    friendRequest: (who: string) => `${who} quiere agregarte`,
    friendRequestDetail: "Toca para responder",
    friendAccepted: (who: string) => `${who} aceptó tu solicitud`,
    memberJoined: (who: string, group: string) => `${who} se unió a ${group}`,
    paymentConfirmed: (who: string, amount: string) => `${who} confirmó tu pago de ${amount}`,
    paymentDisputed: (who: string, amount: string) => `A ${who} no le llegó tu pago de ${amount}`,
    disputeReason: (reason: string) => `Motivo: ${reason}`,
    settlementRequest: (who: string, amount: string) => `${who} te recuerda que debes ${amount}`,
    expenseAdded: (who: string, amount: string) => `${who}: ${amount}`,
    newPeriod: (group: string) => `Nuevo periodo en ${group}`,
  },
  errors: {
    api: {
      inviteNotFound: "Ese código no existe o ya venció.",
      alreadyMember: "Ya eres parte de este grupo.",
      nameTaken: "Ese nombre ya no está disponible. Elige otro o únete sin elegir.",
      notFound: "Esto ya no existe o ya no tienes acceso.",
      paymentExceeds: "Ese monto supera lo que falta pagar, contando los pagos por confirmar.",
      paymentAnswered: "Ese pago ya fue respondido.",
      requestAnswered: "Esa solicitud ya fue respondida.",
      regenerateAdminsOnly: "Solo un admin del grupo puede generar otro código.",
      forbidden: "No tienes permiso para hacer esto.",
      notMember: "Ya no eres parte de este grupo.",
      groupNotFound: "Este grupo ya no existe.",
    },
    auth: {
      invalidCredentials: "El correo o la contraseña no coinciden.",
      invalidEmail: "Revisa el correo: no parece válido.",
      userExists: "Ya hay una cuenta con ese correo.",
      passwordShort: "La contraseña necesita al menos 8 caracteres.",
      passwordLong: "La contraseña es demasiado larga.",
      offline: "No pudimos conectarnos. Inténtalo otra vez.",
      generic: "Algo falló de nuestro lado. Inténtalo en un momento.",
    },
  },
};

export type Catalog = typeof es;
