import { describe, expect, it } from "vitest";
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
      ),
    ).toEqual({ who: "Lucía Paredes", title: "Lucía se unió a Viaje a Cusco", detail: null });
    expect(notificationCopy(n("friend_accepted", "Diego accepted your friend request")).title).toBe(
      "Diego aceptó tu solicitud",
    );
    expect(
      notificationCopy(n("payment_confirmed", "Diego confirmed your S/50.00 payment", "In Cusco")),
    ).toEqual({ who: "Diego", title: "Diego confirmó tu pago de S/ 50.00", detail: "Cusco" });
    expect(
      notificationCopy(
        n("payment_disputed", "Diego disputed your S/50.00 payment", "Reason: no llegó"),
      ),
    ).toEqual({
      who: "Diego",
      title: "A Diego no le llegó tu pago de S/ 50.00",
      detail: "Motivo: no llegó",
    });
    expect(
      notificationCopy(
        n("settlement_request", "Diego reminds you: S/50.00", "You owe S/50.00 in Cusco"),
      ),
    ).toEqual({ who: "Diego", title: "Diego te recuerda que debes S/ 50.00", detail: "Cusco" });
    expect(
      notificationCopy(n("expense_added", "Netflix — S/44.90", "New billing period in Depa")),
    ).toEqual({ who: "Netflix", title: "Netflix: S/ 44.90", detail: "Nuevo periodo en Depa" });
  });

  it("shows the original text when it does not recognise it", () => {
    expect(notificationCopy(n("something_new", "Hello", "World"))).toEqual({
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
