import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { LightingEffect } from "../../desktop-contract";
import { LightingEffectSelect } from "./LightingEffectSelect";

afterEach(cleanup);

const effects: LightingEffect[] = [
  { Mode: 0x00, Label: "Off", DefaultTemplateID: "off", SpeedVariants: [], ColorTemplates: [] },
  { Mode: 0x10, Label: "Fixed", DefaultTemplateID: "fixed-green", SpeedVariants: [], ColorTemplates: [] },
  { Mode: 0x20, Label: "Breathing", DefaultTemplateID: "breathing-green", SpeedVariants: [], ColorTemplates: [] },
];

describe("LightingEffectSelect", () => {
  it("lists every device effect in an always visible radio group", () => {
    render(<LightingEffectSelect effects={effects} value={0x10} onChange={vi.fn()} />);

    expect(screen.getByRole("radiogroup", { name: "Lighting effect" })).toBeInTheDocument();
    expect(screen.getAllByRole("radio")).toHaveLength(3);
    expect(screen.getByRole("radio", { name: "Fixed" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Off" })).not.toBeChecked();
    // One shared name gives one tab stop and arrow-key selection.
    expect(new Set(screen.getAllByRole("radio").map((radio) => radio.getAttribute("name"))).size).toBe(1);
  });

  it("stages the chosen effect, including the one already selected", () => {
    const onChange = vi.fn();
    render(<LightingEffectSelect effects={effects} value={0x00} onChange={onChange} />);

    fireEvent.click(screen.getByRole("radio", { name: "Breathing" }));
    expect(onChange).toHaveBeenLastCalledWith(effects[2]);
    fireEvent.click(screen.getByRole("radio", { name: "Off" }));
    expect(onChange).toHaveBeenLastCalledWith(effects[0]);
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it("checks nothing for an unknown mode", () => {
    render(<LightingEffectSelect effects={effects} value={0x70} onChange={vi.fn()} />);
    screen.getAllByRole("radio").forEach((radio) => expect(radio).not.toBeChecked());
  });

  it("does not stage when disabled", () => {
    const onChange = vi.fn();
    render(<LightingEffectSelect effects={effects} value={0x00} onChange={onChange} disabled />);

    screen.getAllByRole("radio").forEach((radio) => expect(radio).toBeDisabled());
    fireEvent.click(screen.getByRole("radio", { name: "Breathing" }));
    expect(onChange).not.toHaveBeenCalled();
  });
});
