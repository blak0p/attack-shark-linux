import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import "../i18n";
import { ErrorBoundary } from "./ErrorBoundary";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it("shows a message and a reload button instead of an empty window", () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const reload = vi.fn();
  const Broken = () => { throw new Error("boom"); };
  render(<ErrorBoundary onReload={reload}><Broken /></ErrorBoundary>);
  expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong");
  expect(screen.getByRole("alert")).toHaveTextContent("boom");
  fireEvent.click(screen.getByRole("button", { name: "Reload" }));
  expect(reload).toHaveBeenCalledOnce();
});
