import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ColorWell } from "./ColorWell";

afterEach(cleanup);
const open = () => fireEvent.click(screen.getByRole("button", { name: "Stage color" }));

it("opens an in-app picker instead of the system dialog", () => {
  const { container } = render(<ColorWell label="Stage color" value="#00ff00" scope={0} onCommit={vi.fn()} />);
  expect(container.querySelector("input[type=color]")).toBeNull();
  open();
  expect(screen.getByRole("dialog", { name: "Stage color" })).toBeInTheDocument();
  expect(document.querySelector("input[type=color]")).toBeNull();
  expect(screen.getByRole("textbox", { name: "Hex color" })).toHaveValue("#00ff00");
  expect(screen.getByRole("button", { name: "Green" })).toHaveAttribute("aria-pressed", "true");
});

it("commits a preset once, after settling", async () => {
  const commit = vi.fn();
  render(<ColorWell label="Stage color" value="#00ff00" scope={3} onCommit={commit} />);
  open();
  fireEvent.click(screen.getByRole("button", { name: "Red" }));
  expect(commit).not.toHaveBeenCalled();
  await waitFor(() => expect(commit).toHaveBeenCalledExactlyOnceWith("#ff0000", 3));
});

it("accepts a complete hex value only", async () => {
  const commit = vi.fn();
  render(<ColorWell label="Stage color" value="#00ff00" scope={0} onCommit={commit} />);
  open();
  const hex = screen.getByRole("textbox", { name: "Hex color" });
  fireEvent.change(hex, { target: { value: "#12" } });
  fireEvent.change(hex, { target: { value: "#12345G" } });
  fireEvent.change(hex, { target: { value: "#123456" } });
  await waitFor(() => expect(commit).toHaveBeenCalledExactlyOnceWith("#123456", 0));
});

it("moves hue, saturation and brightness from the keyboard", async () => {
  const commit = vi.fn();
  render(<ColorWell label="Stage color" value="#ff0000" scope={0} onCommit={commit} />);
  open();
  fireEvent.change(screen.getByRole("slider", { name: "Hue" }), { target: { value: "240" } });
  expect(screen.getByRole("textbox", { name: "Hex color" })).toHaveValue("#0000ff");
  fireEvent.keyDown(screen.getByRole("slider", { name: "Saturation and brightness" }), { key: "Home" });
  await waitFor(() => expect(commit).toHaveBeenCalledExactlyOnceWith("#ffffff", 0));
});

it("closes with Escape, Done and an outside press, returning focus", () => {
  render(<ColorWell label="Stage color" value="#00ff00" scope={0} onCommit={vi.fn()} />);
  open();
  fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Stage color" })).toHaveFocus();
  open();
  fireEvent.click(screen.getByRole("button", { name: "Done" }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  open();
  fireEvent.pointerDown(document.body);
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

it("cannot be opened while disabled", () => {
  render(<ColorWell label="Stage color" value="#00ff00" scope={0} disabled onCommit={vi.fn()} />);
  expect(screen.getByRole("button", { name: "Stage color" })).toBeDisabled();
});

it("closes when its stage changes or the mouse is not ready, and stays closed", () => {
  const props = { label: "Stage color", value: "#00ff00", onCommit: vi.fn() };
  const view = render(<ColorWell {...props} scope={0} />);
  open();
  view.rerender(<ColorWell {...props} scope={1} />);
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  open();
  view.rerender(<ColorWell {...props} scope={1} disabled />);
  view.rerender(<ColorWell {...props} scope={1} />);
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});
