import { describe, expect, it } from "vitest";
import { formatMoneyForNotification, SUPPORTED_CURRENCIES } from "@rakoi/domain/money";
import { en } from "@/i18n/en";
import { es } from "@/i18n/es";
import { notificationCopy, notificationTarget } from "./copy";

const n = (type: string, title: string, body: string | null = null, data: unknown = null) => ({
  type,
  title,
  body,
  data: data ? JSON.stringify(data) : null,
});

describe("notificationCopy", () => {
  it("rewrites the API's English titles in Spanish", () => {
    expect(
      notificationCopy(
        n("friend_request", "Carla Vega wants to be your friend", null, {
          friendship_id: "f1",
          requester_name: "Carla Vega",
        }),
        es,
      ),
    ).toEqual({
      who: "Carla Vega",
      title: "Carla Vega quiere agregarte",
      detail: "Toca para responder",
    });
    expect(
      notificationCopy(
        n("member_joined", "Lucía Paredes joined Viaje a Cusco", null, {
          group_name: "Viaje a Cusco",
        }),
        es,
      ),
    ).toEqual({ who: "Lucía Paredes", title: "Lucía se unió a Viaje a Cusco", detail: null });
    expect(
      notificationCopy(n("friend_accepted", "Diego accepted your friend request"), es).title,
    ).toBe("Diego aceptó tu solicitud");
    expect(
      notificationCopy(
        n("payment_confirmed", "Diego confirmed your S/50.00 payment", "In Cusco"),
        es,
      ),
    ).toEqual({ who: "Diego", title: "Diego confirmó tu pago de S/ 50.00", detail: "Cusco" });
    expect(
      notificationCopy(
        n("payment_disputed", "Diego disputed your S/50.00 payment", "Reason: no llegó"),
        es,
      ),
    ).toEqual({
      who: "Diego",
      title: "A Diego no le llegó tu pago de S/ 50.00",
      detail: "Motivo: no llegó",
    });
    expect(
      notificationCopy(
        n("settlement_request", "Diego reminds you: S/50.00", "You owe S/50.00 in Cusco"),
        es,
      ),
    ).toEqual({ who: "Diego", title: "Diego te recuerda que debes S/ 50.00", detail: "Cusco" });
    expect(
      notificationCopy(n("expense_added", "Netflix — S/44.90", "New billing period in Depa"), es),
    ).toEqual({ who: "Netflix", title: "Netflix: S/ 44.90", detail: "Nuevo periodo en Depa" });
  });

  it("rewrites them in English too", () => {
    expect(notificationCopy(n("friend_request", "Carla Vega wants to be your friend"), en)).toEqual(
      {
        who: "Carla Vega",
        title: "Carla Vega wants to be your friend",
        detail: "Tap to answer",
      },
    );
    expect(
      notificationCopy(
        n("member_joined", "Lucía Paredes joined Viaje a Cusco", null, {
          group_name: "Viaje a Cusco",
        }),
        en,
      ),
    ).toEqual({ who: "Lucía Paredes", title: "Lucía joined Viaje a Cusco", detail: null });
    expect(
      notificationCopy(n("friend_accepted", "Diego accepted your friend request"), en).title,
    ).toBe("Diego accepted your friend request");
    expect(
      notificationCopy(
        n("payment_confirmed", "Diego confirmed your S/50.00 payment", "In Cusco"),
        en,
      ),
    ).toEqual({ who: "Diego", title: "Diego confirmed your S/ 50.00 payment", detail: "Cusco" });
    expect(
      notificationCopy(
        n("payment_disputed", "Diego disputed your S/50.00 payment", "Reason: no llegó"),
        en,
      ),
    ).toEqual({
      who: "Diego",
      title: "Diego says your S/ 50.00 payment did not arrive",
      detail: "Reason: no llegó",
    });
    expect(
      notificationCopy(
        n("settlement_request", "Diego reminds you: S/50.00", "You owe S/50.00 in Cusco"),
        en,
      ),
    ).toEqual({
      who: "Diego",
      title: "Diego reminds you that you owe S/ 50.00",
      detail: "Cusco",
    });
    expect(
      notificationCopy(n("expense_added", "Netflix — S/44.90", "New billing period in Depa"), en),
    ).toEqual({ who: "Netflix", title: "Netflix: S/ 44.90", detail: "New billing period in Depa" });
  });

  it("parses the formatter's amount for every supported currency", () => {
    for (const code of SUPPORTED_CURRENCIES) {
      const formatted = formatMoneyForNotification(12345, code);
      const spacedAmount = formatted.replace(/^(\D+?)\s*(\d)/, "$1 $2");
      const result = notificationCopy(
        n("payment_confirmed", `Diego confirmed your ${formatted} payment`, "In Cusco"),
        es,
      );
      expect(result.title).toBe(es.notifications.paymentConfirmed("Diego", spacedAmount));
      expect(result.title).not.toBe(`Diego confirmed your ${formatted} payment`);
    }
  });

  it("shows the original text when it does not recognise it", () => {
    expect(notificationCopy(n("something_new", "Hello", "World"), es)).toEqual({
      who: "Hello",
      title: "Hello",
      detail: "World",
    });
  });
});

describe("notificationTarget", () => {
  it("opens the group, or answers the friend request", () => {
    expect(notificationTarget(n("member_joined", "x", null, { group_id: "g1" }))).toEqual({
      kind: "group",
      groupId: "g1",
    });
    expect(notificationTarget(n("friend_request", "x", null, { friendship_id: "f1" }))).toEqual({
      kind: "friend-request",
      friendshipId: "f1",
    });
  });

  it("survives missing or broken data", () => {
    expect(notificationTarget(n("friend_accepted", "x"))).toBeNull();
    expect(notificationTarget({ ...n("member_joined", "x"), data: "{" })).toBeNull();
  });
});
