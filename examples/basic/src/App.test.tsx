import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { App } from "./App";

describe("basic example", () => {
  it("renders the reader with the fixture chapter and host controls", async () => {
    render(<App />);

    expect(screen.getByRole("region", { name: /comic reader/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /switch chapter/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /toggle rtl/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /toggle mode/i })).toBeInTheDocument();
    expect(screen.getByTestId("settings-readout")).toHaveTextContent('"mode": "double"');

    await waitFor(() => {
      expect(screen.getByRole("region", { name: /comic reader/i })).toHaveAttribute(
        "aria-busy",
        "false",
      );
    });
    expect(await screen.findByRole("button", { name: /jump to page 1/i })).toBeInTheDocument();
  });

  it("keeps the controlled settings in sync with the host readout", async () => {
    render(<App />);
    await waitFor(() => {
      expect(screen.getByRole("region", { name: /comic reader/i })).toHaveAttribute(
        "aria-busy",
        "false",
      );
    });

    fireEvent.click(screen.getByRole("button", { name: /toggle rtl/i }));

    expect(screen.getByRole("region", { name: /comic reader/i })).toHaveAttribute(
      "data-direction",
      "rtl",
    );
    expect(screen.getByTestId("settings-readout")).toHaveTextContent('"direction": "rtl"');
  });
});
