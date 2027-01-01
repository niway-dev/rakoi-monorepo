import { useState, type FormEvent } from "react";
import * as stylex from "@stylexjs/stylex";
import { useMutation } from "@tanstack/react-query";
import { X } from "lucide-react";
import { useLocale, useTranslations } from "@rakoi/i18n";
import type { BalancesData, GroupMember } from "@rakoi/api-contract";
import { text } from "@rakoi/web-ui/lib/rakoi-text.stylex";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Button,
  Input,
  Label,
  toast,
} from "@rakoi/web-ui/v2";
import { useGroupRefresh } from "@/hooks/use-group-refresh";
import { captureException } from "@/lib/analytics";
import { api } from "@/lib/api-client";
import { InitialsAvatar } from "../../primitives/initials-avatar";
import { dialogStyles } from "../../shell/dialog-styles";
import { formatShellMoney } from "../../shell/money";
import { sheetStyles } from "./styles";

const styles = stylex.create({
  add: {
    display: "flex",
    flexDirection: "column",
    gap: 6,
    paddingBlockStart: 12,
  },
  addRow: {
    display: "flex",
    gap: 12,
  },
  addInput: {
    flex: 1,
    minWidth: 0,
  },
  warning: {
    fontSize: 14,
    margin: 0,
  },
});

/** Everyone in the order shown: the current member, then the others by name. */
function inOrder(members: GroupMember[], currentMemberId: string, locale: string) {
  return [...members].sort((a, b) => {
    if (a.id === currentMemberId) return -1;
    if (b.id === currentMemberId) return 1;
    return a.displayName.localeCompare(b.displayName, locale) || a.id.localeCompare(b.id);
  });
}

/** Everyone who appears in an expense or a settlement. */
function membersWithHistory(data: BalancesData): Set<string> {
  return new Set([
    ...data.expenses.flatMap((e) => [...e.paidBy, ...e.splits].map((part) => part.memberId)),
    ...data.settlements.flatMap((s) => [s.debtorId, s.creditorId]),
  ]);
}

type PeopleSectionProps = {
  groupId: string;
  members: GroupMember[];
  currentMemberId: string;
  isAdmin: boolean;
  /** Absent until the balances load, and when they fail to. */
  data: BalancesData | undefined;
};

export function PeopleSection({
  groupId,
  members,
  currentMemberId,
  isAdmin,
  data,
}: PeopleSectionProps) {
  const t = useTranslations("peopleSettings");
  const { locale } = useLocale();
  // Kept apart from `open` so the dialog keeps its words while it closes.
  const [removing, setRemoving] = useState<GroupMember | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  // The server lets an admin remove anyone else, and anyone else remove only
  // someone without an account who has no history.
  const history = data ? membersWithHistory(data) : null;
  const canRemove = (member: GroupMember) =>
    member.id !== currentMemberId &&
    (isAdmin || (member.userId === null && history !== null && !history.has(member.id)));

  const secondary = (member: GroupMember) => {
    const who =
      member.id === currentMemberId
        ? t("you")
        : member.userId === null
          ? t("noAccount")
          : member.email;
    return [who, member.role === "admin" ? t("admin") : null].filter(Boolean).join(" · ");
  };

  return (
    <section {...stylex.props(sheetStyles.section)} aria-labelledby="people-heading">
      <h2 id="people-heading" {...stylex.props(text.title, sheetStyles.heading)}>
        {t("people")}
      </h2>
      <ul {...stylex.props(sheetStyles.list)}>
        {inOrder(members, currentMemberId, locale).map((member) => (
          <li key={member.id} {...stylex.props(sheetStyles.row)}>
            <InitialsAvatar name={member.displayName} />
            <div {...stylex.props(sheetStyles.text)}>
              <span {...stylex.props(sheetStyles.name)}>{member.displayName}</span>
              <span {...stylex.props(sheetStyles.secondary)}>{secondary(member)}</span>
            </div>
            {canRemove(member) && (
              <Button
                variant="ghost"
                size="icon"
                style={sheetStyles.iconButton}
                aria-label={t("removeNamed", { name: member.displayName })}
                onClick={() => {
                  setRemoving(member);
                  setConfirmOpen(true);
                }}
              >
                <X size={18} aria-hidden="true" />
              </Button>
            )}
          </li>
        ))}
      </ul>
      <AddPerson groupId={groupId} />
      {removing && (
        <RemoveDialog
          groupId={groupId}
          member={removing}
          balances={data?.balancesByCurrency?.filter((b) => b.memberId === removing.id) ?? []}
          open={confirmOpen}
          onOpenChange={setConfirmOpen}
        />
      )}
    </section>
  );
}

function AddPerson({ groupId }: { groupId: string }) {
  const t = useTranslations("peopleSettings");
  const refresh = useGroupRefresh();
  const [name, setName] = useState("");

  const add = useMutation({
    mutationFn: async (displayName: string) => {
      const result = await api.groups.addOfflineMember({ groupId, displayName });
      if (result.error) throw new Error(result.error.message);
      return result.data;
    },
    onSuccess: (_data, displayName) => {
      setName("");
      toast.success(t("added", { name: displayName }));
      return refresh();
    },
    onError: (error) => {
      captureException(error, { source: "add_offline_member" });
      toast.error(t("addFailed"));
    },
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const displayName = name.trim();
    if (displayName && !add.isPending) add.mutate(displayName);
  };

  return (
    <form {...stylex.props(styles.add)} onSubmit={submit}>
      <Label htmlFor="add-member-name" style={sheetStyles.label}>
        {t("addLabel")}
      </Label>
      <div {...stylex.props(styles.addRow)}>
        <Input
          id="add-member-name"
          data-testid="add-member-name"
          value={name}
          maxLength={80}
          autoComplete="off"
          placeholder={t("addPlaceholder")}
          style={[sheetStyles.input, styles.addInput]}
          onChange={(event) => setName(event.target.value)}
        />
        <Button
          type="submit"
          variant="default"
          style={sheetStyles.button}
          data-testid="add-member-submit"
          disabled={!name.trim() || add.isPending}
        >
          {t("add")}
        </Button>
      </div>
    </form>
  );
}

function RemoveDialog({
  groupId,
  member,
  balances,
  open,
  onOpenChange,
}: {
  groupId: string;
  member: GroupMember;
  /** The member's balance, one per currency. */
  balances: ReadonlyArray<{ currency: string; amountMinor: number }>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations("peopleSettings");
  const tCommon = useTranslations("common");
  const { locale } = useLocale();
  const refresh = useGroupRefresh();
  const name = member.displayName;

  const remove = useMutation({
    // The name travels with the request: the dialog may show someone else by now.
    mutationFn: async ({ memberId }: { memberId: string; name: string }) => {
      const result = await api.groups.removeGroupMember({ groupId, memberId });
      if (result.error) throw new Error(result.error.message);
      return result.data;
    },
    onSuccess: (_data, removed) => {
      toast.success(t("removed", { name: removed.name }));
      return refresh();
    },
    onError: (error) => {
      captureException(error, { source: "remove_group_member", groupId });
      toast.error(t("removeFailed"));
    },
  });

  const amounts = balances.map((b) =>
    t(b.amountMinor < 0 ? "owes" : "isOwed", {
      amount: formatShellMoney(Math.abs(b.amountMinor), b.currency),
    }),
  );

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent style={dialogStyles.content}>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("removeTitle", { name })}</AlertDialogTitle>
          <AlertDialogDescription>{t("removeDesc", { name })}</AlertDialogDescription>
          {amounts.length > 0 && (
            <p {...stylex.props(styles.warning)}>
              {t("removeBalance", { amounts: new Intl.ListFormat(locale).format(amounts) })}
            </p>
          )}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel style={dialogStyles.button}>{tCommon("cancel")}</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            style={dialogStyles.button}
            onClick={() => {
              onOpenChange(false);
              remove.mutate({ memberId: member.id, name });
            }}
          >
            {t("remove")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
