import { describe, expect, it } from "vitest";

import { authErrorMessage, errorMessage } from "./error-message";

describe("errorMessage", () => {
  it("translates the API errors a person can act on", () => {
    expect(errorMessage(new Error("Invite not found"), "x")).toBe(
      "Ese código no existe o ya venció.",
    );
    expect(errorMessage(new Error("Payment exceeds remaining amount"), "x")).toBe(
      "Ese monto supera lo que falta pagar, contando los pagos por confirmar.",
    );
  });

  it("explains why someone cannot take a name in the group", () => {
    expect(errorMessage(new Error("Member already claimed"), "x")).toBe(
      "Ese nombre ya no está disponible. Elige otro o únete sin elegir.",
    );
    expect(errorMessage(new Error("Already a member"), "x")).toBe("Ya eres parte de este grupo.");
  });

  it("lets a screen say what a generic error means there", () => {
    const own = { "Not found": "Ese código no existe o ya venció." };
    expect(errorMessage(new Error("Not found"), "x", own)).toBe(own["Not found"]);
    expect(errorMessage(new Error("Not found"), "x")).toBe(
      "Esto ya no existe o ya no tienes acceso.",
    );
  });

  it("falls back to the screen's own message for anything else", () => {
    expect(errorMessage(new Error("Failed to load groups"), "No pudimos cargar tus grupos.")).toBe(
      "No pudimos cargar tus grupos.",
    );
    expect(errorMessage("boom", "Algo falló.")).toBe("Algo falló.");
  });
});

describe("authErrorMessage", () => {
  it("explains wrong credentials and taken emails", () => {
    expect(authErrorMessage({ code: "INVALID_EMAIL_OR_PASSWORD" })).toBe(
      "El correo o la contraseña no coinciden.",
    );
    expect(authErrorMessage({ code: "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL" })).toBe(
      "Ya hay una cuenta con ese correo.",
    );
  });

  it("blames the connection only when no answer came back", () => {
    expect(authErrorMessage()).toBe("No pudimos conectarnos. Inténtalo otra vez.");
  });

  it("asks to retry when the server refuses for another reason", () => {
    const retry = "Algo falló de nuestro lado. Inténtalo en un momento.";
    expect(authErrorMessage({ code: "FAILED_TO_CREATE_USER" })).toBe(retry);
    expect(authErrorMessage({})).toBe(retry);
  });
});
