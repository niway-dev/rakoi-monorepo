import { useState, type FormEvent } from "react";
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
  actions: {
    display: "flex",
    flexWrap: "wrap",
    gap: 8,
  },
});

const DAY = 86_400_000;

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
        variant="ghost"
        style={sheetStyles.textButton}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {t("inviteSettings")}
        <ChevronDown size={18} aria-hidden="true" />
      </Button>
      {open && <InviteForm group={group} />}
    </>
  );
}

function InviteForm({ group }: { group: GroupDetail }) {
  const t = useTranslations("peopleSettings");
  const { locale } = useLocale();
  const refresh = useGroupRefresh();
  const [maxUses, setMaxUses] = useState(group.inviteMaxUses?.toString() ?? "");
  // The server replaces both limits, so the current expiry is carried along.
  const [days, setDays] = useState(() => daysLeft(group.inviteExpiresAt));

  const save = useMutation({
    mutationFn: async () => {
      const result = await api.groups.updateInviteSettings({
        groupId: group.id,
        maxUses: limit(maxUses),
        expiresInDays: limit(days),
      });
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

  const valid = isLimit(maxUses) && isLimit(days);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (valid) save.mutate();
  };

  const uses = group.inviteMaxUses
    ? t("usedOf", { count: group.inviteUseCount ?? 0, max: group.inviteMaxUses })
    : t("usedCount", { count: group.inviteUseCount ?? 0 });
  const expiresAt = group.inviteExpiresAt ? new Date(group.inviteExpiresAt) : null;
  const expiry =
    expiresAt &&
    t(expiresAt.getTime() > Date.now() ? "expiresOn" : "expiredOn", {
      date: new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(expiresAt),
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
            style={sheetStyles.input}
            onChange={(event) => setDays(event.target.value)}
          />
        </div>
      </div>
      <p {...stylex.props(sheetStyles.secondary, styles.hint)}>{t("emptyNoLimit")}</p>
      <div {...stylex.props(styles.actions)}>
        <Button
          type="submit"
          variant="default"
          style={sheetStyles.button}
          disabled={!valid || save.isPending}
        >
          {t("saveLimits")}
        </Button>
        <Button
          type="button"
          variant="outline"
          style={sheetStyles.button}
          disabled={regenerate.isPending}
          onClick={() => regenerate.mutate()}
        >
          {t("newCode")}
        </Button>
      </div>
      <p {...stylex.props(sheetStyles.secondary, styles.hint)}>{t("newCodeHint")}</p>
    </form>
  );
}
