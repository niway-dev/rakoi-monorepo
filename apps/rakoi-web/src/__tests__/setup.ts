import "@testing-library/jest-dom/vitest";
import { afterEach, vi } from "vitest";
import { cleanup } from "@testing-library/react";
import en from "../../../../packages/i18n/messages/en.json";

// Mock @rakoi/i18n so components using useTranslations work without a provider.
// The key map converts dot-notation i18n keys to readable English so existing
// regex queries in tests (e.g. /sign in/i, /Open group/i) still match.
// Values may contain {param} placeholders — the mock substitutes them from the
// params argument so interpolated strings render correctly in test assertions.
const I18N_KEY_MAP: Record<string, string> = {
  // shell (app shell sidebar)
  "shell.account": "Account menu",
  "shell.toasts": "Notifications",
  "shell.navigation": "Main",
  "shell.openMenu": "Open menu",
  "shell.closeMenu": "Close menu",
  "shell.menuTitle": "Menu",
  "shell.add": "Add",
  "shell.addWalletEntry": "Entry in my wallet",
  "shell.addGroupExpense": "Expense in {name}",
  "shell.inbox": "Inbox",
  "shell.unread": "{count} unread",
  "shell.myWallet": "My wallet",
  "shell.groups": "Groups",
  "shell.searchGroups": "Search groups",
  "shell.searchPlaceholder": "Group name",
  "shell.newGroup": "New group",
  "shell.joinGroup": "Join with a code",
  "shell.owed": "You're owed",
  "shell.owe": "You owe",
  "shell.settled": "Settled",
  "shell.pinned": "Pinned",
  "shell.groupOptions": "Options for {name}",
  "shell.pin": "Pin group",
  "shell.unpin": "Unpin group",
  "shell.noGroups": "No groups yet",
  "shell.noMatches": "No group matches",
  "shell.loadingGroups": "Loading groups...",
  "shell.groupsFailed": "Failed to load groups.",
  "shell.retry": "Try again",
  "shell.friendRequests": "Requests",
  "shell.language": "Language",
  "shell.languageName.en": "English",
  "shell.languageName.es": "Español",
  "shell.friendsDescription": "Find people and answer their requests.",
  "shell.friendsViews": "Friends views",
  "shell.joinTitle": "Join a group",
  "shell.joinDescription": "Enter the invite code shared by a group member.",
  "shell.joinCode": "Invite code",
  "shell.joinPlaceholder": "e.g., ABC12345",
  "shell.joinSubmit": "Join",
  "shell.joining": "Joining...",
  "shell.joined": 'Joined "{name}"',
  "shell.joinFailed": "Failed to join group",
  "shell.pickTitle": "Pick a group",
  "shell.pickDescription": "Choose a group on the side to see its expenses and balances.",
  "shell.emptyTitle": "You're not in a group yet",
  "shell.emptyDescription": "Create one, or join with an invite code.",
  // nav
  wallet: "Wallet",
  splits: "Splits",
  myAccount: "My Account",
  friends: "Friends",
  lightMode: "Light mode",
  darkMode: "Dark mode",
  signOut: "Sign Out",
  signIn: "Sign In",
  // auth
  signUp: "Sign Up",
  welcomeBack: "Welcome Back",
  email: "Email",
  password: "Password",
  submitting: "Submitting...",
  needAccount: "Need an account?",
  signInSuccess: "Sign in successful",
  createAccount: "Create Account",
  name: "Name",
  alreadyHaveAccount: "Already have an account?",
  signUpSuccess: "Sign up successful",
  "validation.invalidEmail": "Invalid email address",
  "validation.passwordMin": "Password must be at least 8 characters",
  "validation.nameMin": "Name must be at least 2 characters",
  // common
  confirm: "Confirm",
  cancel: "Cancel",
  close: "Close",
  save: "Save",
  delete: "Delete",
  deleting: "Deleting...",
  saving: "Saving...",
  edit: "Edit",
  loadingEllipsis: "Loading…",
  // groups.createDialog
  "createDialog.title": "Create Group",
  "createDialog.description": "Create a new expense group to share costs with friends.",
  "createDialog.nameLabel": "Name",
  "createDialog.namePlaceholder": "e.g., Trip to Cusco",
  "createDialog.descLabel": "Description (optional)",
  "createDialog.descPlaceholder": "What's this group for?",
  "createDialog.creating": "Creating...",
  "createDialog.create": "Create",
  "createDialog.createTrigger": "Create group",
  "createDialog.failed": "Failed to create group",
  // groups.search
  "search.placeholder": "Search groups...",
  // groups.sidebarHeader
  "sidebarHeader.myGroups": "My groups",
  "sidebarHeader.active": "{count} active",
  "sidebarHeader.startNew": "Start a new group",
  "sidebarHeader.startSubtitle": "Split a trip, dinner, or rent",
  "sidebarHeader.join": "Join",
  "sidebarHeader.joinTitle": "Join with invite code",
  // groups.previewHeader
  "previewHeader.backToGroups": "Back to groups",
  "previewHeader.pinGroup": "Pin group",
  "previewHeader.unpinGroup": "Unpin group",
  "previewHeader.groupSettings": "Group settings",
  "previewHeader.openGroup": "Open group",
  "previewHeader.stats": "{members} members · {expenses} expenses · {total} total",
  // groups.previewEmpty
  "previewEmpty.title": "Select a group to see balance",
  "previewEmpty.desc":
    "Pick any group from the list on the left to preview its balance, members, and recent activity.",
  // groups.activity
  "activity.title": "Recent Activity",
  "activity.noActivity": "No activity yet",
  "activity.expenseYouAdded": "You added ''{description}''",
  "activity.expensePaid": "{payer} paid ''{description}''",
  "activity.expenseMultiple": "Multiple paid ''{description}''",
  "activity.settlementYouSettled": "You settled with {creditor}",
  "activity.settlementSettledWithYou": "{debtor} settled with you",
  "activity.settlementThirdParty": "{debtor} settled with {creditor}",
  // notifications
  unreadCount: "{count} unread",
  noUnread: "No unread notifications",
  markRead: "Mark as read",
  seeAll: "See all notifications",
  // groups
  groupLabel: "Group",
  // expenses.matrix
  "matrix.title": "Expenses",
  "matrix.noExpenses": "No expenses yet. Add your first one!",
  "matrix.expensePersonHeader": "Expense ↓ / Person →",
  "matrix.total": "Total",
  "matrix.columnSum": "Column sum (= share)",
  "matrix.paidBy": "paid by",
  "matrix.splitEven": "even",
  "matrix.splitByAmount": "by amount",
  "matrix.splitSharedExtras": "shared + extras",
  "matrix.viewingHint": "Viewing · click any column to switch",
  "matrix.viewing": "Viewing",
  "matrix.yourBreakdown": "Your breakdown",
  "matrix.memberBreakdown": "{name}'s breakdown",
  "matrix.paid": "Paid",
  "matrix.share": "Share",
  "matrix.net": "Net",
  "matrix.owes": "Owes",
  "matrix.yourBalance": "// Your balance — derived from the column",
  "matrix.memberBalance": "// {name}'s balance — derived from the column",
  "matrix.shareEquals": "share =",
  "matrix.netPaid": "net = paid",
  "matrix.legend": "Legend",
  "matrix.legendInSplit": "in split, owes nothing",
  "matrix.legendNotIn": "not in this expense",
  "matrix.legendPaid": "paid this expense",
  // settlements
  whoOwesWho: "Who owes who?",
  detailedButton: "Detailed ({count})",
  detailedBreakdown: "Detailed breakdown",
  pays: "pays",
  ofAmount: "of {amount}",
  awaitingConfirmation: "⏳ Awaiting confirmation from {name}",
  coversDebt: "Covers your debt with:",
  coversDebts: "Covers your debts with:",
  consolidationHint:
    "💡 Instead of paying {creditor} directly, paying {consolidated} settles the same debt — fewer transfers for the group.",
  consolidationHintMultiple:
    "💡 Instead of {count} separate payments, paying {name} {amount} covers all of this in one transfer.",
  "chain.consumedInExpense": "{name} consumed shares in {count} expense",
  "chain.consumedInExpenses": "{name} consumed shares in {count} expenses",
  "chain.andPaidForShare": "and paid for {count} share that {creditor} consumed",
  "chain.andPaidForShares": "and paid for {count} shares that {creditor} consumed",
  "chain.sum": "Sum",
  "chain.rowSubtitle": "total {total} · paid by {payer}",
  "chain.memberShare": "{name}'s share",
  "chain.memberConsumed": "{name} consumed",
  // wallet — i18n gap batch D
  filterIn: "In",
  filterOut: "Out",
  prevMonth: "Previous month",
  nextMonth: "Next month",
  amountUpdated: "Amount updated for this month",
  amountUpdateFailed: "Failed to update amount",
  deleteEntryTitle: "Delete entry?",
  deleteEntryDesc: "This action can't be undone.",
  pause: "Pause",
  activate: "Activate",
  dueOrdinalEveryMonth: "Due {ordinal} of every month",
  addIncomeAction: "↘ Income",
  addExpenseAction: "↗ Expense",
  // wallet.categories
  "categories.salary": "Salary",
  "categories.freelance": "Freelance",
  "categories.incomeOther": "Other income",
  "categories.food": "Food",
  "categories.transport": "Transport",
  "categories.entertainment": "Entertainment",
  "categories.health": "Health",
  "categories.housing": "Housing",
  "categories.utilities": "Utilities",
  "categories.services": "Services",
  "categories.expenseOther": "Other expense",
  "categories.groupExpense": "Group expense",
  // groups (sidebar + preview members)
  noSearchResults: "No groups match your search.",
  members: "Members",
  pinFailed: "Failed to pin group",
  filterAll: "All",
  filterPinned: "📌 Pinned",
  filterYouOwe: "You Owe",
  filterOwedToYou: "Owed to You",
  // common
  you: "You",
};

function interpolate(template: string, params?: Record<string, string>): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (_, key) => params[key] ?? `{${key}}`);
}

// The public screens' namespace reads the real English messages, so a missing
// key fails a test instead of rendering as a made-up label.
const publicPages = (en as Record<string, unknown>).publicPages as
  | Record<string, string>
  | undefined;

function publicPagesMessage(key: string): string {
  const message = publicPages?.[key];
  if (message === undefined) throw new Error(`publicPages.${key} is not in en.json`);
  return message;
}

// One spy for the whole file, so a test can assert on a language change.
const setLocale = vi.fn();

vi.mock("@rakoi/i18n", () => ({
  useTranslations: (ns: string) => (key: string, params?: Record<string, string>) =>
    interpolate(
      ns === "publicPages" ? publicPagesMessage(key) : (I18N_KEY_MAP[key] ?? key),
      params,
    ),
  useLocale: () => ({ locale: "en", setLocale }),
  AVAILABLE_LOCALES: ["en", "es"],
  I18nProvider: ({ children }: { children: unknown }) => children,
}));

vi.mock("@tanstack/react-start", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-start")>();
  return {
    ...actual,
    createIsomorphicFn: () => {
      let clientImpl: (() => unknown) | undefined;
      let serverImpl: (() => unknown) | undefined;
      const fn = (() => {
        const impl = typeof window !== "undefined" ? clientImpl : serverImpl;
        return impl?.();
      }) as (() => unknown) & {
        client: (impl: () => unknown) => typeof fn;
        server: (impl: () => unknown) => typeof fn;
      };
      fn.client = (impl) => {
        clientImpl = impl;
        return fn;
      };
      fn.server = (impl) => {
        serverImpl = impl;
        return fn;
      };
      return fn;
    },
  };
});

vi.mock("@tanstack/react-start/server", () => ({
  getRequestHeaders: () => new Headers(),
  getRequestUrl: () => new URL("http://localhost:3001"),
}));

vi.mock("@/lib/api-fetch", () => ({
  apiFetch: (req: Request) => globalThis.fetch(req),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.useRealTimers();
});
