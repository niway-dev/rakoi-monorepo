import { describe, expect, it } from "vitest";
import { en } from "@/i18n/en";
import { es } from "@/i18n/es";
import { apiErrorStatus, authErrorMessage, errorMessage } from "./error-message";

describe("errorMessage", () => {
  it("translates the API errors a person can act on", () => {
    expect(errorMessage(new Error("Invite not found"), "x", es)).toBe(
      "Ese código no existe o ya venció.",
    );
    expect(errorMessage(new Error("Payment exceeds remaining amount"), "x", es)).toBe(
      "Ese monto supera lo que falta pagar, contando los pagos por confirmar.",
    );
  });

  it("explains why someone cannot take a name in the group", () => {
    expect(errorMessage(new Error("Member already claimed"), "x", es)).toBe(
      "Ese nombre ya no está disponible. Elige otro o únete sin elegir.",
    );
    expect(errorMessage(new Error("Already a member"), "x", es)).toBe(
      "Ya eres parte de este grupo.",
    );
  });

  it("letting a screen say what a generic error means there wins over the catalog", () => {
    const own = { "Not found": "Ese código no existe o ya venció." };
    expect(errorMessage(new Error("Not found"), "x", es, own)).toBe(own["Not found"]);
    expect(errorMessage(new Error("Not found"), "x", es)).toBe(
      "Esto ya no existe o ya no tienes acceso.",
    );
  });

  it("falls back to the screen's own message for anything else", () => {
    expect(
      errorMessage(new Error("Failed to load groups"), "No pudimos cargar tus grupos.", es),
    ).toBe("No pudimos cargar tus grupos.");
    expect(errorMessage("boom", "Algo falló.", es)).toBe("Algo falló.");
  });

  it("answers in English when asked", () => {
    expect(errorMessage(new Error("Invite not found"), "x", en)).toBe(
      "That code does not exist or has expired.",
    );
    expect(errorMessage(new Error("Member already claimed"), "x", en)).toBe(
      "That name is no longer available. Pick another one or join without picking one.",
    );
    expect(errorMessage(new Error("Failed to load groups"), "Could not load groups.", en)).toBe(
      "Could not load groups.",
    );
  });
});

describe("apiErrorStatus", () => {
  it("reads the HTTP status an API error carries", () => {
    expect(apiErrorStatus(Object.assign(new Error("Too many"), { status: 429 }))).toBe(429);
    expect(apiErrorStatus(new Error("no status"))).toBeNull();
    expect(apiErrorStatus("boom")).toBeNull();
  });
});

describe("authErrorMessage", () => {
  it("explains wrong credentials and taken emails", () => {
    expect(authErrorMessage({ code: "INVALID_EMAIL_OR_PASSWORD" }, es)).toBe(
      "El correo o la contraseña no coinciden.",
    );
    expect(authErrorMessage({ code: "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL" }, es)).toBe(
      "Ya hay una cuenta con ese correo.",
    );
  });

  it("blames the connection only when no answer came back", () => {
    expect(authErrorMessage(undefined, es)).toBe("No pudimos conectarnos. Inténtalo otra vez.");
    expect(authErrorMessage(undefined, en)).toBe("We could not connect. Try again.");
  });

  it("asks to retry when the server refuses for another reason", () => {
    const retry = "Algo falló de nuestro lado. Inténtalo en un momento.";
    expect(authErrorMessage({ code: "FAILED_TO_CREATE_USER" }, es)).toBe(retry);
    expect(authErrorMessage({}, es)).toBe(retry);
  });

  it("speaks English", () => {
    expect(authErrorMessage({ code: "INVALID_EMAIL" }, en)).toBe(
      "Check the email: it does not look valid.",
    );
    expect(authErrorMessage({ code: "FAILED_TO_CREATE_USER" }, en)).toBe(
      "Something failed on our side. Try again in a moment.",
    );
  });
});
