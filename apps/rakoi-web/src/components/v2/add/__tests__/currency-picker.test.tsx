import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { SUPPORTED_CURRENCIES } from "@rakoi/domain/money";
import { CurrencyPicker } from "../currency-picker";

describe("<CurrencyPicker />", () => {
  it("offers all ten currencies and reports the picked one", async () => {
    const onPick = vi.fn();
    const user = userEvent.setup();
    render(<CurrencyPicker id="currency" currency="PEN" onPick={onPick} />);

    const group = screen.getByRole("group", { name: "Currency" });
    const buttons = within(group).getAllByRole("button");
    expect(buttons).toHaveLength(SUPPORTED_CURRENCIES.length);
    for (const button of buttons) {
      expect(button.textContent?.trim()).not.toBe("");
    }
    expect(within(group).getByRole("button", { name: "Soles" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    await user.click(within(group).getByRole("button", { name: "Yen" }));
    expect(onPick).toHaveBeenCalledWith("JPY");
  });
});
