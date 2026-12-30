import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { Button } from "../Button";
import { IconButton } from "../IconButton";
import { Tabs } from "../Tabs";

describe("touch targets", () => {
  it("grows small buttons to 44px on coarse pointers only", () => {
    render(
      <>
        <Button size="sm">text</Button>
        <IconButton size="sm" aria-label="icon" />
      </>,
    );

    expect(screen.getByRole("button", { name: "text" })).toHaveClass(
      "min-h-[36px]",
      "pointer-coarse:min-h-11",
    );
    expect(screen.getByRole("button", { name: "icon" })).toHaveClass(
      "h-9",
      "w-9",
      "pointer-coarse:min-h-11",
      "pointer-coarse:min-w-11",
    );
  });

  it.each(["sm", "md"] as const)("grows %s tabs on coarse pointers", (size) => {
    render(
      <Tabs
        size={size}
        value="a"
        onChange={() => {}}
        items={[{ id: "a", label: "A" }]}
      />,
    );

    expect(screen.getByRole("tab", { name: "A" })).toHaveClass(
      "pointer-coarse:min-h-11",
    );
  });
});
