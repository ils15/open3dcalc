import { act, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PinnedPriceBar } from "../PinnedPriceBar";

type Callback = (entries: { isIntersecting: boolean }[]) => void;

describe("PinnedPriceBar", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("shows price and profit only while the price card is out of view", () => {
    let notify: Callback = () => undefined;
    const disconnect = vi.fn();
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(callback: Callback) {
          notify = callback;
        }
        observe = vi.fn();
        disconnect = disconnect;
      },
    );
    const heroRef = createRef<HTMLDivElement>();
    const { unmount } = render(
      <>
        <PinnedPriceBar heroRef={heroRef} price={19.37} profit={6.46} />
        <div ref={heroRef} />
      </>,
    );

    expect(screen.queryByTestId("pinned-price-bar")).not.toBeInTheDocument();

    act(() => notify([{ isIntersecting: false }]));
    expect(screen.getByTestId("pinned-price-bar")).toHaveTextContent(
      /19[.,]37/,
    );
    expect(screen.getByTestId("pinned-price-bar")).toHaveTextContent(/6[.,]46/);

    act(() => notify([{ isIntersecting: true }]));
    expect(screen.queryByTestId("pinned-price-bar")).not.toBeInTheDocument();

    unmount();
    expect(disconnect).toHaveBeenCalled();
  });
});
