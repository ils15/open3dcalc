import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import { Gear } from "@phosphor-icons/react";
import {
  Button,
  IconButton,
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
  Switch,
  Badge,
  LogoMark,
  Icon,
  ICON_WEIGHT,
  SelectGroup,
} from "../index";

describe("Clean Technical Tactile Keycap UI primitives", () => {
  describe("Button", () => {
    it("renders children and handles clicks", () => {
      const onClick = vi.fn();
      render(<Button onClick={onClick}>Calculate</Button>);
      const btn = screen.getByRole("button", { name: "Calculate" });
      expect(btn).toHaveAttribute("type", "button");
      fireEvent.click(btn);
      expect(onClick).toHaveBeenCalledTimes(1);
    });

    it("applies tactile keycap classes and accent fill tokens on primary", () => {
      render(<Button variant="primary">Save</Button>);
      const btn = screen.getByRole("button", { name: "Save" });
      expect(btn.className).toContain("bg-[var(--accent-fill)]");
      expect(btn.className).toContain("text-[var(--accent-fill-fg)]");
      expect(btn.className).toContain("active:translate-y-[1px]");
    });

    it("disables interaction when loading", () => {
      const onClick = vi.fn();
      render(
        <Button loading onClick={onClick}>
          Saving
        </Button>,
      );
      const btn = screen.getByRole("button", { name: "Saving" });
      expect(btn).toBeDisabled();
      expect(btn).toHaveAttribute("aria-busy", "true");
      fireEvent.click(btn);
      expect(onClick).not.toHaveBeenCalled();
    });
  });

  describe("IconButton", () => {
    it("renders with aria-label and triggers onClick", () => {
      const onClick = vi.fn();
      render(
        <IconButton
          aria-label="Settings"
          icon={<Icon icon={Gear} />}
          onClick={onClick}
        />,
      );
      const btn = screen.getByRole("button", { name: "Settings" });
      fireEvent.click(btn);
      expect(onClick).toHaveBeenCalledTimes(1);
    });

    it("uses token-backed focus ring", () => {
      render(<IconButton aria-label="Close" icon={<span>X</span>} />);
      const btn = screen.getByRole("button", { name: "Close" });
      expect(btn.className).toContain("focus-visible:ring-[var(--focus-ring)]");
    });
  });

  describe("Card", () => {
    it("renders header, title, description, content, and footer", () => {
      render(
        <Card variant="elevated">
          <CardHeader>
            <div>
              <CardTitle>Print Summary</CardTitle>
              <CardDescription>Estimated material and cost</CardDescription>
            </div>
          </CardHeader>
          <CardContent>Body</CardContent>
          <CardFooter>Footer</CardFooter>
        </Card>,
      );
      expect(screen.getByText("Print Summary")).toBeInTheDocument();
      expect(
        screen.getByText("Estimated material and cost"),
      ).toBeInTheDocument();
      expect(screen.getByText("Body")).toBeInTheDocument();
      expect(screen.getByText("Footer")).toBeInTheDocument();
    });
  });

  describe("Tabs", () => {
    it("renders declarative items and switches active tab", () => {
      const onChange = vi.fn();
      render(
        <Tabs
          value="calc"
          onChange={onChange}
          ariaLabel="Sections"
          items={[
            { id: "calc", label: "Calculator" },
            { id: "history", label: "History" },
          ]}
        />,
      );
      const calcTab = screen.getByRole("tab", { name: "Calculator" });
      const historyTab = screen.getByRole("tab", { name: "History" });
      expect(calcTab).toHaveAttribute("aria-selected", "true");
      expect(historyTab).toHaveAttribute("aria-selected", "false");

      fireEvent.click(historyTab);
      expect(onChange).toHaveBeenCalledWith("history");
    });

    it("renders composable TabsContent for the active tab only", () => {
      render(
        <Tabs value="one" onChange={vi.fn()}>
          <TabsList>
            <TabsTrigger value="one">One</TabsTrigger>
            <TabsTrigger value="two">Two</TabsTrigger>
          </TabsList>
          <TabsContent value="one">Panel One</TabsContent>
          <TabsContent value="two">Panel Two</TabsContent>
        </Tabs>,
      );
      expect(screen.getByText("Panel One")).toBeInTheDocument();
      expect(screen.queryByText("Panel Two")).not.toBeInTheDocument();
    });
  });

  describe("Switch", () => {
    it("toggles aria-checked via onCheckedChange", () => {
      const onCheckedChange = vi.fn();
      render(
        <Switch
          checked={false}
          onCheckedChange={onCheckedChange}
          label="Auto-save"
        />,
      );
      const sw = screen.getByRole("switch", { name: "Auto-save" });
      expect(sw).toHaveAttribute("aria-checked", "false");
      fireEvent.click(sw);
      expect(onCheckedChange).toHaveBeenCalledWith(true);
    });
  });

  describe("Badge", () => {
    it("renders semantic variants and tabular numerals", () => {
      render(
        <Badge variant="positive" mono>
          +42%
        </Badge>,
      );
      const badge = screen.getByText("+42%");
      expect(badge.className).toContain("tabular-nums");
      expect(badge.className).toContain("text-[var(--positive)]");
    });
  });

  describe("LogoMark", () => {
    it("renders keycap mark and optional bicolor wordmark", () => {
      const { container } = render(<LogoMark showWordmark />);
      expect(screen.getByText("Open")).toHaveClass(
        "text-[var(--color-text-primary)]",
      );
      expect(screen.getByText("3DCalc")).toHaveClass(
        "text-[var(--color-accent)]",
      );
      expect(container.querySelector("svg")).toHaveAttribute(
        "viewBox",
        "0 0 100 100",
      );
    });

    it("renders the standalone mark at the requested size", () => {
      const { container } = render(<LogoMark size="lg" />);
      const svg = container.querySelector("svg");
      expect(svg).toHaveAttribute("width", "40");
      expect(svg).toHaveAttribute("viewBox", "0 0 100 100");
    });
  });

  describe("Icon", () => {
    it("renders Phosphor icon with semantic weight", () => {
      const { container } = render(
        <Icon icon={Gear} weight={ICON_WEIGHT.feature} size="md" />,
      );
      expect(container.querySelector("svg")).toBeInTheDocument();
    });
  });

  describe("SelectGroup", () => {
    it("renders label, options, and triggers onChange", () => {
      const onChange = vi.fn();
      render(
        <SelectGroup
          label="Material"
          value="pla"
          onChange={onChange}
          options={[
            { label: "PLA", value: "pla" },
            { label: "PETG", value: "petg" },
          ]}
        />,
      );
      const select = screen.getByLabelText("Material");
      fireEvent.change(select, { target: { value: "petg" } });
      expect(onChange).toHaveBeenCalledWith("petg");
    });
  });
});
