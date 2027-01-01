import type { Catalog } from "./es";

export const en: Catalog = {
  common: {
    you: "You",
    and: "and",
    andMore: (count: number) => `and ${count} more`,
  },
  nouns: {
    people: { one: "person", other: "people" },
    expenses: { one: "expense", other: "expenses" },
  },
  expenses: {
    paidByYou: "You paid",
    paidByOne: (who: string) => `${who} paid`,
    paidByMany: (who: string) => `${who} paid`,
    youInList: "You",
    debtToYou: (from: string) => `${from} to you`,
    debtBetween: (from: string, to: string) => `${from} to ${to}`,
    settleYouPay: (to: string) => `You pay ${to}`,
    settleTheyPay: (from: string) => `${from} pays you`,
    extrasEmpty: (count: number) =>
      `Add what someone ordered extra. The rest is split between ${count}.`,
    extrasIntro: (amount: string) => `There is ${amount} in extras.`,
    extrasYouAdded: (amount: string) => `You added ${amount} extra.`,
    extrasAdded: (who: string, amount: string) => `${who} added ${amount} extra.`,
    extrasMissingTotal: (intro: string) => `${intro} The expense total is missing.`,
    extrasRest: (intro: string, rest: string, count: number) =>
      `${intro} The other ${rest} is split between ${count}.`,
    assignedOver: (amount: string) => `You are over by ${amount}.`,
    assignedLeft: (amount: string) => `${amount} is left to assign.`,
    assignedExact: "Matches exactly.",
    assignedEmpty: "Enter how much each person gets.",
    settleOffline: (who: string) =>
      `${who} does not have an account yet. The payment will wait for confirmation until they join the group.`,
    settleGrew: (amount: string) =>
      `The debt grew after the last payment. Record up to ${amount} first, then the rest.`,
    settlePending: (amount: string) => `${amount} is already waiting for confirmation.`,
    payments: (count: number) => {
      if (count === 0) return "Everyone is settled.";
      const words = [
        "",
        "One",
        "Two",
        "Three",
        "Four",
        "Five",
        "Six",
        "Seven",
        "Eight",
        "Nine",
        "Ten",
      ];
      const amount = count <= 10 ? words[count] : String(count);
      return `${amount} ${count === 1 ? "payment" : "payments"} and everyone is settled.`;
    },
  },
  tabs: {
    home: "Home",
    wallet: "Wallet",
    groups: "Groups",
    settings: "Settings",
    unread: (count: number) => `${count} unread`,
  },
  settings: {
    title: "Settings",
    language: "Language",
    theme: "Theme",
    signOut: "Sign out",
    signingOut: "Signing out…",
    signOutError: "We could not sign you out. Try again.",
    languages: { es: "Español", en: "English" },
  },
  themes: {
    system: "Automatic",
    light: "Light",
    dark: "Dark",
  },
  dates: {
    today: "Today",
    yesterday: "Yesterday",
    now: "Now",
    dueToday: "Due today",
    dueTomorrow: "Due tomorrow",
    dueInDays: (days: number) => `Due in ${days} days`,
    dueYesterday: "Due yesterday",
    dueDaysAgo: (days: number) => `Overdue by ${days} days`,
    singleDay: (day: number, month: string) => `${day} ${month}`,
    sameMonth: (from: number, to: number, month: string) => `${from}–${to} ${month}`,
    crossMonth: (fromDay: number, fromMonth: string, toDay: number, toMonth: string) =>
      `${fromDay} ${fromMonth} to ${toDay} ${toMonth}`,
  },
  notifications: {
    friendRequest: (who: string) => `${who} wants to be your friend`,
    friendRequestDetail: "Tap to answer",
    friendAccepted: (who: string) => `${who} accepted your friend request`,
    memberJoined: (who: string, group: string) => `${who} joined ${group}`,
    paymentConfirmed: (who: string, amount: string) => `${who} confirmed your ${amount} payment`,
    paymentDisputed: (who: string, amount: string) =>
      `${who} says your ${amount} payment did not arrive`,
    disputeReason: (reason: string) => `Reason: ${reason}`,
    settlementRequest: (who: string, amount: string) => `${who} reminds you that you owe ${amount}`,
    expenseAdded: (who: string, amount: string) => `${who}: ${amount}`,
    newPeriod: (group: string) => `New billing period in ${group}`,
  },
  errors: {
    api: {
      inviteNotFound: "That code does not exist or has expired.",
      alreadyMember: "You are already part of this group.",
      nameTaken: "That name is no longer available. Pick another one or join without picking one.",
      notFound: "This no longer exists or you no longer have access.",
      paymentExceeds:
        "That amount is more than what is left to pay, counting payments waiting for confirmation.",
      paymentAnswered: "That payment has already been answered.",
      requestAnswered: "That request has already been answered.",
      regenerateAdminsOnly: "Only a group admin can generate another code.",
      forbidden: "You do not have permission to do this.",
      notMember: "You are no longer part of this group.",
      groupNotFound: "This group no longer exists.",
    },
    auth: {
      invalidCredentials: "The email or password do not match.",
      invalidEmail: "Check the email: it does not look valid.",
      userExists: "There is already an account with that email.",
      passwordShort: "The password needs at least 8 characters.",
      passwordLong: "The password is too long.",
      offline: "We could not connect. Try again.",
      generic: "Something failed on our side. Try again in a moment.",
    },
  },
};
