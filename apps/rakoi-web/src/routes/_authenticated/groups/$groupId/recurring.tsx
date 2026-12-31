import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Button, Card, CardContent, Input, Label, Skeleton } from "@rakoi/web-ui";
import { ArrowLeft, Play, Pause, Zap, Plus, Repeat } from "lucide-react";
import { useMutation, useQueryClient, useQuery, queryOptions } from "@tanstack/react-query";
import { RECURRING_FREQUENCIES } from "@rakoi/domain/constants";
import { groupKeys } from "@/hooks/use-groups";
import { formatAmount } from "@/lib/format";
import { useGroupDetail, groupDetailQueryOptions, groupDetailKeys } from "@/hooks/use-group-detail";
import { api } from "@/lib/api-client";
import { captureException, track } from "@/lib/analytics";
import { useTranslations } from "@rakoi/i18n";

const recurringKeys = {
  all: ["recurring-configs"] as const,
  byGroup: (groupId: string) => [...recurringKeys.all, groupId] as const,
};

const recurringQueryOptions = (groupId: string) =>
  queryOptions({
    queryKey: recurringKeys.byGroup(groupId),
    queryFn: () => api.recurring.getRecurringConfigs({ groupId }),
  });

export const Route = createFileRoute("/_authenticated/groups/$groupId/recurring")({
  loader: ({ context, params }) =>
    Promise.all([
      context.queryClient.ensureQueryData(groupDetailQueryOptions(params.groupId)),
      context.queryClient.ensureQueryData(recurringQueryOptions(params.groupId)),
    ]),
  component: RecurringConfigPage,
});

export function RecurringConfigPage() {
  const t = useTranslations("recurring");
  const { groupId } = Route.useParams();
  const { data: groupResponse, isPending: groupPending } = useGroupDetail(groupId);
  const { data: configsResponse, isPending: configsPending } = useQuery(
    recurringQueryOptions(groupId),
  );
  const [showForm, setShowForm] = useState(false);

  if (groupPending || configsPending || !groupResponse?.data) {
    return (
      <div className="container mx-auto px-4 py-8 max-w-2xl space-y-4">
        <Skeleton className="h-10 w-1/3" />
        <Skeleton className="h-64" />
      </div>
    );
  }

  const { group, members, currentMemberId } = groupResponse.data;
  const currentMember = members.find((m) => m.id === currentMemberId);
  const isAdmin = currentMember?.role === "admin";
  const configs = configsResponse?.data ?? [];

  return (
    <div className="container mx-auto px-4 py-8 max-w-2xl">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-2">
          <Link to="/groups/$groupId" params={{ groupId }}>
            <Button variant="ghost" size="icon-sm">
              <ArrowLeft />
            </Button>
          </Link>
          <h1 className="font-display font-bold text-xl text-fg tracking-tight">{t("title")}</h1>
        </div>
        {isAdmin && (
          <Button variant="secondary" size="sm" onClick={() => setShowForm(!showForm)}>
            <Plus className="size-3.5" />
            {t("add")}
          </Button>
        )}
      </div>

      {configs.length === 0 && !showForm && (
        <Card>
          <CardContent className="py-12 px-6 text-center">
            <Repeat className="size-8 text-fg-muted mx-auto mb-3" />
            <p className="text-sm font-medium text-fg mb-1">{t("emptyTitle")}</p>
            <p className="text-xs text-fg-muted max-w-xs mx-auto">
              {isAdmin ? t("emptyAdminDesc") : t("emptyDesc")}
            </p>
            {isAdmin && (
              <Button
                variant="secondary"
                size="sm"
                className="mt-4"
                onClick={() => setShowForm(true)}
              >
                <Plus className="size-3.5" />
                {t("addButton")}
              </Button>
            )}
          </CardContent>
        </Card>
      )}

      {showForm && isAdmin && (
        <div className="mb-4">
          <RecurringSetupForm
            members={members}
            groupId={groupId}
            currencyCode={group.currencyCode}
            onDone={() => setShowForm(false)}
          />
        </div>
      )}

      <div className="space-y-3">
        {configs.map((config) => (
          <ConfigCard
            key={config.id}
            config={config}
            members={members}
            currencyCode={group.currencyCode}
            groupId={groupId}
            currentMemberId={currentMemberId}
            isAdmin={isAdmin}
          />
        ))}
      </div>
    </div>
  );
}

function ConfigCard({
  config,
  members,
  currencyCode,
  groupId,
  currentMemberId,
  isAdmin,
}: {
  config: any;
  members: any[];
  currencyCode: string;
  groupId: string;
  currentMemberId: string | undefined;
  isAdmin: boolean;
}) {
  const t = useTranslations("recurring");
  const tCommon = useTranslations("common");
  const queryClient = useQueryClient();

  const frequencyLabels: Partial<Record<string, string>> = {
    [RECURRING_FREQUENCIES.WEEKLY]: t("freqWeekly"),
    [RECURRING_FREQUENCIES.BIWEEKLY]: t("freqBiweekly"),
    [RECURRING_FREQUENCIES.MONTHLY]: t("freqMonthly"),
    [RECURRING_FREQUENCIES.YEARLY]: t("freqYearly"),
  };

  const toggleMutation = useMutation({
    mutationFn: async () => {
      const result = await api.recurring.toggleRecurringConfig({
        configId: config.id,
        groupId,
        active: !config.isActive,
      });
      if (result.error) throw new Error(result.error.message);
      return result.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: recurringKeys.all });
      toast.success(config.isActive ? t("pausedToast") : t("resumedToast"));
    },
    onError: (err: Error) => {
      captureException(err, { source: "toggle_recurring", groupId });
      toast.error(err.message || t("updateFailed"));
    },
  });

  const generateMutation = useMutation({
    mutationFn: async () => {
      const result = await api.recurring.generateBillingPeriod({
        configId: config.id,
        groupId,
      });
      if (result.error) throw new Error(result.error.message);
      return result.data;
    },
    onSuccess: () => {
      track("billing_period_generated");
      queryClient.invalidateQueries({ queryKey: recurringKeys.all });
      queryClient.invalidateQueries({ queryKey: groupDetailKeys.all });
      queryClient.invalidateQueries({ queryKey: groupKeys.all });
      toast.success(t("generated"));
    },
    onError: (err: Error) => {
      captureException(err, { source: "generate_billing_period", groupId });
      toast.error(err.message || t("generateFailed"));
    },
  });

  const payerName = members.find((m) => m.id === config.payerId)?.displayName ?? "Unknown";

  // Parse participating members
  let participantCount: number;
  if (config.memberIds) {
    try {
      participantCount = (JSON.parse(config.memberIds) as string[]).length;
    } catch {
      participantCount = members.length;
    }
  } else {
    participantCount = members.length;
  }

  return (
    <Card>
      <CardContent className="p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-medium text-fg">{config.name}</h3>
          <span
            className={`text-xs font-medium px-2 py-0.5 rounded-full ${
              config.isActive
                ? "bg-positive-muted text-positive border border-positive-border"
                : "bg-negative-muted text-negative border border-negative-border"
            }`}
          >
            {config.isActive ? t("active") : t("paused")}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 text-xs">
          <div>
            <p className="text-fg-muted uppercase tracking-wide mb-0.5">{t("amount")}</p>
            <p className="font-display font-bold text-gold-400">
              {formatAmount(config.amount, currencyCode)}
            </p>
          </div>
          <div>
            <p className="text-fg-muted uppercase tracking-wide mb-0.5">{t("frequency")}</p>
            <p className="text-fg">{frequencyLabels[config.frequency] ?? config.frequency}</p>
          </div>
          <div>
            <p className="text-fg-muted uppercase tracking-wide mb-0.5">{t("payer")}</p>
            <p className="text-fg">
              {config.payerId === currentMemberId ? tCommon("you") : payerName}
            </p>
          </div>
          <div>
            <p className="text-fg-muted uppercase tracking-wide mb-0.5">{t("membersLabel")}</p>
            <p className="text-fg">{t("people", { count: String(participantCount) })}</p>
          </div>
        </div>

        {isAdmin && (
          <>
            <hr className="border-border" />
            <div className="flex gap-2">
              <Button
                variant={config.isActive ? "outline" : "positive"}
                size="sm"
                onClick={() => toggleMutation.mutate()}
                disabled={toggleMutation.isPending}
              >
                {config.isActive ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
                {config.isActive ? t("pause") : t("resume")}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => generateMutation.mutate()}
                disabled={generateMutation.isPending || !config.isActive}
              >
                <Zap className="size-3.5" />
                {generateMutation.isPending ? tCommon("loading") : t("generateNow")}
              </Button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function RecurringSetupForm({
  members,
  groupId,
  onDone,
}: {
  members: any[];
  groupId: string;
  currencyCode: string;
  onDone: () => void;
}) {
  const t = useTranslations("recurring");
  const tCommon = useTranslations("common");
  const queryClient = useQueryClient();

  const frequencyLabels: Partial<Record<string, string>> = {
    [RECURRING_FREQUENCIES.WEEKLY]: t("freqWeekly"),
    [RECURRING_FREQUENCIES.BIWEEKLY]: t("freqBiweekly"),
    [RECURRING_FREQUENCIES.MONTHLY]: t("freqMonthly"),
    [RECURRING_FREQUENCIES.YEARLY]: t("freqYearly"),
  };

  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [frequency, setFrequency] = useState<string>("");
  const [billingDay, setBillingDay] = useState("1");
  const [splitMode, setSplitMode] = useState("equal");
  const [payerId, setPayerId] = useState("");
  const [startDate, setStartDate] = useState(new Date().toISOString().split("T")[0]!);

  const createMutation = useMutation({
    mutationFn: async () => {
      const amountCentimos = Math.round(parseFloat(amount) * 100);
      if (isNaN(amountCentimos) || amountCentimos <= 0) throw new Error(t("form.invalidAmount"));
      if (!name.trim()) throw new Error(t("form.nameRequired"));
      if (!frequency) throw new Error(t("form.selectFrequency"));
      if (!payerId) throw new Error(t("form.selectPayer"));

      const result = await api.recurring.createRecurringConfig({
        groupId,
        name: name.trim(),
        amount: amountCentimos,
        frequency,
        billingDay: parseInt(billingDay),
        splitMode,
        payerId,
        startDate,
      });
      if (result.error) throw new Error(result.error.message);
      return result.data;
    },
    onSuccess: () => {
      track("recurring_config_created");
      queryClient.invalidateQueries({ queryKey: recurringKeys.all });
      queryClient.invalidateQueries({ queryKey: groupDetailKeys.all });
      toast.success(t("form.created"));
      onDone();
    },
    onError: (err: Error) => {
      captureException(err, { source: "create_recurring_config", groupId });
      toast.error(err.message || t("form.createFailed"));
    },
  });

  return (
    <Card>
      <CardContent className="p-5 space-y-4">
        <h2 className="font-display font-bold text-base text-fg">{t("form.newTitle")}</h2>

        <div>
          <Label htmlFor="config-name">{t("form.nameLabel")}</Label>
          <Input
            id="config-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t("form.namePlaceholder")}
          />
        </div>

        <div>
          <Label htmlFor="config-amount">{t("form.amountLabel")}</Label>
          <p className="text-xs text-fg-muted mt-0.5 mb-1.5">{t("form.amountHint")}</p>
          <Input
            id="config-amount"
            type="number"
            step="0.01"
            min="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="40.00"
          />
        </div>

        <div>
          <Label>{t("form.frequencyLabel")}</Label>
          <div className="flex flex-wrap gap-2 mt-1.5">
            {Object.entries(frequencyLabels).map(([value, label]) => (
              <Button
                key={value}
                variant={frequency === value ? "default" : "outline"}
                size="sm"
                onClick={() => setFrequency(value)}
              >
                {label}
              </Button>
            ))}
          </div>
        </div>

        <div>
          <Label htmlFor="config-billing-day">{t("form.billingDayLabel")}</Label>
          <Input
            id="config-billing-day"
            type="number"
            min="1"
            max="28"
            value={billingDay}
            onChange={(e) => setBillingDay(e.target.value)}
          />
        </div>

        <div>
          <Label>{t("form.payerLabel")}</Label>
          <p className="text-xs text-fg-muted mt-0.5 mb-1.5">{t("form.payerHint")}</p>
          <div className="flex flex-wrap gap-2">
            {members.map((m) => (
              <Button
                key={m.id}
                variant={payerId === m.id ? "default" : "outline"}
                size="sm"
                onClick={() => setPayerId(m.id)}
              >
                {m.displayName}
              </Button>
            ))}
          </div>
        </div>

        <div>
          <Label>{t("form.splitModeLabel")}</Label>
          <div className="flex gap-2 mt-1.5">
            <Button
              variant={splitMode === "equal" ? "default" : "outline"}
              size="sm"
              onClick={() => setSplitMode("equal")}
            >
              {t("form.equal")}
            </Button>
            <Button
              variant={splitMode === "custom" ? "default" : "outline"}
              size="sm"
              onClick={() => setSplitMode("custom")}
            >
              {t("form.custom")}
            </Button>
          </div>
        </div>

        <div>
          <Label htmlFor="config-start-date">{t("form.startDateLabel")}</Label>
          <Input
            id="config-start-date"
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
          />
        </div>

        <div className="flex gap-2">
          <Button
            variant="positive"
            onClick={() => createMutation.mutate()}
            disabled={createMutation.isPending || !name || !amount || !frequency || !payerId}
            className="flex-1"
          >
            {createMutation.isPending ? t("form.creating") : t("form.createButton")}
          </Button>
          <Button variant="ghost" onClick={onDone}>
            {tCommon("cancel")}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
