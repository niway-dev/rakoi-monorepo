import { useReducer, useState, type FormEvent } from "react";
import * as stylex from "@stylexjs/stylex";
import { useMutation } from "@tanstack/react-query";
import { ChevronDown } from "lucide-react";
import { useLocale, useTranslations } from "@rakoi/i18n";
import type { GroupDetail } from "@rakoi/api-contract";
import { Button, Input, Label, toast } from "@rakoi/web-ui/v2";
import { useGroupRefresh } from "@/hooks/use-group-refresh";
import { captureException } from "@/lib/analytics";
import { api } from "@/lib/api-client";
import { sheetStyles } from "./styles";

const styles = stylex.create({
  panel: {
    display: "flex",
    flexDirection: "column",
    gap: 12,
  },
  fields: {
    display: "flex",
    gap: 12,
  },
  field: {
    display: "flex",
    flex: 1,
    flexDirection: "column",
    gap: 6,
    minWidth: 0,
  },
  hint: {
    margin: 0,
  },
  expired: {
    fontSize: 14,
    fontWeight: 600,
  },
  actions: {
    display: "flex",
    flexWrap: "wrap",
    gap: 8,
  },
});

const DAY = 86_400_000;

const isExpired = (expiresAt: string | null | undefined) =>
  Boolean(expiresAt) && Date.parse(expiresAt!) <= Date.now();

/** Days left until `expiresAt`, rounded up, or "" when there is nothing left. */
function daysLeft(expiresAt: string | null | undefined): string {
  if (!expiresAt) return "";
  const days = Math.ceil((Date.parse(expiresAt) - Date.now()) / DAY);
  return days > 0 ? String(days) : "";
}

const limit = (value: string) => (value === "" ? null : Number(value));
/** Empty, or a whole number from one: what the server accepts. */
const isLimit = (value: string) => value === "" || /^[1-9]\d*$/.test(value);

/** How many times, and until when, the invite link works. Admins only. */
export function InviteSettings({ group }: { group: GroupDetail }) {
  const t = useTranslations("peopleSettings");
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button
        variant="link"
        style={sheetStyles.textButton}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {t("inviteSettings")}
        <ChevronDown size={18} aria-hidden="true" />
      </Button>
      {/* Limits belong to one code: a new one starts from its own. */}
      {open && <InviteForm key={group.inviteCode} group={group} />}
    </>
  );
}

function InviteForm({ group }: { group: GroupDetail }) {
  const t = useTranslations("peopleSettings");
  const { locale } = useLocale();
  const refresh = useGroupRefresh();
  const [maxUses, setMaxUses] = useState(group.inviteMaxUses?.toString() ?? "");
  // Null until typed. The server replaces both limits, so an untouched field
  // carries the current expiry along, and an expired link has none to carry.
  const [typedDays, setTypedDays] = useState<string | null>(null);
  const days = typedDays ?? daysLeft(group.inviteExpiresAt);
  const [, rerender] = useReducer((count: number) => count + 1, 0);

  const save = useMutation({
    mutationFn: async (limits: { maxUses: number | null; expiresInDays: number | null }) => {
      const result = await api.groups.updateInviteSettings({ groupId: group.id, ...limits });
      if (result.error) throw new Error(result.error.message);
    },
    onSuccess: () => {
      toast.success(t("settingsSaved"));
      return refresh();
    },
    onError: (error) => {
      captureException(error, { source: "update_invite_settings" });
      toast.error(t("settingsFailed"));
    },
  });

  const regenerate = useMutation({
    mutationFn: async () => {
      const result = await api.groups.regenerateInviteCode({ groupId: group.id });
      if (result.error) throw new Error(result.error.message);
    },
    onSuccess: () => {
      toast.success(t("codeCreated"));
      return refresh();
    },
    onError: (error) => {
      captureException(error, { source: "regenerate_invite_code" });
      toast.error(t("codeFailed"));
    },
  });

  // These limits are the current code's: once it is being replaced, saving them
  // would write them onto the new one.
  const replaced = regenerate.isPending || regenerate.isSuccess;
  // Saving an expired link with no number of days would turn it on for good.
  const expired = isExpired(group.inviteExpiresAt);
  const valid = isLimit(maxUses) && isLimit(days) && !(expired && days === "");

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!valid || replaced) return;
    // The link may have expired since the form was last drawn.
    const current = typedDays ?? daysLeft(group.inviteExpiresAt);
    if (isExpired(group.inviteExpiresAt) && current === "") return rerender();
    save.mutate({ maxUses: limit(maxUses), expiresInDays: limit(current) });
  };

  const newCode = (
    <Button
      type="button"
      variant="outline"
      style={sheetStyles.button}
      disabled={regenerate.isPending || save.isPending}
      onClick={() => regenerate.mutate()}
    >
      {t("newCode")}
    </Button>
  );

  if (!group.inviteCode) {
    return (
      <div {...stylex.props(styles.panel)}>
        <p {...stylex.props(sheetStyles.secondary, styles.hint)}>{t("noLink")}</p>
        <div {...stylex.props(styles.actions)}>{newCode}</div>
      </div>
    );
  }

  const uses = group.inviteMaxUses
    ? t("usedOf", { count: group.inviteUseCount ?? 0, max: group.inviteMaxUses })
    : t("usedCount", { count: group.inviteUseCount ?? 0 });
  const formatDate = (time: number) =>
    new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(time);
  const expiry =
    group.inviteExpiresAt &&
    t(expired ? "expiredOn" : "expiresOn", {
      date: formatDate(Date.parse(group.inviteExpiresAt)),
    });

  return (
    <form {...stylex.props(styles.panel)} onSubmit={submit} noValidate>
      <p {...stylex.props(sheetStyles.secondary, styles.hint)}>
        <span>{uses}</span>
        {expiry && <span> · {expiry}</span>}
      </p>
      <div {...stylex.props(styles.fields)}>
        <div {...stylex.props(styles.field)}>
          <Label htmlFor="invite-max-uses" style={sheetStyles.label}>
            {t("maxUses")}
          </Label>
          <Input
            id="invite-max-uses"
            type="number"
            min={1}
            step={1}
            inputMode="numeric"
            value={maxUses}
            aria-invalid={!isLimit(maxUses)}
            style={sheetStyles.input}
            onChange={(event) => setMaxUses(event.target.value)}
          />
        </div>
        <div {...stylex.props(styles.field)}>
          <Label htmlFor="invite-expires" style={sheetStyles.label}>
            {t("expiresInDays")}
          </Label>
          <Input
            id="invite-expires"
            type="number"
            min={1}
            step={1}
            inputMode="numeric"
            value={days}
            aria-invalid={!isLimit(days)}
            aria-describedby={expired ? "invite-expired" : undefined}
            style={sheetStyles.input}
            onChange={(event) => setTypedDays(event.target.value)}
          />
        </div>
      </div>
      <p {...stylex.props(sheetStyles.secondary, styles.hint)}>{t("emptyNoLimit")}</p>
      {expired && (
        <p id="invite-expired" {...stylex.props(styles.hint, styles.expired)}>
          {t("expiredHint")}
        </p>
      )}
      {/* The server counts whole days from the save, so the date can move. */}
      {days !== "" && isLimit(days) && (
        <p {...stylex.props(sheetStyles.secondary, styles.hint)}>
          {t("expiryPreview", { date: formatDate(Date.now() + Number(days) * DAY) })}
        </p>
      )}
      <div {...stylex.props(styles.actions)}>
        <Button
          type="submit"
          variant="default"
          style={sheetStyles.button}
          disabled={!valid || replaced || save.isPending}
        >
          {t("saveLimits")}
        </Button>
        {newCode}
      </div>
      <p {...stylex.props(sheetStyles.secondary, styles.hint)}>{t("newCodeHint")}</p>
    </form>
  );
}
